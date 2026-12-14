"""Abonnements Stripe (Checkout intégré, mode abonnement).

- POST /billing/checkout-session : crée la session et renvoie {client_secret}.
- POST /billing/webhook : seul endroit qui modifie `Organization.plan` (signature vérifiée, idempotent).
Le navigateur ne peut JAMAIS changer d'offre lui-même : la page de retour ne fait que relire /usage.
Sans clés Stripe configurées, les endpoints répondent 503 et rien n'est facturé.
"""
import json
import logging

import stripe
from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, ConfigDict
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from ..config import get_settings
from ..deps import DB, CurrentUser, audit, get_org
from ..models import Organization, StripeEvent

log = logging.getLogger("datainsight.billing")
router = APIRouter(prefix="/billing", tags=["billing"])

STRIPE_API_VERSION = "2026-03-25.dahlia"
PAID_PLANS = ("STARTER", "PROFESSIONAL", "BUSINESS")
# Statuts d'abonnement qui conservent l'accès payant (past_due : Stripe relance le paiement avant d'annuler).
ACTIVE_STATUSES = {"active", "trialing", "past_due"}
ENDED_STATUSES = {"canceled", "unpaid", "incomplete_expired"}


def _price_ids() -> dict[str, str]:
    s = get_settings()
    return {"STARTER": s.stripe_price_starter, "PROFESSIONAL": s.stripe_price_professional,
            "BUSINESS": s.stripe_price_business}


def _plan_for_price(price_id: str | None) -> str | None:
    return next((plan for plan, pid in _price_ids().items() if pid and pid == price_id), None)


def _client() -> stripe.StripeClient:
    s = get_settings()
    if not s.stripe_secret_key:
        raise HTTPException(503, "Le paiement en ligne n'est pas configuré.")
    return stripe.StripeClient(s.stripe_secret_key, stripe_version=STRIPE_API_VERSION)


@router.get("/config")
def billing_config(user: CurrentUser):
    s = get_settings()
    prices = _price_ids()
    return {"enabled": bool(s.stripe_secret_key and s.stripe_publishable_key),
            "publishable_key": s.stripe_publishable_key or None,  # clé publique : sans danger côté navigateur
            "plans": {p: bool(prices[p]) for p in PAID_PLANS}}


class CheckoutIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    plan: str


@router.post("/checkout-session")
def create_checkout_session(body: CheckoutIn, user: CurrentUser, db: DB):
    s = get_settings()
    plan = body.plan.upper()
    price_id = _price_ids().get(plan)
    if plan not in PAID_PLANS:
        raise HTTPException(422, "Offre inconnue.")
    client = _client()
    if not price_id:
        raise HTTPException(503, f"Aucun prix Stripe configuré pour l'offre {plan}.")
    if user.role != "owner":
        raise HTTPException(403, "Seul le propriétaire de l'espace peut gérer l'abonnement.")
    org = get_org(db, user)
    if org.stripe_subscription_id and org.plan != "FREE":
        raise HTTPException(409, "Un abonnement est déjà actif. Le changement d'offre n'est pas encore disponible.")

    params: dict = {
        # --- sample_only : valeurs propres à l'application ---
        "mode": "subscription",
        "return_url": f"{s.domain.rstrip('/')}/return?session_id={{CHECKOUT_SESSION_ID}}",
        "line_items": [{"price": price_id, "quantity": 1}],
        # --- fixed_by_ui : imposées par l'interface Stripe, ne pas modifier ---
        "ui_mode": "form",
        "billing_address_collection": "auto",
        "phone_number_collection": {"enabled": False},
        "automatic_tax": {"enabled": False},
        "payment_method_collection": "always",  # uniquement valable en mode subscription
        "submit_type": "auto",
        "integration_identifier": "custom_embedded_web_0001",
        # --- liaison avec notre base (lue par le webhook) ---
        "client_reference_id": org.id,
        "metadata": {"organization_id": org.id, "plan": plan},
        "subscription_data": {"metadata": {"organization_id": org.id, "plan": plan}},
    }
    if org.stripe_customer_id:
        params["customer"] = org.stripe_customer_id
    else:
        params["customer_email"] = user.email
    try:
        session = client.v1.checkout.sessions.create(params=params)
    except stripe.StripeError as e:
        log.warning("Stripe checkout error: %s", type(e).__name__)
        raise HTTPException(502, "Le service de paiement est indisponible. Réessayez plus tard.") from e
    audit(db, "billing.checkout_started", user, plan=plan)
    db.commit()
    return {"client_secret": session.client_secret}


# ----------------------------------------------------------------------------------------------
# Webhook
# ----------------------------------------------------------------------------------------------
def _find_org(db, *, org_id=None, subscription_id=None, customer_id=None) -> Organization | None:
    if org_id:
        org = db.get(Organization, org_id)
        if org:
            return org
    for col, val in ((Organization.stripe_subscription_id, subscription_id),
                     (Organization.stripe_customer_id, customer_id)):
        if val:
            org = db.scalar(select(Organization).where(col == val))
            if org:
                return org
    return None


def _apply_event(db, event: dict) -> None:
    obj = event["data"]["object"]
    etype = event["type"]
    if etype == "checkout.session.completed":
        if obj.get("mode") != "subscription":
            return
        org = _find_org(db, org_id=obj.get("client_reference_id") or (obj.get("metadata") or {}).get("organization_id"),
                        customer_id=obj.get("customer"))
        if not org:
            log.warning("checkout.session.completed sans organisation correspondante")
            return
        org.stripe_customer_id = obj.get("customer") or org.stripe_customer_id
        org.stripe_subscription_id = obj.get("subscription") or org.stripe_subscription_id
        plan = (obj.get("metadata") or {}).get("plan")
        if obj.get("payment_status") in ("paid", "no_payment_required") and plan in PAID_PLANS:
            org.plan = plan
            audit(db, "billing.plan_activated", org_id=org.id, plan=plan)
    elif etype in ("customer.subscription.created", "customer.subscription.updated", "customer.subscription.deleted"):
        meta = obj.get("metadata") or {}
        org = _find_org(db, org_id=meta.get("organization_id"), subscription_id=obj.get("id"),
                        customer_id=obj.get("customer"))
        if not org:
            log.warning("%s sans organisation correspondante", etype)
            return
        items = ((obj.get("items") or {}).get("data")) or []
        price_id = ((items[0].get("price") or {}).get("id")) if items else None
        plan = _plan_for_price(price_id) or meta.get("plan")
        org.stripe_customer_id = obj.get("customer") or org.stripe_customer_id
        status = obj.get("status")
        if etype == "customer.subscription.deleted" or status in ENDED_STATUSES:
            org.plan, org.stripe_subscription_id = "FREE", None
            audit(db, "billing.plan_downgraded", org_id=org.id, status=status)
        elif status in ACTIVE_STATUSES and plan in PAID_PLANS:
            org.stripe_subscription_id = obj.get("id")
            org.plan = plan
            audit(db, "billing.plan_synced", org_id=org.id, plan=plan, status=status)
        # autres statuts (ex. "incomplete" : premier paiement en cours, "paused") : aucun changement


@router.post("/webhook")
async def stripe_webhook(request: Request, db: DB):
    s = get_settings()
    if not s.stripe_webhook_secret:
        raise HTTPException(503, "Webhook Stripe non configuré.")
    payload = await request.body()
    try:
        stripe.Webhook.construct_event(payload, request.headers.get("stripe-signature", ""), s.stripe_webhook_secret)
    except (ValueError, stripe.SignatureVerificationError) as e:
        raise HTTPException(400, "Signature Stripe invalide.") from e
    event = json.loads(payload)  # dictionnaires simples (signature déjà vérifiée)
    db.add(StripeEvent(id=event["id"], type=event["type"]))
    try:
        db.flush()
    except IntegrityError:  # déjà traité
        db.rollback()
        return {"received": True, "duplicate": True}
    try:
        _apply_event(db, event)
        db.commit()  # l'événement et ses effets sont validés ensemble
    except Exception:
        db.rollback()
        log.exception("Échec du traitement de l'événement Stripe %s", event.get("type"))
        raise HTTPException(500, "Erreur de traitement") from None  # Stripe réessaiera
    return {"received": True}

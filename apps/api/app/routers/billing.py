"""Offres payantes vendues sous forme de pass prépayés via Chariow (Mobile Money, carte… selon le pays du client).

Flux : POST /billing/checkout -> page de paiement Chariow -> Pulse `successful.sale` (signé) -> l'offre est activée ou
prolongée. Le navigateur ne peut jamais changer d'offre : seule une vente confirmée par l'API Chariow le fait.
"""
import hmac
import json
import logging
import re
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Header, HTTPException, Request
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from ..config import get_settings
from ..deps import DB, CurrentUser, audit, get_org
from ..models import Organization, Payment, PulseDelivery
from ..payments import chariow as C
from .. import reminders
from datainsight_engine.i18n import T, TF

log = logging.getLogger("datainsight.billing")
router = APIRouter(prefix="/billing", tags=["billing"])


def _aware(d: datetime | None) -> datetime | None:
    return d if d is None or d.tzinfo else d.replace(tzinfo=timezone.utc)


def _offer(offer_id: str) -> C.Offer:
    o = next((o for o in C.offers() if o.id == offer_id), None)
    if o is None:
        raise HTTPException(422, T("Pass inconnu."))
    return o


@router.get("/config")
def billing_config(user: CurrentUser, db: DB):
    org = get_org(db, user)
    try:
        offs = C.offers()
    except C.ChariowError:
        offs = []
    return {"enabled": C.configured(), "provider": "chariow", "is_owner": user.role == "owner",
            "plan": org.plan, "plan_expires_at": _aware(org.plan_expires_at).isoformat() if org.plan_expires_at else None,
            "offers": [{"id": o.id, "plan": o.plan, "days": o.days, "label": o.label, "price": o.price,
                        "price_note": o.price_note, "price_note_en": o.price_note_en} for o in offs]}


@router.get("/offers")
def public_offers():
    """Pass en vente (public : page d'accueil). Ni identifiant de produit Chariow ni autre donnée interne."""
    try:
        offs = C.offers() if C.configured() else []
    except C.ChariowError:
        offs = []
    return [{"id": o.id, "plan": o.plan, "days": o.days, "label": o.label, "price": o.price, "price_note": o.price_note,
             "price_note_en": o.price_note_en} for o in offs]


class CheckoutIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    offer_id: str = Field(max_length=50)
    first_name: str = Field(min_length=1, max_length=50)
    last_name: str = Field(min_length=1, max_length=50)
    phone_number: str = Field(pattern=r"^[0-9]{6,15}$")
    phone_country: str = Field(pattern=r"^[A-Z]{2}$")


@router.post("/checkout")
def create_checkout(body: CheckoutIn, request: Request, user: CurrentUser, db: DB):
    if user.role != "owner":
        raise HTTPException(403, T("Seul le propriétaire de l'espace peut acheter un pass."))
    if not C.configured():
        raise HTTPException(503, T("Le paiement en ligne n'est pas configuré."))
    offer = _offer(body.offer_id)
    org = get_org(db, user)
    pay = Payment(organization_id=org.id, offer_id=offer.id, plan=offer.plan, days=offer.days, created_by=user.id)
    db.add(pay)
    db.flush()  # référence enregistrée AVANT l'appel à Chariow
    req = {
        "product_id": offer.product_id, "email": user.email,
        "first_name": body.first_name.strip(), "last_name": body.last_name.strip(),
        "phone": {"number": body.phone_number, "country_code": body.phone_country},
        "custom_metadata": {"organization_id": org.id, "payment_id": pay.id, "offer_id": offer.id},
        "redirect_url": f"{get_settings().domain.rstrip('/')}/return?ref={pay.id}",
    }
    # customer_ip volontairement omis : derrière Cloudflare puis Render, l'IP vue par l'API n'est pas celle du client.
    # Chariow déduit alors le pays (et les moyens de paiement) de phone.country_code.
    try:
        data = C.client_factory().create_checkout(req)
    except C.ChariowError as e:
        db.rollback()
        log.warning("Chariow checkout: %s", e)
        raise HTTPException(502, TF("Paiement indisponible : {0}", e)) from e
    step = data.get("step")
    purchase = data.get("purchase") or {}
    pay.sale_id = purchase.get("id")
    pay.status = purchase.get("status") or step or "initiated"
    if step == "already_purchased":
        db.rollback()
        raise HTTPException(409, T("Chariow indique que ce pass a déjà été acheté avec cet e-mail. Vérifiez dans Chariow que le rachat (renouvellement) est autorisé pour ce produit."))
    audit(db, "billing.checkout_started", user, offer=offer.id)
    db.commit()
    if step == "payment":
        url = (data.get("payment") or {}).get("checkout_url")
        if not url:
            raise HTTPException(502, T("Chariow n'a pas renvoyé de page de paiement."))
        return {"checkout_url": url, "payment_id": pay.id}
    # « completed » : produit gratuit ou réduction à 100 % ; l'activation passe quand même par la vérification de la vente
    return {"checkout_url": None, "payment_id": pay.id}


def _price_value(price: str) -> int:
    """« 14 500 FCFA » -> 14500 (chiffres seulement ; 0 si aucun). Sert uniquement au prorata entre offres."""
    digits = re.sub(r"\D", "", price or "")
    return int(digits) if digits else 0


def _converted_remaining(db, org: Organization, remaining: timedelta, new_offer: C.Offer) -> timedelta:
    """Temps restant de l'offre actuelle converti au prorata du prix par jour vers la nouvelle offre.

    Ex. : 10 jours de Starter (7 000 FCFA / 30 j) vers Pro (14 500 FCFA / 30 j) -> environ 4,8 jours de Pro.
    Prix illisibles ou offre actuelle introuvable : aucun report (comportement antérieur)."""
    offs = C.offers()
    last = db.scalar(select(Payment).where(Payment.organization_id == org.id, Payment.plan == org.plan,
                                           Payment.applied_at.is_not(None)).order_by(Payment.applied_at.desc()))
    old = next((o for o in offs if last is not None and o.id == last.offer_id), None) \
        or next((o for o in offs if o.plan == org.plan), None)
    if old is None:
        return timedelta(0)
    old_price, new_price = _price_value(old.price), _price_value(new_offer.price)
    if old_price <= 0 or new_price <= 0:
        log.warning("Prorata impossible (prix illisibles : %r, %r) : temps restant non reporté", old.price, new_offer.price)
        return timedelta(0)
    ratio = (old_price / old.days) / (new_price / new_offer.days)
    return remaining * ratio


def _apply_sale(db, pay: Payment, sale: dict) -> None:
    """Prolonge l'offre une seule fois par vente, après contrôle du produit et du statut."""
    status = sale.get("status")
    pay.status = status or pay.status
    amount = sale.get("amount") or {}
    pay.amount = amount.get("formatted") if isinstance(amount, dict) else None
    if status not in C.PAID_STATUSES or pay.applied_at is not None:
        return
    offer = next((o for o in C.offers() if o.id == pay.offer_id), None)
    product_id = (sale.get("product") or {}).get("id")
    if offer is None or (product_id and product_id != offer.product_id):
        raise RuntimeError(TF("Vente {0} : produit {1!r} inattendu pour le pass {2!r}", pay.sale_id, product_id, pay.offer_id))
    org = db.get(Organization, pay.organization_id)
    now = datetime.now(timezone.utc)
    current_end = _aware(org.plan_expires_at)
    active = bool(current_end and current_end > now and org.plan != "FREE")
    # même offre encore active : on ajoute la durée à la fin actuelle ; autre offre : la période démarre maintenant
    # et le temps restant de l'offre actuelle est converti au prorata du prix (rien n'est perdu au changement)
    start = current_end if (active and org.plan == pay.plan) else now
    credit = _converted_remaining(db, org, current_end - now, offer) if (active and org.plan != pay.plan) else timedelta(0)
    org.plan, org.plan_expires_at = pay.plan, start + timedelta(days=pay.days) + credit
    pay.applied_at, pay.period_end = now, org.plan_expires_at
    audit(db, "billing.plan_activated", org_id=org.id, plan=pay.plan, until=org.plan_expires_at.isoformat(),
          credit_hours=round(credit.total_seconds() / 3600, 1))


def _refresh(db, pay: Payment) -> None:
    if pay.sale_id:
        _apply_sale(db, pay, C.client_factory().get_sale(pay.sale_id))


@router.get("/payments/{payment_id}")
def payment_status(payment_id: str, user: CurrentUser, db: DB):
    """Page de retour : relit la vente chez Chariow (le paramètre d'URL n'autorise rien à lui seul)."""
    pay = db.scalar(select(Payment).where(Payment.id == payment_id, Payment.organization_id == user.organization_id))
    if pay is None:
        raise HTTPException(404, T("Paiement introuvable."))
    if pay.applied_at is None and pay.sale_id:
        try:
            _refresh(db, pay)
            db.commit()
        except C.ChariowError as e:
            db.rollback()
            log.warning("Chariow get_sale: %s", e)
    org = get_org(db, user)
    return {"status": pay.status, "applied": pay.applied_at is not None, "plan": pay.plan,
            "plan_expires_at": _aware(org.plan_expires_at).isoformat() if org.plan_expires_at else None}


@router.get("/payments")
def list_payments(user: CurrentUser, db: DB):
    rows = db.scalars(select(Payment).where(Payment.organization_id == user.organization_id)
                      .order_by(Payment.created_at.desc()).limit(50)).all()
    return [{"id": p.id, "offer_id": p.offer_id, "plan": p.plan, "days": p.days, "status": p.status, "amount": p.amount,
             "sale_id": p.sale_id, "created_at": _aware(p.created_at).isoformat(),
             "period_end": _aware(p.period_end).isoformat() if p.period_end else None} for p in rows]


# ---------------------------------------------------------------------------------------------- Rappels
@router.api_route("/reminders/run", methods=["GET", "POST"])
def run_reminders(db: DB, x_cron_secret: str | None = Header(default=None)):
    """Appelé par une tâche planifiée externe (ex. toutes les heures) avec l'en-tête X-Cron-Secret.
    Envoie les rappels de fin de pass (J-7, J-1, échéance) et repasse en FREE les pass échus."""
    secret = get_settings().cron_secret
    if not secret:
        raise HTTPException(503, T("Tâche planifiée non configurée (CRON_SECRET)."))
    if not x_cron_secret or not hmac.compare_digest(x_cron_secret, secret):
        raise HTTPException(401, T("Secret invalide."))
    return reminders.run(db)


# ---------------------------------------------------------------------------------------------- Pulses
@router.post("/chariow/pulse")
async def chariow_pulse(request: Request, db: DB):
    s = get_settings()
    if not s.chariow_pulse_secret:
        raise HTTPException(503, T("Pulse Chariow non configuré."))
    raw = await request.body()
    if not C.verify_pulse(raw, request.headers.get("x-chariow-signature"), s.chariow_pulse_secret):
        raise HTTPException(401, T("Signature invalide."))
    delivery = request.headers.get("x-pulse-delivery-id")
    payload = json.loads(raw)
    event = payload.get("event") or request.headers.get("x-pulse-event") or ""
    if not delivery:
        raise HTTPException(400, T("En-tête x-pulse-delivery-id manquant."))
    db.add(PulseDelivery(id=delivery, event=event))
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        return {"received": True, "duplicate": True}
    try:
        if event in ("successful.sale", "failed.sale", "abandoned.sale"):
            sale = payload.get("sale") or {}
            meta = sale.get("custom_metadata") or {}
            pay = db.scalar(select(Payment).where(Payment.sale_id == sale.get("id"))) if sale.get("id") else None
            if pay is None and meta.get("payment_id"):
                pay = db.get(Payment, meta["payment_id"])
            if pay is None:
                log.warning("Pulse %s : vente %s sans paiement correspondant (vente faite hors de l'application ?)",
                            event, sale.get("id"))
            else:
                pay.sale_id = pay.sale_id or sale.get("id")
                # on ne se fie pas au contenu du Pulse : on relit la vente chez Chariow
                _apply_sale(db, pay, C.client_factory().get_sale(pay.sale_id))
                if event == "failed.sale":
                    audit(db, "billing.payment_failed", org_id=pay.organization_id, offer=pay.offer_id)
        db.commit()
    except Exception:
        db.rollback()
        log.exception("Échec du traitement du Pulse %s", event)
        raise HTTPException(500, T("Erreur de traitement"))  # Chariow réessaie (5 tentatives au total)
    return {"received": True}

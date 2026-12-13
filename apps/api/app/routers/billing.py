from __future__ import annotations

import calendar
import hashlib
import hmac
import json
import logging
import re
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Literal

from fastapi import APIRouter, Header, HTTPException, Query, Request
from pydantic import BaseModel, ConfigDict, EmailStr, Field, ValidationError
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError

from ..config import Settings, get_settings
from ..deps import DB, CurrentUser, audit, get_org
from ..models import NovakouPayment, Organization, User
from ..plans import PAID_PLAN_PRICES_XOF, effective_plan

router = APIRouter(tags=["billing"])
log = logging.getLogger("datainsight.billing")
_LINK_SLUG = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
_SIGNATURE = re.compile(r"^[0-9a-fA-F]{64}$")
_MAX_WEBHOOK_BYTES = 64 * 1024


@dataclass(frozen=True)
class PaymentLink:
    plan: str
    amount: int
    link_id: str
    slug: str
    secret: str

    @property
    def configured(self) -> bool:
        return bool(
            self.link_id
            and _LINK_SLUG.fullmatch(self.slug)
            and self.secret
        )


def _payment_links(settings: Settings) -> dict[str, PaymentLink]:
    return {
        "STARTER": PaymentLink(
            "STARTER", PAID_PLAN_PRICES_XOF["STARTER"],
            settings.novakou_starter_link_id, settings.novakou_starter_link_slug,
            settings.novakou_starter_webhook_secret,
        ),
        "PROFESSIONAL": PaymentLink(
            "PROFESSIONAL", PAID_PLAN_PRICES_XOF["PROFESSIONAL"],
            settings.novakou_professional_link_id, settings.novakou_professional_link_slug,
            settings.novakou_professional_webhook_secret,
        ),
        "BUSINESS": PaymentLink(
            "BUSINESS", PAID_PLAN_PRICES_XOF["BUSINESS"],
            settings.novakou_business_link_id, settings.novakou_business_link_slug,
            settings.novakou_business_webhook_secret,
        ),
    }


def _utc(value: datetime) -> datetime:
    return value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value.astimezone(timezone.utc)


def _next_month(value: datetime) -> datetime:
    value = _utc(value)
    year = value.year + (1 if value.month == 12 else 0)
    month = 1 if value.month == 12 else value.month + 1
    day = min(value.day, calendar.monthrange(year, month)[1])
    return value.replace(year=year, month=month, day=day)


class CheckoutIn(BaseModel):
    plan: Literal["STARTER", "PROFESSIONAL", "BUSINESS"]


class PaymentEvent(BaseModel):
    model_config = ConfigDict(extra="ignore")

    event: str = Field(min_length=1, max_length=80)
    payment_ref: str = Field(alias="paymentRef", min_length=1, max_length=200)
    link_id: str = Field(alias="linkId", min_length=1, max_length=100)
    link_slug: str = Field(alias="linkSlug", min_length=1, max_length=150)
    amount: int = Field(gt=0)
    currency: str = Field(min_length=3, max_length=3)
    buyer_email: EmailStr | None = Field(alias="buyerEmail")
    created_at: datetime = Field(alias="createdAt")


@router.get("/billing/plans")
def list_billing_plans(user: CurrentUser):
    links = _payment_links(get_settings())
    return {
        "plans": [
            {"plan": plan, "amount_xof": link.amount, "interval": "month",
             "checkout_available": link.configured}
            for plan, link in links.items()
        ]
    }


@router.post("/billing/checkout")
def create_checkout(body: CheckoutIn, user: CurrentUser, db: DB):
    org = get_org(db, user)
    link = _payment_links(get_settings())[body.plan]
    if not link.configured:
        raise HTTPException(503, "Le lien de paiement Novakou de cette offre n'est pas encore configuré.")

    current_plan = effective_plan(org.plan, org.plan_expires_at)
    if current_plan != "FREE":
        raise HTTPException(409, "Un forfait payant est déjà actif. Le changement de forfait sera possible après son expiration.")

    return {
        "checkout_url": f"https://novakou.com/payer/{link.slug}",
        "plan": link.plan,
        "amount_xof": link.amount,
    }


@router.get("/billing/payment-status")
def payment_status(
    user: CurrentUser,
    db: DB,
    ref: str = Query(min_length=1, max_length=200),
):
    payment = db.scalar(select(NovakouPayment).where(
        NovakouPayment.payment_ref == ref,
        NovakouPayment.organization_id == user.organization_id,
    ))
    if payment is None:
        return {"status": "pending"}
    return {
        "status": "confirmed",
        "plan": payment.plan,
        "expires_at": payment.expires_at,
    }


@router.post("/webhooks/novakou")
async def novakou_webhook(
    request: Request,
    db: DB,
    x_novakou_event: str = Header(default=""),
    x_novakou_signature: str = Header(default=""),
):
    raw_body = await request.body()
    if len(raw_body) > _MAX_WEBHOOK_BYTES:
        raise HTTPException(413, "Corps du webhook trop volumineux.")
    try:
        untrusted = json.loads(raw_body)
    except (UnicodeDecodeError, json.JSONDecodeError):
        raise HTTPException(400, "JSON de webhook invalide.")
    if not isinstance(untrusted, dict):
        raise HTTPException(400, "Le webhook doit contenir un objet JSON.")

    settings = get_settings()
    matches = [
        link for link in _payment_links(settings).values()
        if link.link_id and link.link_id == untrusted.get("linkId")
    ]
    if len(matches) != 1:
        raise HTTPException(404, "Lien Novakou inconnu ou mal configuré.")
    link = matches[0]
    if not link.secret:
        raise HTTPException(503, "Secret webhook Novakou non configuré.")
    if not _SIGNATURE.fullmatch(x_novakou_signature):
        raise HTTPException(401, "Signature Novakou invalide.")
    expected = hmac.new(link.secret.encode("utf-8"), raw_body, hashlib.sha256).hexdigest()
    if not hmac.compare_digest(expected, x_novakou_signature.lower()):
        raise HTTPException(401, "Signature Novakou invalide.")

    try:
        event = PaymentEvent.model_validate(untrusted)
    except ValidationError:
        raise HTTPException(400, "Payload Novakou incomplet ou invalide.")
    if event.event != x_novakou_event:
        raise HTTPException(400, "Le type d'événement ne correspond pas à son en-tête.")
    if event.event != "payment.succeeded":
        return {"status": "ignored"}
    if event.link_slug != link.slug or event.amount != link.amount or event.currency != "XOF":
        log.error("Webhook Novakou incohérent pour le lien configuré %s.", link.plan)
        raise HTTPException(422, "Le lien, le montant ou la devise du paiement ne correspond pas à l'offre.")
    if event.buyer_email is None:
        log.warning("Paiement Novakou signé sans adresse acheteur; aucun forfait accordé.")
        return {"status": "ignored"}

    email = str(event.buyer_email).strip().lower()
    buyer = db.scalar(select(User).where(func.lower(User.email) == email))
    if buyer is None:
        log.warning("Paiement Novakou signé pour un acheteur sans compte DataInsight.")
        return {"status": "ignored"}
    org = db.get(Organization, buyer.organization_id)
    if org is None:
        log.error("Organisation absente pour un acheteur Novakou existant.")
        return {"status": "ignored"}

    paid_at = _utc(event.created_at)
    if paid_at > datetime.now(timezone.utc) + timedelta(minutes=5):
        raise HTTPException(422, "La date du paiement Novakou est dans le futur.")

    previous = db.scalar(select(NovakouPayment).where(NovakouPayment.payment_ref == event.payment_ref))
    if previous is not None:
        if (
            previous.organization_id != org.id
            or previous.plan != link.plan
            or previous.amount != event.amount
            or previous.currency != event.currency
            or previous.link_id != event.link_id
            or _utc(previous.paid_at) != paid_at
        ):
            raise HTTPException(409, "La référence de paiement a déjà été utilisée avec des données différentes.")
        return {"status": "already_processed"}

    expires_at = _next_month(paid_at)
    latest_paid_at = db.scalar(select(func.max(NovakouPayment.paid_at)).where(
        NovakouPayment.organization_id == org.id,
    ))
    is_latest = latest_paid_at is None or paid_at >= _utc(latest_paid_at)
    if is_latest:
        if org.plan == link.plan and org.plan_expires_at is not None:
            current_expiry = _utc(org.plan_expires_at)
            expires_at = max(expires_at, current_expiry)
        org.plan = link.plan
        org.plan_expires_at = expires_at

    db.add(NovakouPayment(
        payment_ref=event.payment_ref,
        organization_id=org.id,
        plan=link.plan,
        link_id=event.link_id,
        amount=event.amount,
        currency=event.currency,
        paid_at=paid_at,
        expires_at=expires_at,
    ))
    audit(db, "payment.novakou.succeeded", org_id=org.id, plan=link.plan, payment_ref=event.payment_ref)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        previous = db.scalar(select(NovakouPayment).where(NovakouPayment.payment_ref == event.payment_ref))
        if previous is not None:
            if (
                previous.organization_id == org.id
                and previous.plan == link.plan
                and previous.amount == event.amount
                and previous.currency == event.currency
                and previous.link_id == event.link_id
                and _utc(previous.paid_at) == paid_at
            ):
                return {"status": "already_processed"}
            raise HTTPException(409, "La référence de paiement a déjà été utilisée avec des données différentes.")
        raise
    return {"status": "processed", "plan": link.plan, "expires_at": expires_at}

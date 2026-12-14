"""API de l'assistant IA. Rien n'est envoyé à un fournisseur externe sans consentement explicite de l'organisation."""
from datetime import datetime, timezone

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select

from ..ai.assistant import ask, tokens_used_this_month
from ..ai.providers import get_provider, provider_status
from ..config import get_settings
from ..deps import DB, CurrentUser, audit, get_org, get_owned
from ..models import AIConversation, AIMessage, Dataset
from ..plans import limits_for

router = APIRouter(prefix="/ai", tags=["ai"])

DATA_SENT = [
    "Votre question et l'historique de la conversation.",
    "Le profil agrégé du jeu de données : noms et types de colonnes, nombre de lignes, valeurs manquantes, "
    "valeurs uniques, bornes des valeurs aberrantes.",
    "Les paramètres et résultats des analyses (statistiques, coefficients, p-values…).",
]
DATA_NOT_SENT = ["Les lignes brutes du fichier.", "Votre e-mail, votre mot de passe ou vos informations de paiement."]


def _msg_out(m: AIMessage) -> dict:
    return {"id": m.id, "role": m.role, "content": m.content, "meta": m.meta or {},
            "tokens": m.input_tokens + m.output_tokens, "created_at": m.created_at.isoformat()}


@router.get("/status")
def status(user: CurrentUser, db: DB):
    org = get_org(db, user)
    return {**provider_status(), "consent": org.ai_consent_at is not None,
            "consent_at": org.ai_consent_at.isoformat() if org.ai_consent_at else None,
            "can_manage_consent": user.role == "owner",
            "tokens": {"used": tokens_used_this_month(db, org.id), "limit": limits_for(org.plan).ai_tokens_per_month},
            "data_sent": DATA_SENT, "data_not_sent": DATA_NOT_SENT,
            "provider_notice": ("L'offre actuelle du fournisseur d'IA l'autorise à utiliser ces données pour améliorer "
                                "ses produits, avec une relecture humaine possible. N'envoyez pas de données "
                                "confidentielles ou personnelles.") if get_settings().ai_provider_may_train else None}


class ConsentIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    accept: bool


@router.post("/consent")
def set_consent(body: ConsentIn, user: CurrentUser, db: DB):
    if user.role != "owner":
        raise HTTPException(403, "Seul le propriétaire de l'espace peut gérer ce consentement.")
    org = get_org(db, user)
    org.ai_consent_at, org.ai_consent_by = (datetime.now(timezone.utc), user.id) if body.accept else (None, None)
    audit(db, "ai.consent_given" if body.accept else "ai.consent_revoked", user)
    db.commit()
    return {"consent": body.accept}


class ConversationIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    dataset_id: str


@router.post("/conversations", status_code=201)
def create_conversation(body: ConversationIn, user: CurrentUser, db: DB):
    ds = get_owned(db, Dataset, body.dataset_id, user.organization_id)
    c = AIConversation(organization_id=user.organization_id, dataset_id=ds.id, created_by=user.id)
    db.add(c)
    db.commit()
    return {"id": c.id, "dataset_id": ds.id, "title": c.title, "messages": []}


@router.get("/conversations")
def list_conversations(user: CurrentUser, db: DB, dataset_id: str | None = None):
    q = select(AIConversation).where(AIConversation.organization_id == user.organization_id)
    if dataset_id:
        q = q.where(AIConversation.dataset_id == dataset_id)
    rows = db.scalars(q.order_by(AIConversation.created_at.desc()).limit(50)).all()
    return [{"id": c.id, "dataset_id": c.dataset_id, "title": c.title or "Nouvelle conversation",
             "created_at": c.created_at.isoformat()} for c in rows]


@router.get("/conversations/{conv_id}")
def get_conversation(conv_id: str, user: CurrentUser, db: DB):
    c = get_owned(db, AIConversation, conv_id, user.organization_id)
    return {"id": c.id, "dataset_id": c.dataset_id, "title": c.title, "messages": [_msg_out(m) for m in c.messages]}


@router.delete("/conversations/{conv_id}", status_code=204)
def delete_conversation(conv_id: str, user: CurrentUser, db: DB):
    db.delete(get_owned(db, AIConversation, conv_id, user.organization_id))
    db.commit()


class AskIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    question: str = Field(min_length=1, max_length=4000)


@router.post("/conversations/{conv_id}/messages")
def post_message(conv_id: str, body: AskIn, user: CurrentUser, db: DB):
    conv = get_owned(db, AIConversation, conv_id, user.organization_id)
    org = get_org(db, user)
    if org.ai_consent_at is None:
        raise HTTPException(403, {"code": "ai_consent_required",
                                  "message": "Consentement requis avant tout envoi à un fournisseur d'IA externe."})
    provider = get_provider()
    if provider is None:
        raise HTTPException(503, "L'assistant IA n'est pas configuré (fournisseur, modèle et clé API requis).")
    ds = get_owned(db, Dataset, conv.dataset_id, user.organization_id)
    msg = ask(db, provider, user, org, conv, ds, body.question.strip())
    audit(db, "ai.message", user, conversation_id=conv.id, tokens=msg.input_tokens + msg.output_tokens)
    db.commit()
    return _msg_out(msg)

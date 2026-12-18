"""Suivi administrateur : inscriptions, activation, ventes et renouvellements, plus l'offre de test de l'administrateur.

Accès réservé aux adresses listées dans ADMIN_EMAILS. Pour tout autre compte, les routes répondent 404 (on ne révèle pas
qu'elles existent). Les espaces des administrateurs sont exclus des statistiques pour ne pas fausser les chiffres.
"""
import re
from collections import Counter, defaultdict
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, ConfigDict
from sqlalchemy import func, select

from ..config import get_settings
from ..deps import DB, CurrentUser, audit, get_org
from ..models import Analysis, Dataset, Organization, Payment, Report, User
from ..payments import chariow as C
from ..plans import PLANS

router = APIRouter(prefix="/admin", tags=["admin"])


def admin_emails() -> set[str]:
    return {e.strip().lower() for e in (get_settings().admin_emails or "").split(",") if e.strip()}


def is_admin(user: User) -> bool:
    return user.email_verified_at is not None and user.email.lower() in admin_emails()


def _require(user: User) -> None:
    if not is_admin(user):
        raise HTTPException(404, "Not Found")


def _aware(d: datetime | None) -> datetime | None:
    return d if d is None or d.tzinfo else d.replace(tzinfo=timezone.utc)


def _amount(pay: Payment, prices: dict[str, str]) -> int | None:
    """Montant en unités de la devise, lu dans le texte renvoyé par Chariow (ex. « 7 000 FCFA »), sinon le prix de l'offre."""
    raw = pay.amount or prices.get(pay.offer_id) or ""
    m = re.match(r"^\D*(\d[\d\s  .,]*)", raw)
    if not m:
        return None
    digits = re.sub(r"[\s  ]", "", m.group(1))
    digits = re.sub(r"[.,]\d{1,2}$", "", digits)  # décimales éventuelles
    digits = re.sub(r"\D", "", digits)
    return int(digits) if digits else None


def _week(d: datetime) -> str:
    d = _aware(d)
    start = (d - timedelta(days=d.weekday())).date()
    return start.isoformat()


def _month(d: datetime) -> str:
    return _aware(d).strftime("%Y-%m")


@router.get("/overview")
def overview(user: CurrentUser, db: DB):
    _require(user)
    now = datetime.now(timezone.utc)
    admin_org_ids = set(db.scalars(select(User.organization_id).where(func.lower(User.email).in_(admin_emails()))).all()) if admin_emails() else set()

    users = [u for u in db.scalars(select(User)).all() if u.organization_id not in admin_org_ids]
    orgs = {o.id: o for o in db.scalars(select(Organization)).all() if o.id not in admin_org_ids}

    # Activation : au moins un fichier importé, une analyse lancée, un rapport généré (par espace)
    with_dataset = set(db.scalars(select(Dataset.organization_id).distinct()).all()) & orgs.keys()
    with_analysis = set(db.scalars(select(Analysis.organization_id).distinct()).all()) & orgs.keys()
    with_report = set(db.scalars(select(Report.organization_id).distinct()).all()) & orgs.keys()
    users_with_analysis = set(db.scalars(select(Analysis.created_by).distinct()).all())
    analyses_by_org = dict(db.execute(select(Analysis.organization_id, func.count()).group_by(Analysis.organization_id)).all())

    # Ventes : un paiement est compté quand l'offre a réellement été prolongée (applied_at)
    try:
        prices = {o.id: o.price for o in C.offers()}
    except C.ChariowError:
        prices = {}
    paid = sorted((p for p in db.scalars(select(Payment).where(Payment.applied_at.is_not(None))).all()
                   if p.organization_id in orgs), key=lambda p: _aware(p.applied_at))
    seen: set[str] = set()
    sales, by_month, by_plan = [], defaultdict(lambda: {"count": 0, "amount": 0, "renewals": 0}), Counter()
    for p in paid:
        renewal = p.organization_id in seen
        seen.add(p.organization_id)
        amt = _amount(p, prices)
        m = by_month[_month(p.applied_at)]
        m["count"] += 1; m["amount"] += amt or 0; m["renewals"] += int(renewal)
        by_plan[p.plan] += 1
        sales.append((p, amt, renewal))
    buyers = Counter(p.organization_id for p in paid)
    renewed = [o for o, n in buyers.items() if n >= 2]

    # Pass en cours et échéances (les pass sans échéance sont des offres de test posées à la main)
    active = [o for o in orgs.values() if o.plan != "FREE" and o.plan_expires_at and _aware(o.plan_expires_at) > now]
    expiring = sorted((o for o in active if _aware(o.plan_expires_at) <= now + timedelta(days=7)), key=lambda o: _aware(o.plan_expires_at))
    expired_not_renewed = []
    for org_id in buyers:
        o = orgs.get(org_id)
        if o and o.plan == "FREE":
            last = max((p for p in paid if p.organization_id == org_id), key=lambda p: _aware(p.applied_at))
            expired_not_renewed.append((o, last))

    weeks = [(now - timedelta(weeks=k)) for k in range(11, -1, -1)]
    signup_weeks = Counter(_week(u.created_at) for u in users)
    months = []
    d = now.replace(day=1)
    for _ in range(6):
        months.append(d.strftime("%Y-%m")); d = (d - timedelta(days=1)).replace(day=1)
    months.reverse()

    owner_of = {}
    for u in sorted(users, key=lambda u: _aware(u.created_at)):
        owner_of.setdefault(u.organization_id, u)

    def org_row(o: Organization):
        ow = owner_of.get(o.id)
        return {"organization": o.name, "email": ow.email if ow else "", "plan": o.plan,
                "plan_expires_at": _aware(o.plan_expires_at).isoformat() if o.plan_expires_at else None}

    n_users, n_orgs = len(users), len(orgs)
    return {
        "generated_at": now.isoformat(),
        "currency_note": "Montants lus dans les ventes Chariow (ou, à défaut, dans le prix affiché de l'offre).",
        "signups": {
            "users": n_users, "workspaces": n_orgs,
            "last_7_days": sum(1 for u in users if _aware(u.created_at) >= now - timedelta(days=7)),
            "last_30_days": sum(1 for u in users if _aware(u.created_at) >= now - timedelta(days=30)),
            "by_week": [{"week": _week(w), "count": signup_weeks.get(_week(w), 0)} for w in weeks],
        },
        "activation": {
            "users_with_analysis": len(users_with_analysis & {u.id for u in users}),
            "share_users_with_analysis": (len(users_with_analysis & {u.id for u in users}) / n_users) if n_users else 0,
            "funnel": [
                {"step": "Espaces créés", "count": n_orgs},
                {"step": "Fichier importé", "count": len(with_dataset)},
                {"step": "Analyse lancée", "count": len(with_analysis)},
                {"step": "Rapport généré", "count": len(with_report)},
                {"step": "Pass acheté", "count": len(buyers)},
            ],
        },
        "sales": {
            "count": len(paid), "amount": sum(a or 0 for _, a, _ in sales), "buyers": len(buyers),
            "by_plan": [{"plan": k, "count": v} for k, v in sorted(by_plan.items())],
            "by_month": [{"month": m, **by_month.get(m, {"count": 0, "amount": 0, "renewals": 0})} for m in months],
            "recent": [{"date": _aware(p.applied_at).isoformat(), "email": (owner_of.get(p.organization_id).email if owner_of.get(p.organization_id) else ""),
                        "organization": orgs[p.organization_id].name, "plan": p.plan, "days": p.days, "amount": a,
                        "amount_text": p.amount or prices.get(p.offer_id) or "", "renewal": r}
                       for p, a, r in reversed(sales[-15:])],
        },
        "renewals": {
            "buyers": len(buyers), "renewed": len(renewed),
            "rate": (len(renewed) / len(buyers)) if buyers else 0,
            "renewal_sales": sum(1 for _, _, r in sales if r),
            "active_passes": len(active),
            "expiring_7_days": [org_row(o) for o in expiring],
            "lapsed": [{**org_row(o), "last_plan": p.plan, "last_purchase": _aware(p.applied_at).isoformat()} for o, p in expired_not_renewed[:20]],
        },
        "recent_signups": [{"email": u.email, "name": u.full_name, "date": _aware(u.created_at).isoformat(),
                            "plan": orgs[u.organization_id].plan if u.organization_id in orgs else "",
                            "analyses": int(analyses_by_org.get(u.organization_id, 0))}
                           for u in sorted(users, key=lambda u: _aware(u.created_at), reverse=True)[:20]],
    }


class MyPlanIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    plan: str


@router.post("/my-plan")
def set_my_plan(body: MyPlanIn, user: CurrentUser, db: DB):
    """Offre de l'espace de l'administrateur, sans paiement et sans échéance, pour tester chaque offre."""
    _require(user)
    if body.plan not in PLANS:
        raise HTTPException(422, f"Offre inconnue : {body.plan}")
    org = get_org(db, user)
    org.plan, org.plan_expires_at = body.plan, None
    org.reminder_for, org.reminder_stage = None, 0
    audit(db, "admin.test_plan", user, plan=body.plan)
    db.commit()
    return {"plan": org.plan}

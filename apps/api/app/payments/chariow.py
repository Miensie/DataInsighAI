"""Client minimal de l'API Chariow (https://chariow.dev), limité à ce que la documentation publique décrit :
- POST /checkout              (portée checkout.write) -> data.step, data.purchase.id, data.payment.checkout_url
- GET  /sales/{sale_id}       (portée sales.read)     -> statut de la vente
- Pulses : signature `x-chariow-signature: sha256=<hex>` = HMAC-SHA256 du corps brut avec le secret du Pulse.
"""
from __future__ import annotations

import hashlib
import hmac
import json
from dataclasses import dataclass
from typing import Any

import httpx

from ..config import get_settings
from datainsight_engine.i18n import T, TF

PAID_STATUSES = {"completed", "settled"}  # « completed » : paiement réussi ; « settled » : fonds reversés au marchand


class ChariowError(RuntimeError):
    def __init__(self, message: str, status: int | None = None):
        super().__init__(message)
        self.status = status


@dataclass(frozen=True)
class Offer:
    id: str
    plan: str
    days: int
    product_id: str
    label: str
    price: str
    price_note: str = ""  # optionnel, affichage seulement (ex. « environ 11 $ »)
    price_note_en: str = ""  # optionnel, version anglaise (ex. « about $11 »)


def offers() -> list[Offer]:
    raw = get_settings().chariow_offers or "[]"
    try:
        items = json.loads(raw)
    except json.JSONDecodeError as e:
        raise ChariowError(TF("CHARIOW_OFFERS n'est pas un JSON valide : {0}", e)) from e
    out = []
    for it in items:
        if it.get("plan") not in ("STARTER", "PROFESSIONAL", "BUSINESS") or int(it.get("days", 0)) <= 0 or not it.get("product_id"):
            raise ChariowError(TF("Pass mal configuré dans CHARIOW_OFFERS : {0!r}", it))
        out.append(Offer(str(it["id"]), it["plan"], int(it["days"]), str(it["product_id"]),
                         str(it.get("label") or it["id"]), str(it.get("price") or ""),
                         str(it.get("price_note") or ""), str(it.get("price_note_en") or "")))
    return out


def configured() -> bool:
    s = get_settings()
    try:
        return bool(s.chariow_api_key and s.chariow_pulse_secret and offers())
    except ChariowError:
        return False


def _unwrap(payload: Any) -> Any:
    return payload.get("data", payload) if isinstance(payload, dict) else payload


class ChariowClient:
    def __init__(self, transport: httpx.BaseTransport | None = None):
        s = get_settings()
        if not s.chariow_api_key:
            raise ChariowError(T("Clé API Chariow absente."))
        self._http = httpx.Client(base_url=s.chariow_api_base.rstrip("/"), timeout=20.0, transport=transport,
                                  headers={"Authorization": f"Bearer {s.chariow_api_key}", "Accept": "application/json"})

    def _call(self, method: str, path: str, **kw) -> Any:
        try:
            r = self._http.request(method, path, **kw)
        except httpx.HTTPError as e:
            raise ChariowError(TF("Chariow injoignable ({0})", type(e).__name__)) from e
        if r.status_code >= 400:
            try:
                detail = r.json().get("message")
            except (ValueError, AttributeError):
                detail = None
            raise ChariowError(detail or TF("Erreur Chariow {0}", r.status_code), r.status_code)
        return _unwrap(r.json())

    def create_checkout(self, body: dict) -> dict:
        return self._call("POST", "/checkout", json=body)

    def get_sale(self, sale_id: str) -> dict:
        return self._call("GET", f"/sales/{sale_id}")


def client_factory() -> ChariowClient:  # remplacé dans les tests
    return ChariowClient()


def verify_pulse(raw_body: bytes, signature_header: str | None, secret: str) -> bool:
    """Contrat « Pulse Security » : sha256=<hex> sur le corps brut, comparaison à temps constant."""
    if not signature_header or not secret:
        return False
    expected = "sha256=" + hmac.new(secret.encode(), raw_body, hashlib.sha256).hexdigest()
    return len(expected) == len(signature_header) and hmac.compare_digest(expected, signature_header)

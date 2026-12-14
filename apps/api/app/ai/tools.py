"""Outils exposés au modèle de langage. Ils n'exposent JAMAIS les lignes brutes du jeu de données :
seulement le profil agrégé (noms de colonnes, types, valeurs manquantes…) et les résultats d'analyses calculés."""
from __future__ import annotations

import json
from typing import Any

from fastapi import HTTPException
from sqlalchemy import select

from datainsight_engine.profiling import profile_dataframe

from ..analysis_registry import REGISTRY
from ..deps import get_org
from ..jsonutil import to_jsonable
from ..models import Analysis, Dataset, User
from ..plans import limits_for
from .providers import ToolSpec

MAX_LIST = 25
MAX_CHARS = 12_000

TOOLS = [
    ToolSpec("get_dataset_profile",
             "Profil agrégé du jeu de données courant (après transformations) : nombre de lignes, colonnes, type "
             "(numeric/categorical/…), valeurs manquantes, valeurs uniques, valeurs aberrantes (IQR). Aucune ligne brute.",
             {"type": "object", "properties": {}, "additionalProperties": False}),
    ToolSpec("list_analysis_kinds",
             "Liste des analyses disponibles dans l'offre de l'utilisateur, avec leurs paramètres.",
             {"type": "object", "properties": {}, "additionalProperties": False}),
    ToolSpec("run_analysis",
             "Exécute une analyse dans le moteur scientifique (Python) sur le jeu de données courant et renvoie le "
             "résultat RÉEL. Compte dans le quota mensuel d'analyses. Utiliser les noms de colonnes exacts du profil.",
             {"type": "object", "properties": {"kind": {"type": "string"}, "params": {"type": "object"}},
              "required": ["kind", "params"], "additionalProperties": False}),
    ToolSpec("list_previous_analyses",
             "Analyses déjà exécutées sur ce jeu de données (identifiant, type, paramètres, date).",
             {"type": "object", "properties": {}, "additionalProperties": False}),
    ToolSpec("get_analysis_result",
             "Résultat d'une analyse déjà exécutée sur ce jeu de données.",
             {"type": "object", "properties": {"analysis_id": {"type": "string"}}, "required": ["analysis_id"],
              "additionalProperties": False}),
]


def compact(obj: Any, depth: int = 0) -> Any:
    """Réduit un résultat pour le modèle : longues listes tronquées (ex. résidus), profondeur limitée."""
    if isinstance(obj, dict):
        return {k: compact(v, depth + 1) for k, v in obj.items()} if depth < 8 else "…"
    if isinstance(obj, list):
        items = [compact(v, depth + 1) for v in obj[:MAX_LIST]]
        if len(obj) > MAX_LIST:
            items.append(f"… {len(obj) - MAX_LIST} éléments omis")
        return items
    if isinstance(obj, str) and len(obj) > 500:
        return obj[:500] + "…"
    return obj


def dump(obj: Any) -> str:
    s = json.dumps(to_jsonable(compact(obj)), ensure_ascii=False, separators=(",", ":"))
    return s if len(s) <= MAX_CHARS else s[:MAX_CHARS] + "…(tronqué)"


def _schema(model) -> dict[str, str]:
    out = {}
    for name, f in model.model_fields.items():
        ann = getattr(f.annotation, "__name__", None) or str(f.annotation).replace("typing.", "")
        out[name] = f"{ann}" + ("" if f.is_required() else f" = {f.default!r}")
    return out


class ToolContext:
    def __init__(self, db, user: User, ds: Dataset):
        self.db, self.user, self.ds = db, user, ds
        self.analyses_created: list[dict] = []

    def run(self, name: str, args: dict) -> tuple[str, bool]:
        """Renvoie (contenu, is_error). Les erreurs sont renvoyées au modèle pour qu'il corrige sa demande."""
        fn = getattr(self, f"_t_{name}", None)
        if fn is None:
            return f"Outil inconnu : {name}", True
        try:
            return dump(fn(**(args or {}))), False
        except HTTPException as e:
            d = e.detail
            return (d if isinstance(d, str) else json.dumps(d, ensure_ascii=False, default=str)), True
        except TypeError as e:
            return f"Arguments invalides : {e}", True

    def _t_get_dataset_profile(self):
        from ..services import load_dataframe
        p = profile_dataframe(load_dataframe(self.ds))
        return {"dataset": self.ds.name, "transformations_appliquees": len(self.ds.transform_steps or []), **p}

    def _t_list_analysis_kinds(self):
        allowed = limits_for(get_org(self.db, self.user).plan).kinds
        return {k: _schema(REGISTRY[k][0]) for k in REGISTRY if k in allowed}

    def _t_run_analysis(self, kind: str, params: dict | str):
        from ..routers.analyses import _run  # mêmes contrôles que l'API : offre, quota, validation stricte
        if isinstance(params, str):  # certains fournisseurs (Gemini) transmettent l'objet encodé en texte
            try:
                params = json.loads(params or "{}")
            except json.JSONDecodeError as e:
                raise HTTPException(422, f"Paramètres JSON invalides : {e}") from e
            if not isinstance(params, dict):
                raise HTTPException(422, "Les paramètres doivent être un objet JSON.")
        a = _run(self.db, self.user, self.ds, kind, params or {})
        self.analyses_created.append({"id": a.id, "kind": a.kind})
        return {"analysis_id": a.id, "kind": a.kind, "params": a.params, "result": a.result}

    def _t_list_previous_analyses(self):
        rows = self.db.scalars(select(Analysis).where(Analysis.dataset_id == self.ds.id,
                                                      Analysis.organization_id == self.user.organization_id)
                               .order_by(Analysis.created_at.desc()).limit(20)).all()
        return [{"analysis_id": a.id, "kind": a.kind, "params": a.params, "created_at": a.created_at.isoformat()}
                for a in rows]

    def _t_get_analysis_result(self, analysis_id: str):
        a = self.db.scalar(select(Analysis).where(Analysis.id == analysis_id, Analysis.dataset_id == self.ds.id,
                                                  Analysis.organization_id == self.user.organization_id))
        if a is None:
            raise HTTPException(404, "Analyse introuvable pour ce jeu de données.")
        return {"analysis_id": a.id, "kind": a.kind, "params": a.params, "result": a.result}

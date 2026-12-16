"""Modèles déployables : entraînement (évaluation + modèle final sur toutes les données) et prédiction sur de
nouvelles données. L'évaluation réutilise exactement les fonctions de machine_learning.py."""
from __future__ import annotations

import io
from typing import Any

import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestClassifier, RandomForestRegressor
from sklearn.linear_model import LinearRegression, LogisticRegression
from sklearn.pipeline import Pipeline
from sklearn.tree import DecisionTreeClassifier, DecisionTreeRegressor

from .hypothesis import AnalysisInputError
from .machine_learning import _prepare, train_classification, train_regression
from datainsight_engine.i18n import T, TF

MAX_PREDICT_ROWS = 200_000


def _estimator(task: str, algorithm: str, random_state: int):
    reg = {"linear": LinearRegression(),
           "random_forest": RandomForestRegressor(n_estimators=200, random_state=random_state, n_jobs=1),
           "decision_tree": DecisionTreeRegressor(random_state=random_state)}
    clf = {"logistic": LogisticRegression(max_iter=1000),
           "random_forest": RandomForestClassifier(n_estimators=200, random_state=random_state, n_jobs=1),
           "decision_tree": DecisionTreeClassifier(random_state=random_state)}
    table = reg if task == "regression" else clf
    if algorithm not in table:
        raise AnalysisInputError(T("Algorithme non pris en charge pour cette tâche."))
    return table[algorithm]


def fit_model(df: pd.DataFrame, task: str, target: str, features: list[str], algorithm: str,
              test_size: float = 0.2, random_state: int = 42, cv_folds: int = 3) -> tuple[Pipeline, dict[str, Any]]:
    """1) évaluation honnête (échantillon de test + validation croisée), 2) modèle final ré-entraîné sur toutes les
    observations, c'est lui qui servira aux prédictions."""
    if task not in ("regression", "classification"):
        raise AnalysisInputError(T("Tâche inconnue."))
    evaluate = train_regression if task == "regression" else train_classification
    evaluation = evaluate(df, target, features, algorithm, test_size, random_state, cv_folds)
    X, y, preprocessor = _prepare(df, target, features)
    model = Pipeline([("preprocessor", preprocessor), ("model", _estimator(task, algorithm, random_state))])
    model.fit(X, y)
    schema = {c: ("numeric" if pd.api.types.is_numeric_dtype(X[c]) else "categorical") for c in features}
    evaluation["n_final_training"] = int(len(X))
    evaluation["feature_schema"] = schema
    return model, evaluation


def fit_final(df: pd.DataFrame, task: str, target: str, features: list[str], algorithm: str,
              random_state: int = 42) -> tuple[Pipeline, dict[str, str], int]:
    """Seulement le modèle final sur toutes les observations, quand l'évaluation a déjà été faite (même jeu, mêmes
    paramètres) : évite de refaire l'échantillon de test et la validation croisée."""
    if task not in ("regression", "classification"):
        raise AnalysisInputError(T("Tâche inconnue."))
    X, y, preprocessor = _prepare(df, target, features)
    model = Pipeline([("preprocessor", preprocessor), ("model", _estimator(task, algorithm, random_state))])
    model.fit(X, y)
    schema = {c: ("numeric" if pd.api.types.is_numeric_dtype(X[c]) else "categorical") for c in features}
    return model, schema, int(len(X))


def dump_model(model: Pipeline) -> bytes:
    import joblib
    buf = io.BytesIO()
    joblib.dump(model, buf)
    return buf.getvalue()


def load_model(data: bytes) -> Pipeline:
    """⚠ joblib/pickle exécute du code au chargement : n'appeler QUE sur des fichiers produits par dump_model et dont
    l'intégrité a été vérifiée (signature HMAC côté API). Jamais sur un fichier fourni par un utilisateur."""
    import joblib
    return joblib.load(io.BytesIO(data))


def predict(model: Pipeline, df: pd.DataFrame, task: str, features: list[str], schema: dict[str, str],
            keep_columns: int = 3) -> tuple[pd.DataFrame, dict[str, Any]]:
    missing = [c for c in features if c not in df.columns]
    if missing:
        raise AnalysisInputError(TF("Colonnes manquantes dans le nouveau jeu de données : {0}", ', '.join(missing)))
    if len(df) > MAX_PREDICT_ROWS:
        raise AnalysisInputError(TF("Trop de lignes pour une prédiction ({0} > {1}).", len(df), MAX_PREDICT_ROWS))
    X = df[features].copy()
    for c, kind in schema.items():
        if kind == "numeric" and not pd.api.types.is_numeric_dtype(X[c]):
            coerced = pd.to_numeric(X[c], errors="coerce")
            if coerced.notna().sum() < X[c].notna().sum():
                raise AnalysisInputError(TF("La colonne « {0} » doit être numérique, comme à l'entraînement.", c))
            X[c] = coerced
    X = X.replace([np.inf, -np.inf], np.nan)
    n_missing_rows = int(X.isna().any(axis=1).sum())
    out = df.copy()
    out["prediction"] = model.predict(X)
    info: dict[str, Any] = {"n_rows": int(len(out)), "rows_with_imputed_values": n_missing_rows}
    if task == "classification" and hasattr(model, "predict_proba"):
        proba = model.predict_proba(X)
        classes = [str(c) for c in model.classes_]
        out["probabilite_max"] = proba.max(axis=1)
        for i, c in enumerate(classes[:10]):
            out[f"proba_{c}"] = proba[:, i]
        info["classes"] = classes
        info["predicted_counts"] = {str(k): int(v) for k, v in out["prediction"].value_counts().items()}
    else:
        p = pd.to_numeric(out["prediction"], errors="coerce")
        info["prediction_summary"] = {"mean": float(p.mean()), "min": float(p.min()), "max": float(p.max())}
    return out, info

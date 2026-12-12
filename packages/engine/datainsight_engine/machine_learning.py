"""Machine Learning supervisé avec prétraitement reproductible."""
from __future__ import annotations

from typing import Any

import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import RandomForestClassifier, RandomForestRegressor
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LinearRegression, LogisticRegression
from sklearn.metrics import (
    accuracy_score,
    confusion_matrix,
    f1_score,
    mean_absolute_error,
    mean_squared_error,
    precision_score,
    r2_score,
    recall_score,
    roc_auc_score,
)
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler
from sklearn.tree import DecisionTreeClassifier, DecisionTreeRegressor

from .hypothesis import AnalysisInputError


def _prepare(df: pd.DataFrame, target: str, features: list[str]):
    missing = [c for c in [target, *features] if c not in df.columns]
    if missing:
        raise AnalysisInputError(f"Colonnes introuvables : {', '.join(missing)}")
    if not features:
        raise AnalysisInputError("Sélectionnez au moins une variable explicative.")
    data = df[[target, *features]].replace([np.inf, -np.inf], np.nan).dropna()
    if len(data) < 20:
        raise AnalysisInputError("Au moins 20 observations complètes sont requises.")
    X = data[features]
    y = data[target]
    numeric = [c for c in features if pd.api.types.is_numeric_dtype(X[c])]
    categorical = [c for c in features if c not in numeric]
    transformers = []
    if numeric:
        transformers.append(("numeric", Pipeline([
            ("imputer", SimpleImputer(strategy="median")),
            ("scale", StandardScaler()),
        ]), numeric))
    if categorical:
        transformers.append(("categorical", Pipeline([
            ("imputer", SimpleImputer(strategy="most_frequent")),
            ("encode", OneHotEncoder(handle_unknown="ignore")),
        ]), categorical))
    if not transformers:
        raise AnalysisInputError("Aucune variable explicative exploitable.")
    return X, y, ColumnTransformer(transformers)


def train_regression(df: pd.DataFrame, target: str, features: list[str],
                     algorithm: str = "random_forest", test_size: float = 0.2,
                     random_state: int = 42) -> dict[str, Any]:
    X, y, preprocessor = _prepare(df, target, features)
    if not pd.api.types.is_numeric_dtype(y):
        raise AnalysisInputError("La variable cible doit être numérique pour une régression.")
    models = {
        "linear": LinearRegression(),
        "random_forest": RandomForestRegressor(n_estimators=200, random_state=random_state, n_jobs=1),
        "decision_tree": DecisionTreeRegressor(random_state=random_state),
    }
    if algorithm not in models:
        raise AnalysisInputError("Algorithme de régression non pris en charge.")
    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=test_size, random_state=random_state)
    model = Pipeline([("preprocessor", preprocessor), ("model", models[algorithm])])
    model.fit(X_train, y_train)
    pred = model.predict(X_test)
    mse = float(mean_squared_error(y_test, pred))
    result: dict[str, Any] = {
        "task": "regression",
        "algorithm": algorithm,
        "n_train": int(len(X_train)),
        "n_test": int(len(X_test)),
        "metrics": {
            "r2": float(r2_score(y_test, pred)),
            "rmse": float(np.sqrt(mse)),
            "mae": float(mean_absolute_error(y_test, pred)),
            "mse": mse,
        },
        "feature_importance": _feature_importance(model, features),
        "predictions": {
            "observed": [float(v) for v in y_test.head(200)],
            "predicted": [float(v) for v in pred[:200]],
        },
    }
    return result


def train_classification(df: pd.DataFrame, target: str, features: list[str],
                         algorithm: str = "random_forest", test_size: float = 0.2,
                         random_state: int = 42) -> dict[str, Any]:
    X, y, preprocessor = _prepare(df, target, features)
    if y.nunique(dropna=True) < 2:
        raise AnalysisInputError("La cible doit contenir au moins deux classes.")
    if y.nunique(dropna=True) > 20:
        raise AnalysisInputError("Cette vue MVP prend en charge au maximum 20 classes.")
    stratify = y if y.nunique() > 1 and y.value_counts().min() >= 2 else None
    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=test_size, random_state=random_state, stratify=stratify)
    models = {
        "logistic": LogisticRegression(max_iter=1000),
        "random_forest": RandomForestClassifier(n_estimators=200, random_state=random_state, n_jobs=1),
        "decision_tree": DecisionTreeClassifier(random_state=random_state),
    }
    if algorithm not in models:
        raise AnalysisInputError("Algorithme de classification non pris en charge.")
    model = Pipeline([("preprocessor", preprocessor), ("model", models[algorithm])])
    model.fit(X_train, y_train)
    pred = model.predict(X_test)
    classes = [str(v) for v in model.classes_]
    cm = confusion_matrix(y_test, pred, labels=model.classes_)
    binary = len(model.classes_) == 2
    roc_auc = None
    if binary and hasattr(model, "predict_proba"):
        proba = model.predict_proba(X_test)[:, 1]
        try:
            roc_auc = float(roc_auc_score(y_test, proba))
        except ValueError:
            pass
    return {
        "task": "classification",
        "algorithm": algorithm,
        "n_train": int(len(X_train)),
        "n_test": int(len(X_test)),
        "metrics": {
            "accuracy": float(accuracy_score(y_test, pred)),
            "precision": float(precision_score(y_test, pred, average="weighted", zero_division=0)),
            "recall": float(recall_score(y_test, pred, average="weighted", zero_division=0)),
            "f1": float(f1_score(y_test, pred, average="weighted", zero_division=0)),
            "roc_auc": roc_auc,
        },
        "classes": classes,
        "confusion_matrix": cm.astype(int).tolist(),
        "feature_importance": _feature_importance(model, features),
    }


def _feature_importance(model: Pipeline, features: list[str]) -> list[dict[str, Any]]:
    estimator = model.named_steps["model"]
    if not hasattr(estimator, "feature_importances_"):
        return []
    names = model.named_steps["preprocessor"].get_feature_names_out()
    return [
        {"name": str(name), "importance": float(value)}
        for name, value in sorted(
            zip(names, estimator.feature_importances_), key=lambda x: x[1], reverse=True
        )[:30]
    ]

"""Analyses multivariées : ACP complète, k-means, classification hiérarchique (Ward)."""
from __future__ import annotations

from typing import Any

from .hypothesis import _fr_text
import numpy as np
import pandas as pd

from .hypothesis import AnalysisInputError
from datainsight_engine.i18n import T, TF

MAX_POINTS = 2000


def _matrix(df: pd.DataFrame, columns: list[str] | None, min_cols: int = 2) -> tuple[pd.DataFrame, list[str]]:
    cols = columns or [c for c in df.columns if pd.api.types.is_numeric_dtype(df[c]) and not pd.api.types.is_bool_dtype(df[c])]
    missing = [c for c in cols if c not in df.columns]
    if missing:
        raise AnalysisInputError(TF("Colonnes introuvables : {0}", ', '.join(missing)))
    if len(cols) < min_cols:
        raise AnalysisInputError(TF("Au moins {0} variables numériques sont nécessaires.", min_cols))
    data = pd.DataFrame({c: pd.to_numeric(df[c], errors="coerce") for c in cols}).replace([np.inf, -np.inf], np.nan).dropna()
    if len(data) < 3:
        raise AnalysisInputError(T("Trop peu d'observations complètes (moins de 3)."))
    sd = data.std(ddof=1)
    const = [c for c in cols if sd[c] == 0]
    if const:
        raise AnalysisInputError(TF("Variable(s) constante(s) à retirer : {0}", ', '.join(const)))
    return data, cols


def _z(data: pd.DataFrame) -> np.ndarray:
    return ((data - data.mean()) / data.std(ddof=1)).to_numpy(float)


def _sample(n: int) -> np.ndarray:
    return np.linspace(0, n - 1, MAX_POINTS).astype(int) if n > MAX_POINTS else np.arange(n)


def pca_analysis(df: pd.DataFrame, columns: list[str] | None = None, n_components: int | None = None) -> dict[str, Any]:
    data, cols = _matrix(df, columns)
    Z = _z(data)
    n = len(Z)
    U, S, Vt = np.linalg.svd(Z, full_matrices=False)
    eig = S ** 2 / (n - 1)
    ratio = eig / eig.sum()
    k = min(n_components or len(cols), len(cols))
    loadings = Vt[:k].T * np.sqrt(eig[:k])            # corrélations variables–composantes
    contrib = (Vt[:k].T ** 2) * 100                    # contribution (%) de chaque variable à chaque composante
    scores = U[:, :k] * S[:k]
    idx = _sample(n)
    kaiser = int((eig > 1).sum())
    return {
        "test": T("Analyse en composantes principales (variables centrées-réduites)"),
        "n": int(n), "n_dropped": int(len(df) - n), "columns": cols,
        "components": [{"component": f"CP{i + 1}", "eigenvalue": float(eig[i]), "variance_pct": float(ratio[i] * 100),
                        "cumulative_pct": float(ratio[: i + 1].sum() * 100)} for i in range(len(eig))],
        "loadings": [{"variable": c, **{f"CP{j + 1}": float(loadings[i, j]) for j in range(k)}} for i, c in enumerate(cols)],
        "contributions": [{"variable": c, **{f"CP{j + 1}": float(contrib[i, j]) for j in range(k)}} for i, c in enumerate(cols)],
        "scores": [{"pc1": float(scores[i, 0]), "pc2": float(scores[i, 1]) if k > 1 else 0.0} for i in idx],
        "kaiser_components": kaiser,
        "interpretation": _fr_text(TF("Les deux premières composantes expliquent {0:.1f} % de la variance totale. Selon le critère de Kaiser (valeur propre > 1), {1} composante(s) méritent d'être retenues.", ratio[:2].sum() * 100, kaiser)),
    }


def kmeans_analysis(df: pd.DataFrame, columns: list[str] | None = None, k: int = 3, standardize: bool = True,
                    random_state: int = 42) -> dict[str, Any]:
    from sklearn.cluster import KMeans
    from sklearn.metrics import silhouette_score
    data, cols = _matrix(df, columns, min_cols=1)
    if not 2 <= k <= 15:
        raise AnalysisInputError(T("Le nombre de groupes doit être compris entre 2 et 15."))
    if len(data) <= k:
        raise AnalysisInputError(T("Il faut plus d'observations que de groupes."))
    X = _z(data) if standardize else data.to_numpy(float)
    elbow = []
    for kk in range(2, min(10, len(data) - 1) + 1):
        km = KMeans(n_clusters=kk, n_init=10, random_state=random_state).fit(X)
        elbow.append({"k": kk, "inertia": float(km.inertia_),
                      "silhouette": float(silhouette_score(X, km.labels_)) if len(set(km.labels_)) > 1 else None})
    km = KMeans(n_clusters=k, n_init=10, random_state=random_state).fit(X)
    labels = km.labels_
    sil = float(silhouette_score(X, labels)) if len(set(labels)) > 1 else None
    profile = data.assign(_c=labels).groupby("_c")
    clusters = [{"cluster": int(c) + 1, "size": int((labels == c).sum()),
                 **{TF("moyenne {0}", col): float(profile.get_group(c)[col].mean()) for col in cols}} for c in sorted(set(labels))]
    # projection sur les 2 premières composantes principales pour visualiser les groupes
    Z = _z(data) if len(cols) > 1 else None
    proj = None
    if Z is not None:
        U, S, _ = np.linalg.svd(Z, full_matrices=False)
        sc = U[:, :2] * S[:2]
        proj = [{"pc1": float(sc[i, 0]), "pc2": float(sc[i, 1]), "group": TF("Groupe {0}", int(labels[i]) + 1)} for i in _sample(len(Z))]
    quality = T("bonne") if sil is not None and sil >= 0.5 else T("moyenne") if sil is not None and sil >= 0.25 else T("faible")
    return {
        "test": TF("K-means ({0} groupes, {1})", k, T("variables centrées-réduites") if standardize else T("unités d'origine")),
        "n": int(len(data)), "n_dropped": int(len(df) - len(data)), "columns": cols, "k": k,
        "silhouette": sil, "inertia": float(km.inertia_), "clusters": clusters, "elbow": elbow, "projection": proj,
        "interpretation": _fr_text(TF("Les {0} observations ont été réparties en {1} groupes. Silhouette moyenne : {2:.2f} (séparation {3}). Comparez plusieurs valeurs de k avec la courbe du coude et la silhouette avant de conclure.", len(data), k, sil, quality) if sil is not None else T("Silhouette non calculable.")),
        "warnings": [T("Le k-means suppose des groupes de forme à peu près sphérique et de tailles comparables ; le résultat dépend de l'initialisation (graine fixée pour la reproductibilité).")],
    }


def hierarchical_analysis(df: pd.DataFrame, columns: list[str] | None = None, k: int = 3,
                          method: str = "ward", standardize: bool = True) -> dict[str, Any]:
    from scipy.cluster.hierarchy import cophenet, dendrogram, fcluster, linkage
    from scipy.spatial.distance import pdist
    data, cols = _matrix(df, columns, min_cols=1)
    if method not in ("ward", "average", "complete", "single"):
        raise AnalysisInputError(T("Méthode d'agrégation inconnue."))
    if len(data) > 5000:
        raise AnalysisInputError(T("La classification hiérarchique est limitée à 5 000 observations."))
    if not 2 <= k <= 15 or len(data) <= k:
        raise AnalysisInputError(T("Nombre de groupes invalide (entre 2 et 15, et inférieur au nombre d'observations)."))
    X = _z(data) if standardize else data.to_numpy(float)
    Zl = linkage(X, method=method)
    coph, _ = cophenet(Zl, pdist(X))
    labels = fcluster(Zl, t=k, criterion="maxclust")
    dg = dendrogram(Zl, truncate_mode="lastp", p=min(30, len(data)), no_plot=True)
    profile = data.assign(_c=labels).groupby("_c")
    clusters = [{"cluster": int(c), "size": int((labels == c).sum()),
                 **{TF("moyenne {0}", col): float(profile.get_group(c)[col].mean()) for col in cols}} for c in sorted(set(labels))]
    return {
        "test": TF("Classification ascendante hiérarchique ({0})", method),
        "n": int(len(data)), "n_dropped": int(len(df) - len(data)), "columns": cols, "k": k,
        "cophenetic_correlation": float(coph), "clusters": clusters,
        "dendrogram": {"icoord": dg["icoord"], "dcoord": dg["dcoord"], "leaves": [str(x) for x in dg["ivl"]]},
        "interpretation": _fr_text(TF("Coupure de l'arbre en {0} groupes. Corrélation cophénétique : {1:.2f} ({2} fidélité de l'arbre aux distances d'origine).", k, coph, T('bonne') if coph >= 0.75 else T('moyenne'))),
    }

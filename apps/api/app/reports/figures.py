"""Graphiques des rapports (matplotlib, rendu hors écran). Données = jeu de données courant ou résultats enregistrés."""
from __future__ import annotations

import io

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
import numpy as np  # noqa: E402
import pandas as pd  # noqa: E402

from .doc import Figure  # noqa: E402

NIGHT, ELECTRIC, GRID, SIGNAL = "#0B1F4B", "#2F6BFF", "#DDE3EE", "#12A27E"
PALETTE = [ELECTRIC, NIGHT, SIGNAL, "#D98E04", "#8A5CF6", "#D64045"]


def _style(ax):
    ax.spines[["top", "right"]].set_visible(False)
    ax.spines[["left", "bottom"]].set_color("#9AA6BC")
    ax.tick_params(colors="#3A4559", labelsize=8)
    ax.grid(True, color=GRID, linewidth=0.6)
    ax.set_axisbelow(True)


def _png(fig) -> bytes:
    buf = io.BytesIO()
    fig.savefig(buf, format="png", dpi=160, bbox_inches="tight")
    plt.close(fig)
    return buf.getvalue()


def _box(groups: dict[str, np.ndarray], ylabel: str, caption: str) -> Figure:
    fig, ax = plt.subplots(figsize=(6, 3.2))
    names = list(groups)[:12]
    bp = ax.boxplot([groups[n] for n in names], patch_artist=True, widths=0.5)
    for b in bp["boxes"]:
        b.set(facecolor="#E8EFFF", edgecolor=ELECTRIC)
    for m in bp["medians"]:
        m.set(color=NIGHT, linewidth=1.6)
    ax.set_xticks(range(1, len(names) + 1), names)
    ax.set_ylabel(ylabel, fontsize=9)
    _style(ax)
    return Figure(_png(fig), caption)


def _hist(x: np.ndarray, name: str) -> Figure:
    fig, ax = plt.subplots(figsize=(6, 3))
    ax.hist(x, bins="auto", color=ELECTRIC, edgecolor="white", linewidth=0.5)
    ax.set_xlabel(name, fontsize=9)
    ax.set_ylabel("Effectif", fontsize=9)
    _style(ax)
    return Figure(_png(fig), f"Distribution de « {name} » (n = {len(x)})")


def figures_for(kind: str, params: dict, result: dict, df: pd.DataFrame | None) -> list[Figure]:
    try:
        return _figures(kind, params, result, df)
    except Exception:  # un graphique ne doit jamais empêcher le rapport ; l'absence est visible
        return []


def _num(df, col):
    return pd.to_numeric(df[col], errors="coerce").dropna().to_numpy()


def _figures(kind, p, r, df) -> list[Figure]:
    figs: list[Figure] = []
    if df is not None and "value" in p and "group" in p and p["value"] in df and p["group"] in df:
        d = df[[p["value"], p["group"]]].dropna()
        groups = {str(g): pd.to_numeric(s, errors="coerce").dropna().to_numpy() for g, s in d.groupby(p["group"])[p["value"]]}
        figs.append(_box(groups, p["value"], f"« {p['value']} » selon « {p['group']} »"))
    elif df is not None and "col_a" in p and kind in ("ttest_paired", "wilcoxon") and {p["col_a"], p["col_b"]} <= set(df.columns):
        figs.append(_box({p["col_a"]: _num(df, p["col_a"]), p["col_b"]: _num(df, p["col_b"])}, "Valeur",
                         f"« {p['col_a']} » et « {p['col_b']} »"))
    elif df is not None and kind in ("normality", "lilliefors") and p.get("column") in df:
        figs.append(_hist(_num(df, p["column"]), p["column"]))
    elif df is not None and kind == "descriptive":
        for col in [c for c in r if isinstance(r[c], dict)][:4]:
            if col in df:
                figs.append(_hist(_num(df, col), col))
    if kind == "forecast" and r.get("history") and r.get("forecast"):
        h, f = r["history"], r["forecast"]
        hx, fx = pd.to_datetime([p["date"] for p in h]), pd.to_datetime([p["date"] for p in f])
        fig, ax = plt.subplots(figsize=(6.5, 3))
        ax.plot(hx, [p["value"] for p in h], color=NIGHT, linewidth=1.4, label="Observé")
        ax.fill_between(fx, [p["lower"] for p in f], [p["upper"] for p in f], color=ELECTRIC, alpha=0.18,
                        label=f"Intervalle {round(100 * r.get('confidence', 0.95))} %")
        ax.plot(fx, [p["mean"] for p in f], color=ELECTRIC, linewidth=1.6, linestyle="--", label="Prévision")
        ax.legend(fontsize=7, frameon=False)
        ax.tick_params(labelsize=7)
        fig.autofmt_xdate()
        figs.append(Figure(_png(fig), f"Prévision de « {r.get('value', '')} »"))
    if kind == "correlation" and r.get("matrix"):
        m, cols = np.array(r["matrix"], dtype=float), r.get("columns", [])
        fig, ax = plt.subplots(figsize=(1.2 + 0.55 * len(cols), 1 + 0.5 * len(cols)))
        im = ax.imshow(m, cmap="RdBu_r", vmin=-1, vmax=1)
        ax.set_xticks(range(len(cols)), cols, rotation=45, ha="right", fontsize=8)
        ax.set_yticks(range(len(cols)), cols, fontsize=8)
        if len(cols) <= 12:
            for i in range(len(cols)):
                for j in range(len(cols)):
                    ax.text(j, i, f"{m[i, j]:.2f}".replace(".", ","), ha="center", va="center", fontsize=7,
                            color="white" if abs(m[i, j]) > 0.6 else NIGHT)
        fig.colorbar(im, ax=ax, shrink=0.8)
        figs.append(Figure(_png(fig), "Matrice de corrélation"))
    res = r.get("residuals")
    if isinstance(res, dict) and res.get("fitted"):
        fig, ax = plt.subplots(figsize=(6, 3))
        ax.scatter(res["fitted"], res["residuals"], s=10, color=ELECTRIC, alpha=0.7)
        ax.axhline(0, color=NIGHT, linewidth=1)
        ax.set_xlabel("Valeurs ajustées", fontsize=9)
        ax.set_ylabel("Résidus", fontsize=9)
        _style(ax)
        figs.append(Figure(_png(fig), "Résidus en fonction des valeurs ajustées"))
    fi = r.get("feature_importance") or next((m.get("feature_importance") for m in r.get("models", []) or []
                                               if m.get("feature_importance")), None)
    if fi:
        fi = fi[:12][::-1]
        fig, ax = plt.subplots(figsize=(6, 0.4 + 0.28 * len(fi)))
        ax.barh([x["name"] for x in fi], [x["importance"] for x in fi], color=ELECTRIC)
        ax.set_xlabel("Importance", fontsize=9)
        _style(ax)
        figs.append(Figure(_png(fig), "Importance des variables"))
    return figs

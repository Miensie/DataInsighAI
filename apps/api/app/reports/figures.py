"""Graphiques des rapports (matplotlib, rendu hors écran). Données = jeu de données courant ou résultats enregistrés."""
from __future__ import annotations

import io

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
import numpy as np  # noqa: E402
import pandas as pd  # noqa: E402

from .doc import Figure  # noqa: E402
from datainsight_engine.i18n import T, TF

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
    ax.set_ylabel(T("Effectif"), fontsize=9)
    _style(ax)
    return Figure(_png(fig), TF("Distribution de « {0} » (n = {1})", name, len(x)))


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
        figs.append(_box(groups, p["value"], TF("« {0} » selon « {1} »", p['value'], p['group'])))
    elif df is not None and "col_a" in p and kind in ("ttest_paired", "wilcoxon") and {p["col_a"], p["col_b"]} <= set(df.columns):
        figs.append(_box({p["col_a"]: _num(df, p["col_a"]), p["col_b"]: _num(df, p["col_b"])}, T("Valeur"),
                         f"« {p['col_a']} » et « {p['col_b']} »"))
    elif df is not None and kind in ("normality", "lilliefors") and p.get("column") in df:
        figs.append(_hist(_num(df, p["column"]), p["column"]))
    elif df is not None and kind == "descriptive":
        for col in [c for c in r if isinstance(r[c], dict)][:4]:
            if col in df:
                figs.append(_hist(_num(df, col), col))
    if kind == "control_chart" and r.get("points"):
        for name, pts, flag in ((r.get("chart_name", "Carte de contrôle"), r["points"], True),
                                *(((r["secondary"]["name"], r["secondary"]["points"], False),) if r.get("secondary") else ())):
            fig, ax = plt.subplots(figsize=(6.5, 2.8))
            xs = range(1, len(pts) + 1)
            ax.plot(xs, [p["value"] for p in pts], color=NIGHT, linewidth=1.2, marker="o", markersize=3)
            for key, style in (("cl", "-"), ("ucl", "--"), ("lcl", "--")):
                ax.step(xs, [p[key] for p in pts], where="mid", color=ELECTRIC if key == "cl" else "#c0392b",
                        linewidth=1, linestyle=style)
            if flag:
                bad = [(i + 1, p["value"]) for i, p in enumerate(pts) if p.get("rules")]
                if bad:
                    ax.scatter(*zip(*bad), color="#c0392b", s=28, zorder=3, label=T("Signal (règles de Nelson)"))
                    ax.legend(fontsize=7, frameon=False)
            ax.tick_params(labelsize=7)
            figs.append(Figure(_png(fig), name))
    if kind == "capability" and r.get("histogram"):
        e, c = r["histogram"]["edges"], r["histogram"]["counts"]
        fig, ax = plt.subplots(figsize=(6.5, 3))
        ax.bar(e[:-1], c, width=np.diff(e), align="edge", color=ELECTRIC, alpha=0.35, edgecolor="white")
        xs = np.linspace(min(e[0], r.get("lsl") or e[0]), max(e[-1], r.get("usl") or e[-1]), 200)
        dens = np.exp(-0.5 * ((xs - r["mean"]) / r["sigma_overall"]) ** 2) / (r["sigma_overall"] * np.sqrt(2 * np.pi))
        ax.plot(xs, dens * sum(c) * (e[1] - e[0]), color=NIGHT, linewidth=1.3)
        for k, lab in (("lsl", "LSL"), ("usl", "USL"), ("target", T("Cible"))):
            if r.get(k) is not None:
                ax.axvline(r[k], color="#c0392b" if k != "target" else NIGHT, linestyle="--", linewidth=1)
                ax.text(r[k], ax.get_ylim()[1] * 0.95, lab, fontsize=7, ha="center")
        ax.tick_params(labelsize=7)
        figs.append(Figure(_png(fig), TF("Capabilité de « {0} »", r.get('value', ''))))
    if kind == "doe_factorial" and r.get("effects"):
        ef = r["effects"][:15][::-1]
        fig, ax = plt.subplots(figsize=(6.5, 0.6 + 0.28 * len(ef)))
        ax.barh([e["term"] for e in ef], [abs(e["effect"]) for e in ef],
                color=[ELECTRIC if e["significant"] else "#b8c4d6" for e in ef])
        if r.get("lenth_margin"):
            ax.axvline(r["lenth_margin"], color="#c0392b", linestyle="--", linewidth=1)
        ax.tick_params(labelsize=7)
        figs.append(Figure(_png(fig), T("Effets (valeur absolue), en couleur les effets significatifs")))
    if kind == "gage_rr" and r.get("components"):
        keep = [c for c in r["components"] if not c["source"].startswith("  ") and c["source"] != "Variation totale"]
        fig, ax = plt.subplots(figsize=(6.5, 2.8))
        xs = np.arange(len(keep))
        ax.bar(xs - 0.2, [c["contribution_percent"] for c in keep], 0.4, color=ELECTRIC, label="% contribution")
        ax.bar(xs + 0.2, [c["study_var_percent"] for c in keep], 0.4, color=NIGHT, label=T("% variation de l'étude"))
        ax.set_xticks(xs, [c["source"].split(" (")[0] for c in keep], fontsize=7)
        ax.legend(fontsize=7, frameon=False)
        ax.tick_params(labelsize=7)
        figs.append(Figure(_png(fig), T("Composantes de la variation")))
    if kind == "accuracy_profile" and r.get("levels"):
        lv = r["levels"]
        xs = [v["x_mean"] for v in lv]
        fig, ax = plt.subplots(figsize=(6.5, 3))
        ax.plot(xs, [v["recovery"] for v in lv], color=NIGHT, marker="o", markersize=4, linewidth=1.2, label=T("Recouvrement"))
        ax.plot(xs, [v["low_rel"] for v in lv], color=ELECTRIC, linestyle="--", linewidth=1, label=T("Limites de tolérance"))
        ax.plot(xs, [v["high_rel"] for v in lv], color=ELECTRIC, linestyle="--", linewidth=1)
        for y in (100 * (1 - r["lambda"]), 100 * (1 + r["lambda"])):
            ax.axhline(y, color="#c0392b", linewidth=0.9)
        ax.axhline(100, color="#b8c4d6", linewidth=0.8)
        ax.set_ylabel("%", fontsize=7)
        ax.legend(fontsize=7, frameon=False)
        ax.tick_params(labelsize=7)
        figs.append(Figure(_png(fig), T("Profil d'exactitude (en rouge : limites d'acceptation)")))
    if kind == "pls_regression" and r.get("points"):
        pts = r["points"]
        fig, ax = plt.subplots(figsize=(4.5, 4))
        ax.scatter([p["observed"] for p in pts], [p["predicted_cv"] for p in pts], s=10, color=ELECTRIC)
        lo, hi = min(p["observed"] for p in pts), max(p["observed"] for p in pts)
        ax.plot([lo, hi], [lo, hi], color=NIGHT, linewidth=0.8)
        ax.set_xlabel(T("Observé"), fontsize=7)
        ax.set_ylabel(T("Prédit (validation croisée)"), fontsize=7)
        ax.tick_params(labelsize=7)
        figs.append(Figure(_png(fig), T("PLS : valeurs prédites en validation croisée")))
    if kind == "pareto" and r.get("items"):
        it = r["items"][:15]
        fig, ax = plt.subplots(figsize=(6.5, 3))
        ax.bar(range(len(it)), [i["value"] for i in it], color=[ELECTRIC if i["vital"] else "#b8c4d6" for i in it])
        ax.set_xticks(range(len(it)), [i["category"] for i in it], rotation=40, ha="right", fontsize=7)
        ax2 = ax.twinx()
        ax2.plot(range(len(it)), [i["cumulative_percent"] for i in it], color=NIGHT, marker="o", markersize=3, linewidth=1.2)
        ax2.axhline(100 * r.get("threshold", 0.8), color="#c0392b", linestyle="--", linewidth=0.8)
        ax2.set_ylim(0, 105)
        ax.tick_params(labelsize=7)
        ax2.tick_params(labelsize=7)
        figs.append(Figure(_png(fig), TF("Pareto de « {0} »", r.get('category', ''))))
    if kind == "forecast" and r.get("history") and r.get("forecast"):
        h, f = r["history"], r["forecast"]
        hx, fx = pd.to_datetime([p["date"] for p in h]), pd.to_datetime([p["date"] for p in f])
        fig, ax = plt.subplots(figsize=(6.5, 3))
        ax.plot(hx, [p["value"] for p in h], color=NIGHT, linewidth=1.4, label=T("Observé"))
        ax.fill_between(fx, [p["lower"] for p in f], [p["upper"] for p in f], color=ELECTRIC, alpha=0.18,
                        label=f"Intervalle {round(100 * r.get('confidence', 0.95))} %")
        ax.plot(fx, [p["mean"] for p in f], color=ELECTRIC, linewidth=1.6, linestyle="--", label=T("Prévision"))
        ax.legend(fontsize=7, frameon=False)
        ax.tick_params(labelsize=7)
        fig.autofmt_xdate()
        figs.append(Figure(_png(fig), TF("Prévision de « {0} »", r.get('value', ''))))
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
        figs.append(Figure(_png(fig), T("Matrice de corrélation")))
    res = r.get("residuals")
    if isinstance(res, dict) and res.get("fitted"):
        fig, ax = plt.subplots(figsize=(6, 3))
        ax.scatter(res["fitted"], res["residuals"], s=10, color=ELECTRIC, alpha=0.7)
        ax.axhline(0, color=NIGHT, linewidth=1)
        ax.set_xlabel(T("Valeurs ajustées"), fontsize=9)
        ax.set_ylabel(T("Résidus"), fontsize=9)
        _style(ax)
        figs.append(Figure(_png(fig), T("Résidus en fonction des valeurs ajustées")))
    fi = r.get("feature_importance") or next((m.get("feature_importance") for m in r.get("models", []) or []
                                               if m.get("feature_importance")), None)
    if fi:
        fi = fi[:12][::-1]
        fig, ax = plt.subplots(figsize=(6, 0.4 + 0.28 * len(fi)))
        ax.barh([x["name"] for x in fi], [x["importance"] for x in fi], color=ELECTRIC)
        ax.set_xlabel(T("Importance"), fontsize=9)
        _style(ax)
        figs.append(Figure(_png(fig), T("Importance des variables")))
    return figs

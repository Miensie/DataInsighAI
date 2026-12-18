"""Plan de validation (profil d'exactitude) en classeur Excel : création du fichier à remplir et relecture.

Même disposition que le complément Excel « Accuracy Profile » : une feuille Plan_Validation (niveau, série,
répétition, valeur de référence X, réponse Y) et, pour une méthode indirecte, une feuille Plan_Etalonnage.
"""
from __future__ import annotations

import io
from pathlib import Path

import pandas as pd

from datainsight_engine.hypothesis import AnalysisInputError
from datainsight_engine.i18n import T, TF

VALIDATION_SHEET, CALIBRATION_SHEET, PARAMS_SHEET = "Plan_Validation", "Plan_Etalonnage", "Paramètres"
# Colonnes du tableau relu ; fixes pour que le formulaire d'analyse les reconnaisse quelle que soit la langue
COLUMNS = ["Niveau", "Série", "Répétition", "X", "Y"]
PLAN_COL, VALIDATION, CALIBRATION = "Plan", "Validation", "Étalonnage"

# Données de démonstration reprises du complément d'origine
_B3_VAL = [(lv, s, x, y) for lv, x, ys in (
    ("A", 0.40, ((22.6, 22.1, 22.4), (23.3, 24.1, 23.9), (23.8, 23.6, 23.5))),
    ("B", 2.0, ((135.0, 135.1, 129.9), (137.6, 135.2, 138.8), (136.3, 135.1, 134.4))),
    ("C", 4.0, ((275.2, 276.9, 261.3), (268.1, 269.7, 276.9), (271.6, 273.3, 275.0))))
    for s, reps in enumerate(ys, 1) for y in reps]
_B3_CAL = [(lv, s, x, y) for lv, x, ys in (
    ("Bas", 0.4, ((22.7, 23.1), (22.9, 23.2), (21.9, 22.1))),
    ("Haut", 4.0, ((281.6, 275.3), (275.3, 274.6), (272.0, 273.0))))
    for s, reps in enumerate(ys, 1) for y in reps]
_NACL_VAL = [(lv, s, x, y) for lv, x, ys in (
    ("N1", 50.0, ((49.82, 50.14, 49.95), (50.31, 49.76, 50.08), (50.22, 49.91, 50.05))),
    ("N2", 150.0, ((149.45, 150.82, 150.11), (151.03, 149.78, 150.44), (150.29, 149.62, 150.87))),
    ("N3", 300.0, ((299.12, 300.84, 300.23), (301.45, 299.67, 300.91), (300.34, 299.88, 301.12))))
    for s, reps in enumerate(ys, 1) for y in reps]
DEMOS = {
    "feinberg": {"method_type": "indirect", "method": "Dosage du nicotinamide (vitamine B3) dans le lait par HPLC fluorimétrique",
                 "material": "Nicotinamide", "unit": "mg/L", "lam": 0.10, "beta": 0.80, "validation": _B3_VAL, "calibration": _B3_CAL},
    "nacl": {"method_type": "direct", "method": "Dosage du NaCl par titrimétrie (méthode de Mohr)",
             "material": "Chlorure de sodium (NaCl)", "unit": "mg/L", "lam": 0.05, "beta": 0.80, "validation": _NACL_VAL},
}


def _rows(data, prefix, K, I, J):
    """Lignes (niveau, série, répétition, X, Y) : vides pour un plan neuf, remplies pour une démonstration."""
    if data:
        out, rep = [], {}
        for lv, s, x, y in data:
            rep[(lv, s)] = rep.get((lv, s), 0) + 1
            out.append([lv, TF("Jour {0}", s), rep[(lv, s)], x, y])
        return out
    return [[f"{prefix}{k}", TF("Jour {0}", i), j, None, None]
            for k in range(1, K + 1) for i in range(1, I + 1) for j in range(1, J + 1)]


def plan_workbook(method_type: str = "indirect", K: int = 3, I: int = 3, J: int = 3, K_cal: int = 2, J_cal: int = 2,
                  unit: str = "", method: str = "", material: str = "", demo: str | None = None) -> bytes:
    """Classeur .xlsx à remplir (ou rempli avec un jeu de démonstration), à réimporter tel quel dans DataEasy."""
    from openpyxl import Workbook
    from openpyxl.styles import Alignment, Font, PatternFill

    d = DEMOS.get(demo or "")
    if demo and not d:
        raise AnalysisInputError(TF("Jeu de démonstration inconnu : {0}", demo))
    if d:
        method_type, unit, method, material = d["method_type"], d["unit"], d["method"], d["material"]
    if method_type not in ("direct", "indirect"):
        raise AnalysisInputError(T("Type de méthode : direct ou indirect."))
    for name, v, lo, hi in (("K", K, 2, 15), ("I", I, 2, 20), ("J", J, 2, 10), ("K'", K_cal, 2, 10), ("J'", J_cal, 1, 10)):
        if not lo <= v <= hi:
            raise AnalysisInputError(TF("{0} doit être compris entre {1} et {2}.", name, lo, hi))
    direct = method_type == "direct"
    u = f" ({unit})" if unit else ""
    head_fill, input_fill = PatternFill("solid", fgColor="18212F"), PatternFill("solid", fgColor="FFF8DB")

    wb = Workbook()
    sheets = [(wb.active, VALIDATION_SHEET,
               [T("Niveau (k)"), T("Série (i)"), T("Répétition (j)"), T("Valeur de référence X") + u,
                (T("Concentration mesurée Z") + u) if direct else T("Réponse instrumentale Y"), T("Remarque")],
               _rows(d and d["validation"], "N", K, I, J))]
    if not direct:
        sheets.append((wb.create_sheet(), CALIBRATION_SHEET,
                       [T("Niveau étalon (k')"), T("Série (i)"), T("Répétition (j')"), T("Concentration étalon X") + u,
                        T("Réponse instrumentale Y")],
                       _rows(d and d.get("calibration"), "E", K_cal, I, J_cal)))
    for ws, title, head, rows in sheets:
        ws.title = title
        ws.append(head)
        for r in rows:
            ws.append(r)
        for c in ws[1]:
            c.fill, c.font, c.alignment = head_fill, Font(bold=True, color="FFFFFF"), Alignment(wrap_text=True, vertical="center")
        for row in ws.iter_rows(min_row=2, min_col=4, max_col=5):
            for c in row:
                c.fill = input_fill
        for col, w in zip("ABCDEF", (14, 12, 14, 28, 28, 22)):
            ws.column_dimensions[col].width = w
        ws.freeze_panes = "A2"

    ws = wb.create_sheet(PARAMS_SHEET)
    for r in ((T("Méthode"), method), (T("Matériau"), material), (T("Unité"), unit),
              (T("Type de méthode"), T("Directe (sans étalonnage)") if direct else T("Indirecte (étalonnage requis)")),
              (T("Niveaux de concentration K"), K if not d else None), (T("Séries I"), I if not d else None),
              (T("Répétitions J"), J if not d else None),
              *(() if direct else ((T("Niveaux d'étalonnage K'"), K_cal if not d else None),
                                   (T("Répétitions d'étalonnage J'"), J_cal if not d else None))),
              (None, None),
              (T("Mode d'emploi"), T("Remplissez les cellules jaunes (X et Y), sans changer le nom des feuilles ni l'ordre "
                                     "des colonnes, puis importez ce fichier dans DataEasy.")),):
        ws.append(list(r))
    ws.column_dimensions["A"].width, ws.column_dimensions["B"].width = 30, 70
    for c in ws["A"]:
        c.font = Font(bold=True)
    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()


def read_plan_workbook(path: str | Path) -> pd.DataFrame | None:
    """Relit un classeur au format du plan de validation : un seul tableau (Niveau, Série, Répétition, X, Y),
    plus une colonne Plan (Validation / Étalonnage) s'il contient des mesures d'étalonnage. None sinon."""
    xl = pd.ExcelFile(path, engine="openpyxl")
    if VALIDATION_SHEET not in xl.sheet_names:
        return None

    def sheet(name):
        df = pd.read_excel(xl, sheet_name=name, header=0, usecols=range(5))
        if df.shape[1] < 5:
            raise AnalysisInputError(TF("Feuille « {0} » incomplète : 5 colonnes attendues.", name))
        df.columns = COLUMNS
        return df.dropna(subset=["X", "Y"], how="all")

    val = sheet(VALIDATION_SHEET)
    cal = sheet(CALIBRATION_SHEET) if CALIBRATION_SHEET in xl.sheet_names else None
    if cal is None or cal.empty:
        return val.reset_index(drop=True)
    return pd.concat([cal.assign(**{PLAN_COL: CALIBRATION}), val.assign(**{PLAN_COL: VALIDATION})], ignore_index=True)

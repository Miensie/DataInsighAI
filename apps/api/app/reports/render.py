"""Rendus PDF (reportlab), Word (python-docx), Excel (openpyxl) et CSV d'un ReportDoc."""
from __future__ import annotations

import csv
import io

from .doc import ReportDoc, Table, _flat, fmt
from datainsight_engine.i18n import T, TF, kv, lang, sep

NIGHT, ELECTRIC = "#0B1F4B", "#2F6BFF"
GENERAL_METHOD = ("Tous les calculs ont été réalisés par le moteur scientifique de DataEasy (Python : NumPy, pandas, SciPy, statsmodels, scikit-learn) à partir du fichier d'origine, sur lequel ont été rejouées les transformations listées. Les paramètres de chaque analyse sont indiqués ci-dessous.")


def _conclusion(doc: ReportDoc) -> list[str]:
    if doc.conclusion.strip():
        return [doc.conclusion.strip()]
    lines = [kv(a.title, a.decision) + "." for a in doc.analyses if a.decision]
    return ([T("Synthèse des décisions statistiques (conclusion rédigée automatiquement à partir des résultats) :")] + lines
            if lines else [T("Aucune conclusion n'a été rédigée.")])


def _limits(doc: ReportDoc) -> list[str]:
    out = list(doc.general_limits)
    for a in doc.analyses:
        out += [kv(a.title, x) for x in a.limits]
    return out


def _params(p: dict) -> str:
    return sep().join(f"{k} = {fmt(v)}" for k, v in p.items()) or T("paramètres par défaut")


# ------------------------------------------------------------------------------------------------- PDF
def _fonts() -> tuple[str, str]:
    """Police Unicode (R², η², α…) : DejaVu Sans fournie avec matplotlib. Repli sur Helvetica sinon."""
    from pathlib import Path
    import matplotlib
    from reportlab.pdfbase import pdfmetrics
    from reportlab.pdfbase.ttfonts import TTFont
    if "DejaVu" in pdfmetrics.getRegisteredFontNames():
        return "DejaVu", "DejaVu-Bold"
    d = Path(matplotlib.get_data_path()) / "fonts" / "ttf"
    try:
        pdfmetrics.registerFont(TTFont("DejaVu", str(d / "DejaVuSans.ttf")))
        pdfmetrics.registerFont(TTFont("DejaVu-Bold", str(d / "DejaVuSans-Bold.ttf")))
        return "DejaVu", "DejaVu-Bold"
    except Exception:
        return "Helvetica", "Helvetica-Bold"


def render_pdf(doc: ReportDoc) -> bytes:
    from reportlab.lib import colors
    from reportlab.lib.enums import TA_LEFT
    from reportlab.lib.pagesizes import A4
    from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
    from reportlab.lib.units import cm
    from reportlab.platypus import (Image, KeepTogether, PageBreak, Paragraph, SimpleDocTemplate, Spacer,
                                    Table as RLTable, TableStyle)
    from xml.sax.saxutils import escape

    font, bold = _fonts()
    ss = getSampleStyleSheet()
    base = ParagraphStyle("b", parent=ss["Normal"], fontName=font, fontSize=9.5, leading=13.5, alignment=TA_LEFT)
    h1 = ParagraphStyle("h1", parent=base, fontName=bold, fontSize=15, leading=19, spaceBefore=6,
                        spaceAfter=8, textColor=colors.HexColor(NIGHT))
    h2 = ParagraphStyle("h2", parent=base, fontName=bold, fontSize=11.5, leading=15, spaceBefore=10,
                        spaceAfter=4, textColor=colors.HexColor(NIGHT))
    small = ParagraphStyle("s", parent=base, fontSize=8, leading=10.5, textColor=colors.HexColor("#5B6577"))
    cell = ParagraphStyle("c", parent=base, fontSize=7.5, leading=9.5)
    P = lambda t, st=base: Paragraph(escape(str(t)), st)  # noqa: E731

    def table(t: Table):
        rows = [[P(c, cell) for c in t.columns]] + [[P(fmt(v), cell) for v in r] for r in t.rows[:200]]
        tb = RLTable(rows, repeatRows=1, hAlign="LEFT",
                     colWidths=[(17 * cm) / max(1, len(t.columns))] * len(t.columns) if len(t.columns) > 3 else None)
        tb.setStyle(TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#E8EFFF")),
            ("LINEBELOW", (0, 0), (-1, 0), 0.8, colors.HexColor(ELECTRIC)),
            ("LINEBELOW", (0, 1), (-1, -1), 0.25, colors.HexColor("#DDE3EE")),
            ("VALIGN", (0, 0), (-1, -1), "TOP"), ("TOPPADDING", (0, 0), (-1, -1), 2), ("BOTTOMPADDING", (0, 0), (-1, -1), 2)]))
        out = [P(t.title, small)] if t.title else []
        out.append(tb)
        if len(t.rows) > 200:
            out.append(P(TF("… {0} lignes non affichées (voir l'export Excel).", len(t.rows) - 200), small))
        return out + [Spacer(1, 6)]

    def image(png: bytes, width=13 * cm):
        from reportlab.lib.utils import ImageReader
        ir = ImageReader(io.BytesIO(png))
        w, h = ir.getSize()
        return Image(io.BytesIO(png), width=width, height=width * h / w)

    def footer(c, d):
        c.saveState()
        c.setFont(font, 7.5)
        c.setFillColor(colors.HexColor("#5B6577"))
        c.drawString(2 * cm, 1.2 * cm, f"{doc.organization} - {doc.title}")
        c.drawRightString(A4[0] - 2 * cm, 1.2 * cm, TF("Page {0}", d.page))
        c.setStrokeColor(colors.HexColor(ELECTRIC))
        c.setLineWidth(1.2)
        c.line(2 * cm, A4[1] - 1.3 * cm, 4.5 * cm, A4[1] - 1.3 * cm)
        c.restoreState()

    s: list = []
    if doc.logo_png:
        s += [image(doc.logo_png, 3.5 * cm), Spacer(1, 18)]
    s += [Spacer(1, 40), Paragraph(escape(doc.title), ParagraphStyle("t", parent=h1, fontSize=24, leading=29)),
          P(doc.organization, h2), Spacer(1, 8),
          P(TF("Projet : {0}", doc.project)), P(TF("Auteur : {0}", doc.author)), P(TF("Date : {0}", doc.date.strftime('%d/%m/%Y' if lang() == 'fr' else '%Y-%m-%d'))),
          P(TF("Analyses incluses : {0}", len(doc.analyses))), PageBreak()]
    s.append(P(T("1. Présentation des données"), h1))
    for d in doc.datasets:
        s += [P(f"{d.name} ({d.filename}) - {d.n_rows} lignes, {d.n_cols} variables", h2)]
        s += [P(T("Transformations appliquées : ") + ("; ".join(d.transformations) if d.transformations else "aucune"), small)]
        s += table(d.columns)
    s += [P(T("2. Objectif de l'étude"), h1), P(doc.objective.strip() or T("Objectif non renseigné."))]
    s += [P(T("3. Méthodologie"), h1), P(T(GENERAL_METHOD))]
    for a in doc.analyses:
        s += [P(a.title, h2), P(TF("Paramètres : {0}", _params(a.params)), small)]
        s += [P(T("Conditions d'application : ") + "; ".join(a.conditions), small)] if a.conditions else []
        s += [P(TF("Exécutée le {0} · moteur {1} · identifiant {2}", a.created_at, a.engine_version, a.id), small)]
    s += [P(T("4. Résultats, tableaux et graphiques"), h1)]
    for a in doc.analyses:
        s.append(P(a.title, h2))
        s += [P(h) for h in a.hypotheses]
        for t in a.tables:
            s += table(t)
        if a.decision:
            s.append(P(TF("Décision : {0}", a.decision), ParagraphStyle("d", parent=base, fontName=bold)))
        for f in a.figures:
            s.append(KeepTogether([image(f.png), P(f.caption, small), Spacer(1, 6)]))
    s += [P(T("5. Interprétations"), h1)]
    inter = [a for a in doc.analyses if a.interpretation]
    s += [P(kv(a.title, a.interpretation)) for a in inter] or [P(T("Aucune interprétation automatique disponible."))]
    s += [P("6. Conclusion", h1)] + [P(x) for x in _conclusion(doc)]
    s += [P(T("7. Limites de l'analyse"), h1)] + [P(f"• {x}") for x in _limits(doc)]
    buf = io.BytesIO()
    SimpleDocTemplate(buf, pagesize=A4, leftMargin=2 * cm, rightMargin=2 * cm, topMargin=2 * cm, bottomMargin=2 * cm,
                      title=doc.title, author=doc.author).build(s, onFirstPage=footer, onLaterPages=footer)
    return buf.getvalue()


# ------------------------------------------------------------------------------------------------ Word
def render_docx(doc: ReportDoc) -> bytes:
    from docx import Document
    from docx.shared import Cm, Pt, RGBColor

    d = Document()
    st = d.styles["Normal"]
    st.font.name, st.font.size = "Calibri", Pt(10)
    for name in ("Heading 1", "Heading 2", "Title"):
        d.styles[name].font.color.rgb = RGBColor(0x0B, 0x1F, 0x4B)

    def table(t: Table):
        if t.title:
            d.add_paragraph(t.title).runs[0].italic = True
        tb = d.add_table(rows=1, cols=len(t.columns))
        tb.style = "Light Grid Accent 1"
        for i, c in enumerate(t.columns):
            tb.rows[0].cells[i].text = str(c)
        for r in t.rows[:500]:
            cells = tb.add_row().cells
            for i, v in enumerate(r):
                cells[i].text = fmt(v)
        d.add_paragraph()

    if doc.logo_png:
        d.add_picture(io.BytesIO(doc.logo_png), width=Cm(3.5))
    d.add_heading(doc.title, 0)
    d.add_paragraph(doc.organization).runs[0].bold = True
    d.add_paragraph("\n".join([TF("Projet : {0}", doc.project), TF("Auteur : {0}", doc.author), TF("Date : {0}", doc.date.strftime('%d/%m/%Y' if lang() == 'fr' else '%Y-%m-%d'))]))
    d.add_page_break()
    d.add_heading(T("1. Présentation des données"), 1)
    for ds in doc.datasets:
        d.add_heading(f"{ds.name} ({ds.filename}) - {ds.n_rows} lignes, {ds.n_cols} variables", 2)
        d.add_paragraph(T("Transformations appliquées : ") + ("; ".join(ds.transformations) or "aucune"))
        table(ds.columns)
    d.add_heading(T("2. Objectif de l'étude"), 1)
    d.add_paragraph(doc.objective.strip() or T("Objectif non renseigné."))
    d.add_heading(T("3. Méthodologie"), 1)
    d.add_paragraph(T(GENERAL_METHOD))
    for a in doc.analyses:
        d.add_heading(a.title, 2)
        d.add_paragraph(TF("Paramètres : {0}", _params(a.params)))
        if a.conditions:
            d.add_paragraph(T("Conditions d'application : ") + "; ".join(a.conditions))
        d.add_paragraph(TF("Exécutée le {0} · moteur {1} · identifiant {2}", a.created_at, a.engine_version, a.id))
    d.add_heading(T("4. Résultats, tableaux et graphiques"), 1)
    for a in doc.analyses:
        d.add_heading(a.title, 2)
        for h in a.hypotheses:
            d.add_paragraph(h)
        for t in a.tables:
            table(t)
        if a.decision:
            d.add_paragraph().add_run(TF("Décision : {0}", a.decision)).bold = True
        for f in a.figures:
            d.add_picture(io.BytesIO(f.png), width=Cm(15))
            d.add_paragraph(f.caption).runs[0].italic = True
    d.add_heading(T("5. Interprétations"), 1)
    inter = [a for a in doc.analyses if a.interpretation]
    for a in inter:
        d.add_paragraph(kv(a.title, a.interpretation))
    if not inter:
        d.add_paragraph(T("Aucune interprétation automatique disponible."))
    d.add_heading("6. Conclusion", 1)
    for x in _conclusion(doc):
        d.add_paragraph(x)
    d.add_heading(T("7. Limites de l'analyse"), 1)
    for x in _limits(doc):
        d.add_paragraph(x, style="List Bullet")
    buf = io.BytesIO()
    d.save(buf)
    return buf.getvalue()


# --------------------------------------------------------------------------- Formules venant des données
_FORMULA_START = ("=", "+", "-", "@", "\t", "\r")


def csv_safe(v):
    """Texte lu comme une formule par un tableur (=, +, -, @) : préfixé d'une apostrophe. Les nombres restent intacts."""
    return "'" + v if isinstance(v, str) and v.startswith(_FORMULA_START) else v


# ----------------------------------------------------------------------------------------------- Excel
def render_xlsx(doc: ReportDoc) -> bytes:
    from openpyxl import Workbook
    from openpyxl.drawing.image import Image as XLImage
    from openpyxl.styles import Alignment, Font, PatternFill

    wb = Workbook()
    head_font, head_fill = Font(bold=True, color="0B1F4B"), PatternFill("solid", fgColor="E8EFFF")

    def put_table(ws, row: int, t: Table) -> int:
        if t.title:
            ws.cell(row, 1, t.title).font = Font(italic=True)
            row += 1
        for i, c in enumerate(t.columns, 1):
            x = ws.cell(row, i, str(c))
            x.font, x.fill = head_font, head_fill
        for r in t.rows:
            row += 1
            for i, v in enumerate(r, 1):
                ws.cell(row, i, v if isinstance(v, (int, float, str, bool)) or v is None else fmt(v, False))
        return row + 2

    ws = wb.active
    ws.title = T("Synthèse")
    ws["A1"] = doc.title
    ws["A1"].font = Font(bold=True, size=16, color="0B1F4B")
    info = [(T("Organisation"), doc.organization), (T("Projet"), doc.project), (T("Auteur"), doc.author),
            (T("Date"), doc.date.strftime("%d/%m/%Y")), (T("Objectif"), doc.objective or T("Non renseigné"))]
    for i, (k, v) in enumerate(info, 3):
        ws.cell(i, 1, k).font = Font(bold=True)
        ws.cell(i, 2, v)
    row = len(info) + 4
    ws.cell(row, 1, T("Analyses")).font = Font(bold=True, size=12)
    row = put_table(ws, row + 1, Table([T("Feuille"), T("Analyse"), T("Décision"), T("Interprétation")],
                                       [[f"A{i}", a.title, a.decision, a.interpretation] for i, a in enumerate(doc.analyses, 1)]))
    ws.cell(row, 1, T("Conclusion")).font = Font(bold=True, size=12)
    for x in _conclusion(doc):
        row += 1
        ws.cell(row, 1, x)
    row += 2
    ws.cell(row, 1, T("Limites")).font = Font(bold=True, size=12)
    for x in _limits(doc):
        row += 1
        ws.cell(row, 1, x)
    ws.column_dimensions["A"].width, ws.column_dimensions["B"].width = 18, 40
    ws.column_dimensions["C"].width, ws.column_dimensions["D"].width = 22, 80

    for ds in doc.datasets:
        w = wb.create_sheet((T("Données ") + ds.name)[:31].replace("/", "-").replace("\\", "-").replace("*", "").replace("?", "").replace(":", "").replace("[", "").replace("]", ""))
        put_table(w, 1, ds.columns)
    for i, a in enumerate(doc.analyses, 1):
        w = wb.create_sheet(f"A{i}")
        w["A1"] = a.title
        w["A1"].font = Font(bold=True, size=13, color="0B1F4B")
        w["A2"] = TF("Paramètres : {0}", _params(a.params))
        r = 4
        for h in a.hypotheses:
            w.cell(r, 1, h)
            r += 1
        r += 1
        for t in a.tables:
            r = put_table(w, r, t)
        if a.decision:
            w.cell(r, 1, TF("Décision : {0}", a.decision)).font = Font(bold=True)
            r += 2
        for f in a.figures:
            img = XLImage(io.BytesIO(f.png))
            img.width, img.height = img.width * 0.45, img.height * 0.45
            w.add_image(img, f"A{r}")
            r += int(img.height / 20) + 2
        w.column_dimensions["A"].width = 24
        for c in w.iter_rows():
            for x in c:
                x.alignment = Alignment(wrap_text=False, vertical="top")
    # Le rapport ne contient aucune formule : un texte commençant par « = » (nom de colonne, valeur importée)
    # reste du texte, sinon openpyxl l'écrirait comme une formule exécutée à l'ouverture.
    for sheet in wb.worksheets:
        for c in sheet.iter_rows():
            for x in c:
                if x.data_type == "f":
                    x.data_type = "s"
    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()


# ------------------------------------------------------------------------------------------------- CSV
def render_csv(doc: ReportDoc) -> bytes:
    """Format long (une valeur par ligne), séparateur « ; », décimales avec un point : réutilisable par un tableur ou du code."""
    buf = io.StringIO()
    w = csv.writer(buf, delimiter=";")
    w.writerow(["analysis_id", "analyse", "indicateur", "valeur"])
    for a in doc.analyses:
        for k, v in _flat(a.raw).items():
            if isinstance(v, (list, dict)) or k.startswith("residuals"):
                continue
            w.writerow([a.id, a.kind, csv_safe(k), csv_safe(v)])
        for key in ("coefficients", "comparisons", "models", "feature_importance"):
            for i, row in enumerate(a.raw.get(key) or []):
                if isinstance(row, dict):
                    for k, v in _flat(row).items():
                        if not isinstance(v, (list, dict)):
                            w.writerow([a.id, a.kind, csv_safe(f"{key}[{i}].{k}"), csv_safe(v)])
    return ("﻿" + buf.getvalue()).encode("utf-8")  # BOM : accents corrects à l'ouverture dans Excel


RENDERERS = {"pdf": (render_pdf, "application/pdf"),
             "docx": (render_docx, "application/vnd.openxmlformats-officedocument.wordprocessingml.document"),
             "xlsx": (render_xlsx, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"),
             "csv": (render_csv, "text/csv")}

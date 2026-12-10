"""Reads and writes the DC progress-tracker workbook in the browser (Pyodide + openpyxl).

Layout (same parse as dc-evm's load_workbook / exporting.py):
  discipline sheets are named "<num> - <name>"; row 2 holds column headers;
  milestone columns run from E to max_column-2 (then Cur %, Earned Hrs Cum);
  each line item is a block of
    header row   fill FF2E5496, column A ends with "milestones", milestone names across
    weight row   header+1, column A = line-item name, weights as 0-1 fractions
    drawing rows column A = "   TAG", B = UOM, C = budget hrs, D = qty, progress 0-1
  ending at the next header row or the discipline TOTAL row (column A fill FFFCE4D6).

load() returns a JSON model; save() writes progress (and budgets) back into the same
cells of the original file so its formulas, styles and other sheets are untouched.
"""
from __future__ import annotations

import io
import json
import re

import openpyxl

SHEET_RE = re.compile(r"^\s*(\d+)\s*-\s*(.+?)\s*$")
HEADER_FILL = "FF2E5496"
TOTAL_FILL = "FFFCE4D6"


class TrackerError(ValueError):
    pass


def _fill(cell) -> str | None:
    f = cell.fill
    if f is None or f.fill_type != "solid":
        return None
    rgb = f.fgColor.rgb
    return rgb if isinstance(rgb, str) else None


def _num(v) -> float | None:
    if isinstance(v, bool):
        return None
    if isinstance(v, (int, float)):
        return float(v)
    return None


def _is_header(ws, r: int) -> bool:
    a = ws.cell(r, 1)
    return (_fill(a) == HEADER_FILL and isinstance(a.value, str)
            and a.value.strip().lower().endswith("milestones"))


def _parse(wb) -> dict:
    disciplines = []
    for ws in wb.worksheets:
        m = SHEET_RE.match(ws.title)
        if not m:
            continue
        first_ms, last_ms = 5, ws.max_column - 2
        if last_ms < first_ms:
            continue
        lines = []
        r = 3
        while r <= ws.max_row:
            if _fill(ws.cell(r, 1)) == TOTAL_FILL:
                break
            if not _is_header(ws, r):
                r += 1
                continue
            hdr, wrow = r, r + 1
            name = str(ws.cell(wrow, 1).value or "").strip()
            milestones = []
            for c in range(first_ms, last_ms + 1):
                w = _num(ws.cell(wrow, c).value)
                if w is None:
                    continue
                label = ws.cell(hdr, c).value
                milestones.append({"col": c, "name": str(label).strip() if label else f"Milestone {c - first_ms + 1}",
                                   "weight": w})
            drawings = []
            d = wrow + 1
            while d <= ws.max_row and not _is_header(ws, d) and _fill(ws.cell(d, 1)) != TOTAL_FILL:
                tag = str(ws.cell(d, 1).value or "").strip()
                if tag:
                    drawings.append({
                        "row": d, "tag": tag,
                        "uom": str(ws.cell(d, 2).value or "").strip(),
                        "budget": _num(ws.cell(d, 3).value) or 0.0,
                        "qty": _num(ws.cell(d, 4).value),
                        "progress": {str(ms["col"]): _num(ws.cell(d, ms["col"]).value) or 0.0 for ms in milestones},
                    })
                d += 1
            lines.append({"name": name, "row": wrow, "milestones": milestones, "drawings": drawings})
            r = d
        if lines:
            disciplines.append({"sheet": ws.title, "num": m.group(1), "name": m.group(2), "lines": lines})
    if not disciplines:
        raise TrackerError("no discipline sheets found: expected sheets named like '0 - Civil' "
                           "with the progress-tracker layout")
    return {"disciplines": disciplines}


def load(path: str) -> str:
    wb = openpyxl.load_workbook(path)
    return json.dumps(_parse(wb))


def save(path: str, edits_json: str, out_path: str) -> str:
    """edits: [{sheet, row, col, value}] with value as a 0-1 fraction (progress) or hours (col 3)."""
    edits = json.loads(edits_json)
    wb = openpyxl.load_workbook(path)
    known = {d["sheet"]: {dr["row"]: {ms["col"] for ms in ln["milestones"]} | {3}
                          for ln in d["lines"] for dr in ln["drawings"]}
             for d in _parse(wb)["disciplines"]}
    written = 0
    for e in edits:
        cols = known.get(e["sheet"], {}).get(int(e["row"]))
        if cols is None or int(e["col"]) not in cols:
            raise TrackerError(f"not an input cell: {e['sheet']} row {e['row']} col {e['col']}")
        v = float(e["value"])
        if int(e["col"]) != 3:
            v = min(max(v, 0.0), 1.0)
        wb[e["sheet"]].cell(int(e["row"]), int(e["col"])).value = v
        written += 1
    # formulas carry no cached values after openpyxl saves; make Excel recalculate on open
    wb.calculation.fullCalcOnLoad = True
    buf = io.BytesIO()
    wb.save(buf)
    with open(out_path, "wb") as f:
        f.write(buf.getvalue())
    return json.dumps({"written": written})

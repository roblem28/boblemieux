"""In-browser stand-in for p6-parser's FastAPI service (service/app.py).

Runs inside Pyodide in a Web Worker. The upload page's fetch("/api/...") calls are
routed here instead of to a server, so the file never leaves the visitor's browser.
Each route mirrors the service route of the same name: same query parameters, same
JSON shapes, same workbook names, same error messages.

handle() reads the request body from IN_PATH and writes the response body to
OUT_PATH; it returns (status, content_type, download_filename or "").
"""
from __future__ import annotations

import io
import json
import re
from pathlib import Path

import analyzer
import p6_parser as p6

IN_PATH = "/tmp/req.bin"
OUT_PATH = "/tmp/resp.bin"
VERSION = "browser"
MAX_UPLOAD_BYTES = p6.MAX_UPLOAD_BYTES
XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
BUTFOR_LIMIT = 150
RECOVER_LIMIT = 150

_SAFE_STEM = re.compile(r"[^A-Za-z0-9._-]+")


class _BadRequest(Exception):
    pass


class _TooLarge(Exception):
    pass


def _name(raw: str | None, default: str) -> str:
    name = Path((raw or default).replace("\\", "/")).name
    return name[:200] or default


def _stem(filename: str) -> str:
    stem = _SAFE_STEM.sub("_", Path(filename).stem).strip("._")
    return stem[:100] or "upload"


def _fmt(parser) -> str:
    return "xml" if isinstance(parser, p6.XMLParser) else "xer"


def _parse(body: bytes, q: dict):
    name = _name(q.get("filename"), "upload.xer")
    return p6.parse_bytes(body, name, None, MAX_UPLOAD_BYTES), name


def _parse_pair(body: bytes, q: dict, required: bool):
    name = _name(q.get("filename"), "upload.xer")
    raw = q.get("split")
    if raw is None:
        if required:
            raise _BadRequest("two files are needed: add a baseline or previous update")
        return p6.parse_bytes(body, name, None, MAX_UPLOAD_BYTES), None, name, None
    if not raw.isdigit() or not 0 < int(raw) < len(body):
        raise _BadRequest("split must be the byte length of the first file")
    split = int(raw)
    name2 = _name(q.get("filename2"), "previous.xer")
    cur = p6.parse_bytes(body[:split], name, None, MAX_UPLOAD_BYTES)
    prev = p6.parse_bytes(body[split:], name2, None, MAX_UPLOAD_BYTES)
    return cur, prev, name, name2


def _jsonable(obj):
    # stand-in for fastapi.encoders.jsonable_encoder: dates, dataclasses, sets
    import dataclasses
    import datetime as dt
    if dataclasses.is_dataclass(obj) and not isinstance(obj, type):
        return _jsonable(dataclasses.asdict(obj))
    if isinstance(obj, dict):
        return {str(k): _jsonable(v) for k, v in obj.items()}
    if isinstance(obj, (list, tuple, set, frozenset)):
        return [_jsonable(v) for v in obj]
    if isinstance(obj, (dt.datetime, dt.date, dt.time)):
        return obj.isoformat()
    if isinstance(obj, float) and obj != obj:  # NaN is not valid JSON
        return None
    return obj


def _json(obj) -> tuple[int, str, str, bytes]:
    return 200, "application/json", "", json.dumps(_jsonable(obj)).encode()


def _xlsx(data: bytes, filename: str) -> tuple[int, str, str, bytes]:
    return 200, XLSX_MIME, filename, data


def _route(path: str, q: dict, body: bytes):
    if len(body) > MAX_UPLOAD_BYTES:
        raise _TooLarge
    xlsx = q.get("format") == "xlsx"

    if path == "/api/convert":
        raw = q.get("raw", "0") in ("1", "true", "yes")
        parser, name = _parse(body, q)
        buf = io.BytesIO()
        parser.to_excel(buf, not raw)
        return _xlsx(buf.getvalue(), f"{_stem(name)}_{'raw' if raw else 'typed'}.xlsx")

    if path == "/api/dq":
        parser, name = _parse(body, q)
        findings, summary = p6.run_dq(parser)
        if not summary:
            raise _BadRequest("DQ checks need an XER file with a TASK table")
        meta = {"filename": name, "bytes": len(body), "format": _fmt(parser),
                "p6_version": parser.header[0] if parser.header else None,
                "activities": len(parser.activities), "relationships": len(parser.relationships),
                "service_version": VERSION}
        return _json({"summary": summary, "findings": findings, "meta": meta})

    if path == "/api/dcma":
        parser, base, name, base_name = _parse_pair(body, q, required=False)
        sched = analyzer.build_schedule(parser)
        bsched = analyzer.build_schedule(base) if base is not None else None
        findings, summary = analyzer.run_dcma14(sched, bsched)
        meta = {"filename": name, "baseline": base_name, "bytes": len(body), "format": _fmt(parser),
                "p6_version": parser.header[0] if parser.header else None,
                "activities": len(parser.activities), "relationships": len(parser.relationships),
                "service_version": VERSION}
        return _json({"overall": analyzer.overall(summary), "warnings": sched.warnings,
                      "summary": summary, "findings": findings, "meta": meta})

    if path == "/api/score":
        parser, name = _parse(body, q)
        result = analyzer.score(analyzer.build_schedule(parser), (q.get("group_by") or "wbs")[:200])
        result["meta"] = {"filename": name, "bytes": len(body), "activities": len(parser.activities),
                          "service_version": VERSION}
        return _json(result)

    if path == "/api/settings":
        parser, name = _parse(body, q)
        rows = analyzer.settings(analyzer.build_schedule(parser))
        return _json({"settings": rows, "meta": {"filename": name, "bytes": len(body),
                                                 "service_version": VERSION}})

    if path == "/api/compare":
        cur, prev, name, name2 = _parse_pair(body, q, required=True)
        result = analyzer.compare(analyzer.build_schedule(prev), analyzer.build_schedule(cur))
        if xlsx:
            return _xlsx(analyzer.forensics.to_excel(result, io.BytesIO()).getvalue(),
                         f"{_stem(name)}_compare.xlsx")
        result["meta"] = {"current": name, "previous": name2, "bytes": len(body), "service_version": VERSION}
        return _json(result)

    if path == "/api/butfor":
        cur, prev, name, name2 = _parse_pair(body, q, required=True)
        target = (q.get("target") or "").strip()[:100] or None
        allow = q.get("allow_unmatched", "0") in ("1", "true", "yes")
        result = analyzer.butfor(analyzer.build_schedule(prev), analyzer.build_schedule(cur),
                                 limit=BUTFOR_LIMIT, target=target, allow_unmatched=allow)
        if xlsx:
            return _xlsx(analyzer.butfor_mod.to_excel(result, io.BytesIO()).getvalue(),
                         f"{_stem(name)}_butfor.xlsx")
        result["meta"] = {"current": name, "previous": name2, "bytes": len(body), "service_version": VERSION}
        return _json(result)

    if path == "/api/recover":
        parser, name = _parse(body, q)
        target = (q.get("target") or "").strip()[:100] or None
        fixed = [c.strip()[:100] for c in (q.get("fixed") or "").split(",") if c.strip()][:500]
        result = analyzer.recover(analyzer.build_schedule(parser), target=target,
                                  limit=RECOVER_LIMIT, fixed=fixed)
        if xlsx:
            return _xlsx(analyzer.recovery.to_excel(result, io.BytesIO()).getvalue(),
                         f"{_stem(name)}_recovery.xlsx")
        result["meta"] = {"filename": name, "bytes": len(body), "service_version": VERSION}
        return _json(result)

    return 404, "application/json", "", json.dumps({"error": "not found"}).encode()


def handle(path: str, query_json: str) -> str:
    """Body in IN_PATH, response body to OUT_PATH; returns JSON {status, type, filename}."""
    q = json.loads(query_json)
    body = Path(IN_PATH).read_bytes()
    try:
        status, ctype, filename, out = _route(path, q, body)
    except _TooLarge:
        status, ctype, filename = 413, "application/json", ""
        out = json.dumps({"error": f"upload exceeds {MAX_UPLOAD_BYTES // (1024 * 1024)} MiB limit"}).encode()
    except (p6.P6ParseError, analyzer.AnalyzerError, _BadRequest) as e:
        status, ctype, filename = 400, "application/json", ""
        out = json.dumps({"error": str(e)}).encode()
    except Exception as e:  # noqa: BLE001
        import traceback
        traceback.print_exc()
        status, ctype, filename = 500, "application/json", ""
        out = json.dumps({"error": f"internal error ({type(e).__name__})"}).encode()
    Path(OUT_PATH).write_bytes(out)
    return json.dumps({"status": status, "type": ctype, "filename": filename})

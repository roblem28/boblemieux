"""Builds the in-browser P6 tools into public/tools/.

    python tools-src/p6-web/build.py --src C:/Users/roble/Projects/p6-parser --ref origin/main

Takes p6-parser at a git ref (not the working tree), and writes:
  public/tools/p6-shared/  p6lib.zip (parser + analyzer + engine + webapi + openpyxl,
                           et_xmlfile, defusedxml), worker.js, shim.js, demo XERs, SOURCE.txt
  public/tools/p6-parser/index.html        typed workbook + health checks
  public/tools/schedule-quality/index.html DCMA 14, quality score, compare, but-for, recover
Both pages are p6-parser's own service page with the server calls routed to Python
running in the browser (shim.js + worker.js).
"""
from __future__ import annotations

import argparse
import io
import shutil
import subprocess
import sys
import tarfile
import tempfile
import zipfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
SITE = HERE.parent.parent
OUT = SITE / "public" / "tools"
WHEELS = ["openpyxl==3.1.5", "et_xmlfile==2.0.0", "defusedxml==0.7.1"]
LIB_PATHS = ("p6_parser.py", "analyzer/", "engine/")

COMMON_CSS = """
  #pyload { margin: -8px 0 12px; color: var(--muted); }
  #pyload.ok { color: var(--ok); } #pyload.bad { color: var(--bad); }
  p.sample { margin: 0 0 16px; color: var(--muted); }
  p.sample button { margin-right: 8px; }
  .back { display: inline-block; margin-bottom: 10px; color: var(--accent); text-decoration: none; }
"""

PAGES = {
    "p6-parser": {
        "title": "P6 Parser",
        "sub": ("Primavera P6 .xer / .xml &rarr; a typed, formatted Excel workbook (every table, plus an "
                "activity view, resources and calendars) and schedule health checks. Runs entirely in your "
                "browser: the file is never uploaded."),
        "hide": ["drop2", "dcma", "score", "compare", "comparex", "target", "butfor", "butforx",
                 "rtarget", "rfixed", "recover"],
    },
    "schedule-quality": {
        "title": "Schedule Quality",
        "sub": ("DCMA 14-point assessment, a weighted quality score by WBS or activity code, update-to-update "
                "comparison, but-for delay analysis and a recovery finder for Primavera P6 .xer files. Runs "
                "entirely in your browser: the files are never uploaded."),
        "hide": ["typed", "raw"],
    },
}


def git_tree(src: Path, ref: str, dest: Path) -> str:
    commit = subprocess.check_output(["git", "-C", str(src), "rev-parse", "--short", ref], text=True).strip()
    data = subprocess.check_output(["git", "-C", str(src), "archive", ref])
    with tarfile.open(fileobj=io.BytesIO(data)) as tar:
        tar.extractall(dest, filter="data")
    return commit


def build_zip(tree: Path, wheels_dir: Path, out: Path) -> None:
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
        for rel in LIB_PATHS:
            p = tree / rel
            files = [p] if p.is_file() else sorted(p.rglob("*.py"))
            for f in files:
                z.write(f, f.relative_to(tree).as_posix())
        z.write(HERE / "webapi.py", "webapi.py")
        for whl in sorted(wheels_dir.glob("*.whl")):
            with zipfile.ZipFile(whl) as w:
                for n in w.namelist():
                    if ".dist-info/" in n or n.endswith("/"):
                        continue
                    z.writestr(n, w.read(n))


def render_page(tree: Path, cfg: dict) -> str:
    sys.path.insert(0, str(tree))
    try:
        import p6_parser
        from service.page import render_index
        html = render_index(p6_parser.MAX_UPLOAD_BYTES)
    finally:
        sys.path.remove(str(tree))
        for m in [m for m in sys.modules if m == "p6_parser" or m.startswith("service")]:
            del sys.modules[m]
    hide = ", ".join(f"#{h}" for h in cfg["hide"])
    css = COMMON_CSS + f"  {hide} {{ display: none !important; }}\n"
    old_sub = html[html.index('<p class="sub">'):html.index("</p>", html.index('<p class="sub">')) + 4]
    replacements = [
        ("<title>p6-parser</title>", f"<title>{cfg['title']} | Bob LeMieux</title>\n"
         '<meta name="robots" content="index,follow">\n'
         f'<meta name="description" content="{cfg["sub"].replace("&rarr;", "to")}">'),
        ("</style>", css + "</style>\n<script src=\"/tools/p6-shared/shim.js\"></script>"),
        ("<h1>p6-parser</h1>", '<a class="back" href="/controls-ai/">&larr; Controls &amp; AI</a>\n'
         f"  <h1>{cfg['title']}</h1>"),
        (old_sub, f'<p class="sub">{cfg["sub"]}</p>'),
    ]
    for old, new in replacements:
        if html.count(old) != 1:
            raise SystemExit(f"page template changed: {old[:40]!r} found {html.count(old)} times")
        html = html.replace(old, new)
    return html


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--src", required=True, type=Path, help="p6-parser git checkout")
    ap.add_argument("--ref", default="origin/main")
    a = ap.parse_args()

    with tempfile.TemporaryDirectory() as tmp:
        tmp = Path(tmp)
        tree = tmp / "src"
        commit = git_tree(a.src, a.ref, tree)
        wheels = tmp / "wheels"
        subprocess.check_call([sys.executable, "-m", "pip", "download", "-q", "--no-deps", "--only-binary",
                               ":all:", "-d", str(wheels), *WHEELS])

        shared = OUT / "p6-shared"
        shutil.rmtree(shared, ignore_errors=True)
        shared.mkdir(parents=True)
        build_zip(tree, wheels, shared / "p6lib.zip")
        for f in ("worker.js", "shim.js"):
            shutil.copy(HERE / f, shared / f)
        subprocess.check_call([sys.executable, "tools/make_demo_xer.py", "--out", str(tmp / "demo")], cwd=tree,
                              stdout=subprocess.DEVNULL)
        for f in ("demo_update.xer", "demo_baseline.xer"):
            shutil.copy(tmp / "demo" / f, shared / f)
        (shared / "SOURCE.txt").write_text(
            f"p6-parser {a.ref} @ {commit}\nwheels: {', '.join(WHEELS)}\nbuilt by tools-src/p6-web/build.py\n")

        for slug, cfg in PAGES.items():
            d = OUT / slug
            d.mkdir(parents=True, exist_ok=True)
            (d / "index.html").write_text(render_page(tree, cfg), encoding="utf-8", newline="\n")
        print(f"built from p6-parser {commit}: {', '.join(PAGES)} + p6-shared "
              f"({(shared / 'p6lib.zip').stat().st_size // 1024} KiB zip)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

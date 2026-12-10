/* EVM Progress Tracker: UI, rollup math and autosave. Workbook I/O runs in worker.js.
   Rollup (same as dc-evm evm/rollup.py):
     drawing cur%  = sum over its line item's milestones of weight x progress   (0-1 each)
     drawing earned = cur% x budget hrs
     line / discipline / project % = sum earned / sum budget (0 when the budget is 0) */
(() => {
  const $ = (id) => document.getElementById(id);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  const fmtH = (v) => v.toLocaleString(undefined, { maximumFractionDigits: 1, minimumFractionDigits: v % 1 ? 1 : 0 });
  const fmtP = (f) => `${(f * 100).toFixed(1)}%`;
  const pct = (e, b) => (b ? e / b : 0);
  const keyOf = (sheet, row, col) => `${sheet}|${row}|${col}`;

  // ---------------------------------------------------------------- worker
  const worker = new Worker("worker.js");
  const pending = new Map();
  let nextId = 1;
  worker.onmessage = ({ data }) => {
    if ("ready" in data) {
      $("engine").textContent = data.ready ? "Engine ready. Your workbook stays on this computer: nothing is uploaded."
                                           : `The workbook engine failed to load: ${data.error}. Reload the page to try again.`;
      $("engine").className = data.ready ? "ok" : "bad";
      return;
    }
    const p = pending.get(data.id);
    if (!p) return;
    pending.delete(data.id);
    data.ok ? p.resolve(data) : p.reject(new Error(data.error));
  };
  const call = (op, bytes, extra) => new Promise((resolve, reject) => {
    const id = nextId++;
    pending.set(id, { resolve, reject });
    const copy = bytes.slice(0);
    worker.postMessage({ id, op, bytes: copy, ...(extra || {}) }, [copy]);
  });

  // ---------------------------------------------------------------- state
  let file = null;        // { name, bytes }
  let model = null;       // from evmweb.load
  let orig = new Map();   // key -> fraction in the file
  let cur = new Map();    // key -> fraction now
  let checkpoint = null;  // { date, project, disc: {sheet: frac}, line: {sheet|row: frac} }
  let openDiscs = new Set();
  const storeKey = () => `evm-tracker:${file.name}:${file.bytes.byteLength}`;
  const cpKey = () => `evm-tracker-checkpoint:${file.name}`;

  function showError(msg) { $("error").textContent = msg || ""; }
  function status(msg) { $("status").textContent = msg || ""; }

  async function openFile(name, bytes) {
    showError(""); status("");
    $("file-name").textContent = `Opening ${name}...`;
    try {
      const res = await call("load", bytes);
      file = { name, bytes };
      model = res.model;
    } catch (e) {
      $("file-name").textContent = "or click to choose";
      showError(`Could not open ${name}: ${e.message}`);
      return;
    }
    orig = new Map(); cur = new Map();
    for (const d of model.disciplines) for (const ln of d.lines) for (const dr of ln.drawings)
      for (const ms of ln.milestones) {
        const k = keyOf(d.sheet, dr.row, ms.col);
        const v = dr.progress[String(ms.col)] || 0;
        orig.set(k, v); cur.set(k, v);
      }
    $("file-name").textContent = `${name} (${(bytes.byteLength / 1024).toFixed(0)} KB) - click to open another`;
    restoreEdits();
    try { checkpoint = JSON.parse(localStorage.getItem(cpKey()) || "null"); } catch (_) { checkpoint = null; }
    const sel = $("disc");
    sel.textContent = "";
    for (const d of model.disciplines) sel.append(new Option(d.sheet, d.sheet));
    openDiscs = new Set();
    $("out").hidden = false;
    renderAll();
  }

  // ---------------------------------------------------------------- autosave
  function edits() {
    const out = {};
    for (const [k, v] of cur) if (Math.abs(v - orig.get(k)) > 1e-9) out[k] = v;
    return out;
  }
  let saveTimer = 0;
  function autosave() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      const e = edits();
      try {
        if (Object.keys(e).length) localStorage.setItem(storeKey(), JSON.stringify({ saved: new Date().toISOString(), edits: e }));
        else localStorage.removeItem(storeKey());
      } catch (_) { /* storage full or blocked: edits still live in the page */ }
    }, 300);
  }
  function restoreEdits() {
    const box = $("restored");
    box.hidden = true;
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(storeKey()) || "null"); } catch (_) {}
    if (!saved || !saved.edits) return;
    let n = 0;
    for (const [k, v] of Object.entries(saved.edits)) if (cur.has(k)) { cur.set(k, v); n++; }
    if (!n) return;
    box.textContent = `Restored ${n} progress ${n === 1 ? "entry" : "entries"} you made on ${new Date(saved.saved).toLocaleString()} (kept in this browser). `;
    const b = el("button", "", "Discard them");
    b.addEventListener("click", () => { revert(); box.hidden = true; });
    box.append(b);
    box.hidden = false;
  }
  function revert() {
    for (const [k, v] of orig) cur.set(k, v);
    try { localStorage.removeItem(storeKey()); } catch (_) {}
    $("restored").hidden = true;
    renderAll();
    status("Edits discarded: values are back to the file.");
  }

  // ---------------------------------------------------------------- rollup
  function drawingFrac(d, ln, dr) {
    let f = 0;
    for (const ms of ln.milestones) f += ms.weight * (cur.get(keyOf(d.sheet, dr.row, ms.col)) || 0);
    return f;
  }
  function rollup() {
    const out = { budget: 0, earned: 0, drawings: 0, done: 0, started: 0, disc: [] };
    for (const d of model.disciplines) {
      const D = { d, budget: 0, earned: 0, lines: [] };
      for (const ln of d.lines) {
        const L = { ln, budget: 0, earned: 0 };
        for (const dr of ln.drawings) {
          const f = drawingFrac(d, ln, dr);
          L.budget += dr.budget; L.earned += f * dr.budget;
          out.drawings++;
          if (f >= 0.99995) out.done++; else if (f > 0) out.started++;
        }
        D.budget += L.budget; D.earned += L.earned; D.lines.push(L);
      }
      out.budget += D.budget; out.earned += D.earned; out.disc.push(D);
    }
    return out;
  }

  // ---------------------------------------------------------------- render
  function change(now, prev) {
    if (prev === undefined || prev === null) return el("td", "n muted", "");
    const d = (now - prev) * 100;
    return el("td", "n " + (d > 0.05 ? "up" : d < -0.05 ? "down" : "muted"), `${d > 0 ? "+" : ""}${d.toFixed(1)}`);
  }
  function bar(f) { const b = el("span", "bar"); const i = el("i"); i.style.width = `${Math.min(100, f * 100)}%`; b.append(i); return b; }

  function renderSummary(R) {
    const p = pct(R.earned, R.budget);
    $("c-pct").textContent = fmtP(p);
    $("c-pct-d").textContent = checkpoint ? `${(p - checkpoint.project) * 100 >= 0 ? "+" : ""}${((p - checkpoint.project) * 100).toFixed(1)} pts since ${checkpoint.date}` : "no period checkpoint yet";
    $("c-earned").textContent = fmtH(R.earned);
    $("c-earned-d").textContent = `${fmtH(R.budget - R.earned)} hrs remaining`;
    $("c-budget").textContent = fmtH(R.budget);
    const nLines = model.disciplines.reduce((a, d) => a + d.lines.length, 0);
    $("c-count").textContent = `${model.disciplines.length} disciplines, ${nLines} line items`;
    $("c-done").textContent = `${R.done} / ${R.drawings}`;
    $("c-started").textContent = `${R.started} in progress`;
    $("prev-h").textContent = checkpoint ? `Prev % (${checkpoint.date})` : "Prev %";
    const n = Object.keys(edits()).length;
    status(n ? `${n} ${n === 1 ? "entry" : "entries"} changed since the file (saved in this browser; download the workbook to keep them)` : "");
  }

  function renderRollup(R) {
    const tb = $("rollup").tBodies[0];
    tb.textContent = "";
    for (const D of R.disc) {
      const f = pct(D.earned, D.budget), open = openDiscs.has(D.d.sheet);
      const tr = el("tr", "disc");
      tr.append(el("td", "", `${open ? "▾" : "▸"} ${D.d.sheet}`), el("td", "n", fmtH(D.budget)),
        el("td", "n muted", checkpoint && checkpoint.disc[D.d.sheet] !== undefined ? fmtP(checkpoint.disc[D.d.sheet]) : ""),
        el("td", "n", fmtP(f)), change(f, checkpoint && checkpoint.disc[D.d.sheet]), el("td", "n", fmtH(D.earned)));
      const tdb = el("td"); tdb.append(bar(f)); tr.append(tdb);
      tr.addEventListener("click", () => { open ? openDiscs.delete(D.d.sheet) : openDiscs.add(D.d.sheet); renderRollup(rollup()); });
      tb.append(tr);
      if (!open) continue;
      for (const L of D.lines) {
        const lf = pct(L.earned, L.budget), k = `${D.d.sheet}|${L.ln.row}`;
        const lr = el("tr", "line");
        lr.append(el("td", "", L.ln.name), el("td", "n", fmtH(L.budget)),
          el("td", "n muted", checkpoint && checkpoint.line[k] !== undefined ? fmtP(checkpoint.line[k]) : ""),
          el("td", "n", fmtP(lf)), change(lf, checkpoint && checkpoint.line[k]), el("td", "n", fmtH(L.earned)));
        const tdl = el("td"); tdl.append(bar(lf)); lr.append(tdl);
        tb.append(lr);
      }
    }
    const tot = el("tr", "total"), f = pct(R.earned, R.budget);
    tot.append(el("td", "", "PROJECT TOTAL"), el("td", "n", fmtH(R.budget)),
      el("td", "n muted", checkpoint ? fmtP(checkpoint.project) : ""), el("td", "n", fmtP(f)),
      change(f, checkpoint && checkpoint.project), el("td", "n", fmtH(R.earned)));
    const tdt = el("td"); tdt.append(bar(f)); tot.append(tdt);
    tb.append(tot);
  }

  function renderEntry() {
    const d = model.disciplines.find((x) => x.sheet === $("disc").value) || model.disciplines[0];
    const hideDone = $("hide-done").checked;
    const width = Math.max(...d.lines.map((ln) => ln.milestones.length));
    const tb = $("entry").tBodies[0];
    tb.textContent = "";
    for (const ln of d.lines) {
      const rows = ln.drawings.filter((dr) => !hideDone || drawingFrac(d, ln, dr) < 0.99995);
      if (!rows.length) continue;
      const h = el("tr", "lhead");
      h.append(el("td", "", ln.name), el("td", "", "UOM"), el("td", "n", "Budget hrs"));
      for (let i = 0; i < width; i++) {
        const ms = ln.milestones[i];
        h.append(el("td", "ms", ms ? `${ms.name} (${+(ms.weight * 100).toFixed(2)}%)` : ""));
      }
      h.append(el("td", "n", "Cur %"), el("td", "n", "Earned hrs"));
      tb.append(h);
      for (const dr of rows) {
        const tr = el("tr");
        tr.append(el("td", "", dr.tag), el("td", "muted", dr.uom), el("td", "n", fmtH(dr.budget)));
        const curTd = el("td", "n"), earnTd = el("td", "n");
        const refresh = () => {
          const f = drawingFrac(d, ln, dr);
          curTd.textContent = fmtP(f); earnTd.textContent = fmtH(f * dr.budget);
        };
        for (let i = 0; i < width; i++) {
          const ms = ln.milestones[i], td = el("td", "inp");
          if (ms) {
            const k = keyOf(d.sheet, dr.row, ms.col);
            const inp = el("input");
            inp.type = "text"; inp.inputMode = "decimal"; inp.dataset.k = k; inp.dataset.col = String(i);
            inp.setAttribute("aria-label", `${dr.tag} ${ms.name} percent complete`);
            const paint = () => {
              const v = cur.get(k) || 0;
              inp.classList.toggle("done", v >= 0.99995);
              inp.classList.toggle("changed", Math.abs(v - orig.get(k)) > 1e-9);
            };
            inp.value = +(cur.get(k) * 100).toFixed(2);
            paint();
            inp.addEventListener("input", () => {
              const t = inp.value.trim();
              if (t !== "" && !/^\d*\.?\d*$/.test(t)) return;
              const v = t === "" ? 0 : Math.min(100, Math.max(0, parseFloat(t) || 0));
              cur.set(k, v / 100);
              paint(); refresh(); autosave(); renderLive();
            });
            inp.addEventListener("change", () => { inp.value = +(cur.get(k) * 100).toFixed(2); });
            inp.addEventListener("keydown", (e) => {
              if (e.key !== "Enter") return;
              e.preventDefault();
              const all = [...tb.querySelectorAll(`input[data-col="${i}"]`)];
              const next = all[all.indexOf(inp) + (e.shiftKey ? -1 : 1)];
              if (next) { next.focus(); next.select(); }
            });
            inp.addEventListener("focus", () => inp.select());
            td.append(inp);
          }
          tr.append(td);
        }
        tr.append(curTd, earnTd);
        refresh();
        tb.append(tr);
      }
    }
  }

  let liveTimer = 0;
  function renderLive() {
    clearTimeout(liveTimer);
    liveTimer = setTimeout(() => { const R = rollup(); renderSummary(R); renderRollup(R); }, 60);
  }
  function renderAll() { const R = rollup(); renderSummary(R); renderRollup(R); renderEntry(); }

  // ---------------------------------------------------------------- actions
  async function saveWorkbook() {
    const list = Object.entries(edits()).map(([k, value]) => {
      const [sheet, row, col] = k.split("|");
      return { sheet, row: +row, col: +col, value };
    });
    status("Writing workbook...");
    try {
      const res = await call("save", file.bytes, { edits: list });
      const stamp = new Date().toISOString().slice(0, 10);
      const name = file.name.replace(/\.xlsx$/i, "") + `_${stamp}.xlsx`;
      const a = el("a");
      a.href = URL.createObjectURL(new Blob([res.bytes], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
      a.download = name; document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 30000);
      status(`Downloaded ${name} (${list.length} cells updated). Excel recalculates the totals when you open it.`);
    } catch (e) { showError(`Could not write the workbook: ${e.message}`); status(""); }
  }

  function saveCsv() {
    const R = rollup();
    const q = (s) => `"${String(s).replace(/"/g, '""')}"`;
    const lines = [["Discipline", "Line item", "Budget hrs", "Prev %", "Cur %", "Earned hrs"].join(",")];
    for (const D of R.disc) {
      lines.push([q(D.d.sheet), "", D.budget, checkpoint && checkpoint.disc[D.d.sheet] !== undefined ? (checkpoint.disc[D.d.sheet] * 100).toFixed(2) : "",
        (pct(D.earned, D.budget) * 100).toFixed(2), D.earned.toFixed(2)].join(","));
      for (const L of D.lines) {
        const k = `${D.d.sheet}|${L.ln.row}`;
        lines.push([q(D.d.sheet), q(L.ln.name), L.budget, checkpoint && checkpoint.line[k] !== undefined ? (checkpoint.line[k] * 100).toFixed(2) : "",
          (pct(L.earned, L.budget) * 100).toFixed(2), L.earned.toFixed(2)].join(","));
      }
    }
    lines.push([q("PROJECT TOTAL"), "", R.budget, checkpoint ? (checkpoint.project * 100).toFixed(2) : "",
      (pct(R.earned, R.budget) * 100).toFixed(2), R.earned.toFixed(2)].join(","));
    const a = el("a");
    a.href = URL.createObjectURL(new Blob([lines.join("\r\n")], { type: "text/csv" }));
    a.download = file.name.replace(/\.xlsx$/i, "") + "_summary.csv";
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  }

  function saveCheckpoint() {
    const R = rollup();
    const cp = { date: new Date().toISOString().slice(0, 10), project: pct(R.earned, R.budget), disc: {}, line: {} };
    for (const D of R.disc) {
      cp.disc[D.d.sheet] = pct(D.earned, D.budget);
      for (const L of D.lines) cp.line[`${D.d.sheet}|${L.ln.row}`] = pct(L.earned, L.budget);
    }
    checkpoint = cp;
    try { localStorage.setItem(cpKey(), JSON.stringify(cp)); } catch (_) {}
    renderAll();
    status(`Period checkpoint saved for ${cp.date}: Prev % and Change now measure from today.`);
  }

  // ---------------------------------------------------------------- wiring
  const drop = $("drop"), input = $("file");
  const take = async (f) => { if (f) openFile(f.name, await f.arrayBuffer()); };
  drop.addEventListener("click", () => input.click());
  drop.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); input.click(); } });
  input.addEventListener("change", () => take(input.files[0]));
  drop.addEventListener("dragover", (e) => { e.preventDefault(); drop.classList.add("over"); });
  drop.addEventListener("dragleave", () => drop.classList.remove("over"));
  drop.addEventListener("drop", (e) => { e.preventDefault(); drop.classList.remove("over"); take(e.dataTransfer.files[0]); });
  $("sample").addEventListener("click", async () => {
    const r = await fetch("sample_progress_tracker.xlsx");
    openFile("sample_progress_tracker.xlsx", await r.arrayBuffer());
  });
  $("disc").addEventListener("change", renderEntry);
  $("hide-done").addEventListener("change", renderEntry);
  $("save").addEventListener("click", saveWorkbook);
  $("csv").addEventListener("click", saveCsv);
  $("checkpoint").addEventListener("click", saveCheckpoint);
  $("revert").addEventListener("click", revert);
})();

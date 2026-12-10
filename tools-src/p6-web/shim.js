/* Routes the page's fetch("/api/...") calls to the Python worker instead of a server,
   shows the one-time Python download, and adds the "Try the sample files" button.
   Loaded before the page's own script, which is p6-parser's service page unchanged. */
(() => {
  const worker = new Worker("/tools/p6-shared/worker.js");
  const pending = new Map();
  let nextId = 1;
  let readyState = "loading";

  const note = document.createElement("div");
  note.id = "pyload";
  note.setAttribute("aria-live", "polite");
  note.textContent = "Loading the analysis engine (Python in your browser, about 10 MB, first visit only)...";

  worker.onmessage = (e) => {
    const m = e.data;
    if ("ready" in m) {
      readyState = m.ready ? "ready" : "failed";
      note.textContent = m.ready ? "Engine ready. Your files stay on this computer: nothing is uploaded."
                                 : `The analysis engine failed to load: ${m.error}. Reload the page to try again.`;
      note.className = m.ready ? "ok" : "bad";
      return;
    }
    const p = pending.get(m.id);
    if (!p) return;
    pending.delete(m.id);
    const headers = { "Content-Type": m.type };
    if (m.filename) headers["Content-Disposition"] = `attachment; filename="${m.filename}"`;
    p.resolve(new Response(m.body, { status: m.status, headers }));
  };

  const realFetch = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    const url = new URL(typeof input === "string" ? input : input.url, location.href);
    if (!url.pathname.startsWith("/api/") || url.origin !== location.origin) return realFetch(input, init);
    const body = init && init.body ? await new Response(init.body).arrayBuffer() : new ArrayBuffer(0);
    const query = Object.fromEntries(url.searchParams.entries());
    return new Promise((resolve) => {
      const id = nextId++;
      pending.set(id, { resolve });
      worker.postMessage({ id, path: url.pathname, query, body }, [body]);
    });
  };

  // Put a file into a file input the way a user would, so the page's own handlers run.
  async function loadSample(inputId, url, name) {
    const blob = await realFetch(url).then((r) => r.blob());
    const dt = new DataTransfer();
    dt.items.add(new File([blob], name, { type: "application/octet-stream" }));
    const input = document.getElementById(inputId);
    input.files = dt.files;
    input.dispatchEvent(new Event("change", { bubbles: true }));
  }

  document.addEventListener("DOMContentLoaded", () => {
    const sub = document.querySelector("p.sub");
    sub.after(note);
    const bar = document.createElement("p");
    bar.className = "sample";
    const btn = document.createElement("button");
    btn.type = "button";
    btn.textContent = "Try the sample files";
    btn.title = "A made-up data-center schedule: an update and its baseline";
    btn.addEventListener("click", async () => {
      await loadSample("file", "/tools/p6-shared/demo_update.xer", "demo_update.xer");
      await loadSample("file2", "/tools/p6-shared/demo_baseline.xer", "demo_baseline.xer");
    });
    bar.append(btn, " A made-up data-center schedule (update + baseline), so you can see every report without your own files.");
    note.after(bar);
  });
})();

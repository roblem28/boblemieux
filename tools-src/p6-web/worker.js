/* Runs p6-parser (Python) in the browser with Pyodide.
   The page posts {id, path, query, body}; the worker answers {id, status, type, filename, body}.
   Nothing is sent to a server: Pyodide, the parser code and its libraries are downloaded once
   and cached by the browser; the schedule files only ever exist in this worker's memory. */
const PYODIDE = "https://cdn.jsdelivr.net/pyodide/v0.29.5/full/";
importScripts(PYODIDE + "pyodide.js");

const ready = (async () => {
  const py = await loadPyodide({ indexURL: PYODIDE });
  const zip = await fetch(new URL("p6lib.zip", self.location)).then((r) => {
    if (!r.ok) throw new Error(`could not load the parser (HTTP ${r.status})`);
    return r.arrayBuffer();
  });
  py.unpackArchive(zip, "zip", { extractDir: "/p6lib" });
  py.runPython("import sys; sys.path.insert(0, '/p6lib'); import webapi");
  return { py, handle: py.pyimport("webapi").handle };
})();

ready.then(() => postMessage({ ready: true }), (e) => postMessage({ ready: false, error: String(e && e.message || e) }));

self.onmessage = async (event) => {
  const { id, path, query, body } = event.data;
  try {
    const { py, handle } = await ready;
    py.FS.writeFile("/tmp/req.bin", new Uint8Array(body));
    const meta = JSON.parse(handle(path, JSON.stringify(query)));
    const out = py.FS.readFile("/tmp/resp.bin");
    py.FS.unlink("/tmp/req.bin");
    py.FS.unlink("/tmp/resp.bin");
    postMessage({ id, ...meta, body: out.buffer }, [out.buffer]);
  } catch (e) {
    const msg = new TextEncoder().encode(JSON.stringify({ error: String(e && e.message || e) }));
    postMessage({ id, status: 500, type: "application/json", filename: "", body: msg.buffer }, [msg.buffer]);
  }
};

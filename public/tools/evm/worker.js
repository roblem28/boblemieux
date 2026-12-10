/* EVM tracker engine: openpyxl in Pyodide reads and writes the progress-tracker workbook.
   {id, op: "load", bytes} -> {id, ok, model}; {id, op: "save", bytes, edits} -> {id, ok, bytes}.
   The workbook only ever exists in this worker's memory. */
const PYODIDE = "https://cdn.jsdelivr.net/pyodide/v0.29.5/full/";
importScripts(PYODIDE + "pyodide.js");

const ready = (async () => {
  const py = await loadPyodide({ indexURL: PYODIDE });
  const get = async (url) => {
    const r = await fetch(url);
    if (!r.ok) throw new Error(`could not load ${url} (HTTP ${r.status})`);
    return r;
  };
  // p6lib.zip carries openpyxl and et_xmlfile (shared with the P6 tools, cached once)
  py.unpackArchive(await (await get("/tools/p6-shared/p6lib.zip")).arrayBuffer(), "zip", { extractDir: "/lib" });
  py.FS.writeFile("/lib/evmweb.py", await (await get("/tools/evm/evmweb.py")).text());
  py.runPython("import sys; sys.path.insert(0, '/lib'); import evmweb");
  return { py, mod: py.pyimport("evmweb") };
})();

ready.then(() => postMessage({ ready: true }), (e) => postMessage({ ready: false, error: String(e && e.message || e) }));

self.onmessage = async ({ data }) => {
  const { id, op } = data;
  try {
    const { py, mod } = await ready;
    py.FS.writeFile("/tmp/in.xlsx", new Uint8Array(data.bytes));
    if (op === "load") {
      postMessage({ id, ok: true, model: JSON.parse(mod.load("/tmp/in.xlsx")) });
    } else if (op === "save") {
      mod.save("/tmp/in.xlsx", JSON.stringify(data.edits), "/tmp/out.xlsx");
      const out = py.FS.readFile("/tmp/out.xlsx");
      py.FS.unlink("/tmp/out.xlsx");
      postMessage({ id, ok: true, bytes: out.buffer }, [out.buffer]);
    }
    py.FS.unlink("/tmp/in.xlsx");
  } catch (e) {
    const msg = String(e && e.message || e);
    postMessage({ id, ok: false, error: msg.includes("TrackerError") ? msg.split("TrackerError: ").pop().trim() : msg });
  }
};

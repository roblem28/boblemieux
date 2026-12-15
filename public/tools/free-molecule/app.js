// Bob's Free Molecule. three.js view + auto skill levels + coach.
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { NUCLEUS, NUCLEUS_BONDS, GROUPS, ATOMS, BONDS, MISSIONS, DEMO_SKILLS } from "./data.js";
import { planLocal, FIRST_STEP, DREAMS, pickDreams, splitIdeas, overlap, ACCOUNT, INSTALL } from "./plan.js";

// Free Hive runs on the user's own computer: 127.0.0.1:8765, or the next free port up to 8775.
const HIVE_PORTS = Array.from({ length: 11 }, (_, i) => 8765 + i);
const GOLD = "#ffd866";
let HIVE = null; // found by fetchHive()
const STUCK_DAYS = 3;
const POLL_MS = 20000;
const HIVE_PAGE = null; // set to the Free Hive starter kit download page once it is published
const LEVEL = [
  { name: "New to you", color: "#f85149" },
  { name: "Learning",   color: "#e3b341" },
  { name: "You know it", color: "#3fb950" },
];
const ROAD = "#d2a8ff", ACC = "#39c5cf";
const params = new URLSearchParams(location.search);

// ---------- graph ----------
const byId = Object.fromEntries(ATOMS.map(a => [a.id, a]));
const nbrs = Object.fromEntries(ATOMS.map(a => [a.id, []]));
const bondText = {};
for (const [a, b, t] of BONDS) {
  if (!byId[a] || !byId[b]) { console.warn("bad bond", a, b); continue; }
  nbrs[a].push(b); nbrs[b].push(a);
  bondText[a + "|" + b] = bondText[b + "|" + a] = t;
}
const bt = (a, b) => bondText[a + "|" + b] || "";

// ---------- layout: groups on a big sphere, tools around them, then relax ----------
function fib(n, r, i) {
  const y = 1 - (2 * (i + 0.5)) / n, rad = Math.sqrt(1 - y * y), th = Math.PI * (3 - Math.sqrt(5)) * i;
  return new THREE.Vector3(Math.cos(th) * rad * r, y * r, Math.sin(th) * rad * r);
}
const gIds = Object.keys(GROUPS);
const gCenter = Object.fromEntries(gIds.map((g, i) => [g, fib(gIds.length, 30, i)]));
const pos = {};
for (const g of gIds) {
  const members = ATOMS.filter(a => a.g === g);
  members.forEach((a, i) => { pos[a.id] = gCenter[g].clone().add(fib(members.length, 2.4 + members.length * 0.2, i)); });
}
(function relax() {
  const ids = ATOMS.map(a => a.id), d = new THREE.Vector3();
  for (let it = 0; it < 260; it++) {
    const f = Object.fromEntries(ids.map(id => [id, new THREE.Vector3()]));
    for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
      d.subVectors(pos[ids[i]], pos[ids[j]]); const L = Math.max(d.length(), 0.1);
      if (L > 8) continue;
      const rep = (byId[ids[i]].g === byId[ids[j]].g ? 1.4 : 3.0) / (L * L);
      f[ids[i]].addScaledVector(d, rep / L); f[ids[j]].addScaledVector(d, -rep / L);
    }
    for (const [a, b] of BONDS) {
      if (byId[a].g !== byId[b].g) continue; // only same-cluster bonds pull; clusters keep their own shape
      d.subVectors(pos[b], pos[a]); const L = d.length();
      const k = 0.02 * (L - 2.4);
      f[a].addScaledVector(d, k / L); f[b].addScaledVector(d, -k / L);
    }
    for (const id of ids) {
      d.subVectors(gCenter[byId[id].g], pos[id]); f[id].addScaledVector(d, 0.06);
      const r = pos[id].length(); if (r < 10) f[id].addScaledVector(pos[id], (10 - r) / Math.max(r, 0.1) * 0.2); // keep the nucleus clear
      pos[id].addScaledVector(f[id].clampLength(0, 0.4), 1);
    }
  }
})();

// ---------- three ----------
const canvas = document.getElementById("c3d"), stage = document.getElementById("stage");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
const scene = new THREE.Scene(); scene.background = new THREE.Color("#0d1117");
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 500); camera.position.set(0, 12, 92);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true; controls.autoRotate = !params.has("still"); controls.autoRotateSpeed = 0.5;
controls.minDistance = 6; controls.maxDistance = 170;
scene.add(new THREE.AmbientLight(0xffffff, 0.55));
const sun = new THREE.DirectionalLight(0xffffff, 1.4); sun.position.set(10, 20, 15); scene.add(sun);
const rim = new THREE.DirectionalLight(0x39c5cf, 0.5); rim.position.set(-15, -5, -10); scene.add(rim);

const sphereGeo = new THREE.SphereGeometry(0.62, 32, 20), haloGeo = new THREE.SphereGeometry(0.85, 24, 16);
const cylGeo = new THREE.CylinderGeometry(1, 1, 1, 10, 1, true);
const mesh = {}, halo = {}, labelEl = {};
const labels = document.getElementById("labels");
for (const a of ATOMS) {
  const m = new THREE.Mesh(sphereGeo, new THREE.MeshStandardMaterial({ roughness: 0.35, metalness: 0.1 }));
  m.position.copy(pos[a.id]); m.userData.id = a.id; scene.add(m); mesh[a.id] = m;
  const h = new THREE.Mesh(haloGeo, new THREE.MeshBasicMaterial({ color: GROUPS[a.g].color, transparent: true, opacity: 0.22, side: THREE.BackSide, depthWrite: false }));
  h.position.copy(pos[a.id]); scene.add(h); halo[a.id] = h;
  const el = document.createElement("div"); el.className = "lab"; el.textContent = a.name;
  el.onclick = () => select(a.id, true); labels.appendChild(el); labelEl[a.id] = el;
}
function stick(a, b, r, mat) {
  const p = pos[a], q = pos[b], m = new THREE.Mesh(cylGeo, mat);
  m.position.addVectors(p, q).multiplyScalar(0.5);
  m.scale.set(r, p.distanceTo(q), r);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3().subVectors(q, p).normalize());
  return m;
}
const bondMat = new THREE.MeshStandardMaterial({ color: "#3a4a60", roughness: 0.6, transparent: true, opacity: 0.85 });
const bondMesh = BONDS.map(([a, b]) => { const m = stick(a, b, 0.06, bondMat.clone()); m.userData.ab = [a, b]; scene.add(m); return m; });
const lit = new THREE.Group(); scene.add(lit);

// nucleus: Free Hive at the center, spokes to every cluster, bonds to the tools it runs on
const nucleus = new THREE.Mesh(new THREE.SphereGeometry(1.5, 48, 32),
  new THREE.MeshStandardMaterial({ color: "#ffffff", emissive: "#39c5cf", emissiveIntensity: 0.55, roughness: 0.2 }));
nucleus.userData.id = NUCLEUS.id; scene.add(nucleus); mesh[NUCLEUS.id] = nucleus; pos[NUCLEUS.id] = new THREE.Vector3();
const nGlow = new THREE.Mesh(new THREE.SphereGeometry(2.3, 32, 20), new THREE.MeshBasicMaterial({ color: "#39c5cf", transparent: true, opacity: 0.12, side: THREE.BackSide, depthWrite: false }));
scene.add(nGlow);
{ const el = document.createElement("div"); el.className = "lab nuc"; el.textContent = "FREE HIVE";
  el.onclick = () => select(NUCLEUS.id, true); labels.appendChild(el); labelEl[NUCLEUS.id] = el; }
const spokeMat = new THREE.MeshBasicMaterial({ color: "#39c5cf", transparent: true, opacity: 0.10 });
const spoke = {};
for (const g of gIds) { pos["g:" + g] = gCenter[g]; spoke[g] = stick(NUCLEUS.id, "g:" + g, 0.05, spokeMat); scene.add(spoke[g]); }
const nBondMat = new THREE.MeshBasicMaterial({ color: "#39c5cf", transparent: true, opacity: 0.45 });
const nBond = {};
for (const [id] of NUCLEUS_BONDS) { nBond[id] = stick(NUCLEUS.id, id, 0.05, nBondMat); scene.add(nBond[id]); }
const clabEl = {};
for (const g of gIds) {
  const el = document.createElement("div"); el.className = "clab"; el.textContent = GROUPS[g].name;
  el.style.color = GROUPS[g].color; labels.appendChild(el); clabEl[g] = el;
}
const nucBondText = Object.fromEntries(NUCLEUS_BONDS);
const clusterLabelPos = {};
for (const g of gIds) {
  const ms = ATOMS.filter(a => a.g === g), c = new THREE.Vector3();
  ms.forEach(a => c.add(pos[a.id])); c.divideScalar(ms.length);
  const far = Math.max(...ms.map(a => pos[a.id].distanceTo(c)));
  clusterLabelPos[g] = c.clone().add(c.clone().normalize().multiplyScalar(far + 1.5));
}

function resize() {
  const w = stage.clientWidth, h = stage.clientHeight;
  renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
}
addEventListener("resize", resize); resize();
if (camera.aspect < 1) camera.position.setLength(92 / Math.max(camera.aspect, 0.45) * 0.8); // portrait phones: back up so the whole molecule fits

// ---------- skills -> levels ----------
let skills = null, levels = {}, source = "demo", prevLevels = null;
function computeLevels(s) {
  const t = structuredClone(s.tools || {});
  for (const mid of s.missions_done || []) {
    const m = MISSIONS.find(x => x.id === mid); if (!m) continue;
    for (const id of m.atoms) { t[id] = t[id] || {}; t[id].projects = (t[id].projects || 0) + 1; }
  }
  const L = {};
  for (const a of ATOMS) {
    const x = t[a.id];
    if (!x) L[a.id] = 0;
    else if ((x.projects || 0) >= 1 || (x.quiz ?? 0) >= 0.8 || (x.uses || 0) >= 10) L[a.id] = 2;
    else if (x.installed || x.connected || (x.uses || 0) > 0 || (x.quiz || 0) > 0) L[a.id] = 1;
    else L[a.id] = 0;
  }
  return L;
}

async function getSkills(base, ms) {
  try {
    const ctl = new AbortController(); setTimeout(() => ctl.abort(), ms);
    const r = await fetch(`${base}/api/skills`, { signal: ctl.signal, cache: "no-store" });
    if (!r.ok) return null;
    const j = await r.json(); return j && j.v === 1 && j.tools ? j : null;
  } catch { return null; }
}
async function fetchHive() {
  if (params.has("demo")) return null;
  if (HIVE) { const j = await getSkills(HIVE, 1500); if (j) return j; HIVE = null; }
  // probe all ports at once; the lowest one that answers like Free Hive wins
  const found = await Promise.all(HIVE_PORTS.map(p => getSkills(`http://127.0.0.1:${p}`, 1500)));
  const i = found.findIndex(Boolean);
  if (i < 0) return null;
  HIVE = `http://127.0.0.1:${HIVE_PORTS[i]}`;
  return found[i];
}

function apply(s, src, quiet) {
  skills = s; source = src;
  const L = computeLevels(s);
  const changes = prevLevels ? ATOMS.filter(a => L[a.id] > (prevLevels[a.id] ?? 0)).map(a => a.id) : [];
  prevLevels = levels = L;
  try { localStorage.setItem("freeMolecule.levels", JSON.stringify(L)); } catch {}
  coach(changes);
  computeFocus();
  paint();
  if (changes.length && !quiet) {
    const greens = changes.filter(id => L[id] === 2);
    toast(greens.length ? `Nice work! ${greens.map(id => byId[id].name).join(", ")} ${greens.length > 1 ? "are" : "is"} green now.`
      : changes.map(id => `${byId[id].name} turned yellow`).join(" · "));
    greens.forEach(celebrate);
  }
  const pill = document.getElementById("source");
  const nConn = Object.values(s.tools || {}).filter(x => x.connected).length;
  pill.innerHTML = src === "live" ? `● live from your free hive${nConn ? ` · ${nConn} connected · <button class="link hive-act" data-act="disconnect_all" data-id="">Disconnect everything</button>` : ""}` : "demo profile (free hive not running)";
  pill.className = "pill" + (src === "live" ? " live" : "");
}

// ---------- coach ----------
const knownNbrs = id => nbrs[id].filter(n => levels[n] >= 1).length;
function recentAtom() {
  const t = skills.tools || {};
  let best = null, bt0 = "";
  for (const a of ATOMS) {
    const lu = t[a.id]?.last_used || "";
    if (levels[a.id] >= 1 && lu > bt0) { bt0 = lu; best = a.id; }
  }
  if (best) return best;
  return ATOMS.filter(a => levels[a.id] >= 1).sort((x, y) => levels[y.id] - levels[x.id] || knownNbrs(y.id) - knownNbrs(x.id))[0]?.id;
}
function bfsPath(from, to) {
  const prev = { [from]: null }, q = [from];
  while (q.length) { const c = q.shift(); if (c === to) break; for (const n of nbrs[c]) if (!(n in prev)) { prev[n] = c; q.push(n); } }
  if (!(to in prev)) return null;
  const p = []; for (let c = to; c; c = prev[c]) p.unshift(c); return p;
}
function pickUsual(r) {
  const cand = (r ? nbrs[r] : ATOMS.map(a => a.id)).filter(n => levels[n] < 2);
  const pool = cand.length ? cand : ATOMS.map(a => a.id).filter(n => levels[n] < 2);
  let best = null, bs = -1;
  for (const c of pool) {
    const s = (r && byId[c].g === byId[r].g ? 2 : 0) + (levels[c] === 1 ? 1.5 : 0) + knownNbrs(c) * 0.7
      + (MISSIONS.some(m => r && m.atoms.includes(r) && m.atoms.includes(c)) ? 1.2 : 0);
    if (s > bs) { bs = s; best = c; }
  }
  return best;
}
function pickRoad(r, usual) {
  if (!r) return null;
  const known = g => ATOMS.filter(a => a.g === g && levels[a.id] >= 1).length;
  let best = null, bs = -1;
  for (const a of ATOMS) {
    if (goal?.atoms?.includes(a.id)) continue;
    if (levels[a.id] !== 0 || a.g === byId[r].g || (usual && a.g === byId[usual].g)) continue;
    const p = bfsPath(r, a.id); if (!p || p.length > 3) continue;
    const s = (p.length === 2 ? 2 : 1) + (known(a.g) === 0 ? 2 : 0) + (a.g !== byId[p[1]].g ? 0.5 : 0);
    if (s > bs) { bs = s; best = p; }
  }
  return best;
}
let coachPaths = { usual: null, road: null }, goal = null, goalPath = null, current = null;
try { goal = JSON.parse(localStorage.getItem("freeMolecule.goal") || "null"); } catch {}
const esc = t => String(t).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
function saveGoal() { try { localStorage.setItem("freeMolecule.goal", JSON.stringify(goal)); } catch {} }

async function makePlan(text) {
  let plan = null;
  if (source === "live") {
    try {
      const ctl = new AbortController(); setTimeout(() => ctl.abort(), 20000);
      const r = await fetch(`${HIVE}/api/plan`, { method: "POST", signal: ctl.signal, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text }) });
      const j = r.ok ? await r.json() : null;
      const atoms = (j?.atoms || []).filter(id => byId[id]);
      if (atoms.length) plan = { atoms, steps: j.steps || {}, source: "free hive" };
    } catch {}
  }
  if (!plan) plan = { ...planLocal(text), steps: {} };
  goal = { text, atoms: plan.atoms, steps: plan.steps, source: plan.source, set: Date.now(), stepSince: {} };
  saveGoal(); coach([]); computeFocus(); paint();
  if (current) { flyTo = pos[current].clone(); controls.autoRotate = false; }
}

// challenge: how far a path stretches past what they already know
function stretch(newN) {
  const greens = ATOMS.filter(a => levels[a.id] === 2).length;
  const r = newN / Math.max(2, greens / 3);
  return r <= 1 ? "Good first stretch" : r <= 2 ? "Real stretch" : "Big stretch";
}
function weekGreens() {
  const t = skills.tools || {}, times = Object.values(t).map(x => Date.parse(x.last_used || "") || 0);
  const newest = Math.max(0, ...times); if (!newest) return 0;
  return ATOMS.filter(a => levels[a.id] === 2 && t[a.id]?.last_used && newest - Date.parse(t[a.id].last_used) < 7 * 864e5).length;
}
let showDreams = [], previewPath = null, previewI = 0, previewTimer = null, previewHeld = false;
function chain(atoms) {
  const out = [];
  for (let i = 0; i < atoms.length; i++) {
    const seg = i ? (bfsPath(atoms[i - 1], atoms[i]) || [atoms[i - 1], atoms[i]]) : [atoms[0]];
    out.push(...(i ? seg.slice(1) : seg));
  }
  return out;
}
function previewDream(i, hold) {
  if (!showDreams.length) return;
  previewI = i % showDreams.length; previewHeld = previewHeld || hold;
  previewPath = chain(showDreams[previewI].atoms);
  document.querySelectorAll(".dream").forEach(n => n.classList.toggle("on", +n.dataset.i === previewI));
  computeFocus(); paint(); drawPaths();
  if (!previewTimer) previewTimer = setInterval(() => { if (!previewHeld) previewDream(previewI + 1, false); }, 4500);
}
function stopPreview() { clearInterval(previewTimer); previewTimer = null; previewPath = null; previewHeld = false; showDreams = []; }
function startDream(d) {
  stopPreview();
  goal = { text: d.title, atoms: d.atoms.slice(), steps: {}, source: "path", wild: !!d.wild, set: Date.now(), stepSince: {} };
  saveGoal(); coach([]); computeFocus(); paint();
  if (current) { flyTo = pos[current].clone(); controls.autoRotate = false; }
}

// Assisted sign-up: get the tool for us with as little fuss as possible, never touching their passwords.
function setupBlock(a) {
  const t = skills.tools?.[a.id] || {}, live = source === "live";
  const needParent = a.age && /13|18/.test(a.age);
  const parent = needParent ? `<div class="parent">Grown-up step: ${esc(a.age)}. Ask a parent to do this part with you.</div>` : "";
  const parts = [];
  if (INSTALL.has(a.id) && !t.installed) parts.push(live
    ? `<button class="primary hive-act" data-act="install" data-id="${a.id}">Install ${esc(a.name)} for us</button>`
    : `<a class="go" href="${a.url}" target="_blank" rel="noopener">Download ${esc(a.name)} ↗</a>`);
  if (ACCOUNT.has(a.id) && !t.connected) {
    parts.push(`<a class="go" href="${a.url}" target="_blank" rel="noopener">${INSTALL.has(a.id) ? "Make your free account" : `Sign up for ${esc(a.name)}`} ↗</a>`);
    if (live) parts.push(`<button class="hive-act" data-act="connect" data-id="${a.id}">I already have one: connect it</button>`);
  }
  if (!parts.length) parts.push(`<a class="go" href="${a.url}" target="_blank" rel="noopener">Open ${esc(a.name)} ↗</a>`);
  const note = ACCOUNT.has(a.id) && !t.connected
    ? `<div class="why">${live ? "When it's connected I'll see it here and we move on." : "Come back when you're signed up. With Free Hive running I'll notice by myself."}</div>` : "";
  return `${parent}<div class="setup">${parts.join(" ")}</div>${note}`;
}
async function hiveAct(act, id) {
  try {
    if (!HIVE) return toast("Free Hive isn't running.");
    const r = await fetch(`${HIVE}/api/${act}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ atom: id }) });
    const j = r.ok ? await r.json().catch(() => ({})) : null;
    if (!j) return toast("Free Hive said no. Check its window.");
    if (act === "disconnect_all") {
      const manual = (j.done || []).filter(l => /^MANUAL:/.test(l));
      return toast(manual.length ? `Wiped. ${manual.length} thing(s) to finish by hand: ${manual.map(l => l.replace(/^MANUAL:\s*/, "")).join(" · ")}` : "Everything disconnected and wiped.");
    }
    toast("Approve it in the Free Hive window. Only you can say yes.");
  } catch { toast("Free Hive isn't running."); }
}
document.addEventListener("click", e => { const b = e.target.closest(".hive-act"); if (b) { e.stopPropagation(); hiveAct(b.dataset.act, b.dataset.id); } });

// Everyone is different: read the person and set the coach's pace and voice.
// Free Hive can send skills.style ("gentle" | "steady" | "bold") to override.
function readPerson() {
  if (["gentle", "steady", "bold"].includes(skills.style)) return skills.style;
  const t = skills.tools || {}, greens = ATOMS.filter(a => levels[a.id] === 2).length;
  const times = Object.values(t).map(x => Date.parse(x.last_used || "")).filter(Boolean).sort((a, b) => b - a);
  const recentWins = times.filter(x => times[0] - x < 7 * 864e5).length;
  const stuck = goal && current && goal.stepSince?.[current] && Date.now() - goal.stepSince[current] > STUCK_DAYS * 864e5;
  if (stuck || greens < 5) return "gentle";
  if (greens >= 14 || recentWins >= 3 || goal?.wild) return "bold";
  return "steady";
}
const VOICE = {
  gentle: { open: "No rush. Where would you like to go today?", sub: "Here are a couple of places we could start, nice and easy:", n: 3,
            next: "When you're ready, here's a small first step:", tag: "Our next small step" },
  steady: { open: "Where would you like to go today?", sub: "Here's what <b>we</b> can do from where you are now:", n: 4,
            next: "Here's what we do next.", tag: "Our next step" },
  bold:   { open: "You've got momentum. Where are we going next?", sub: "You're ready for bigger ones. Here's what <b>we</b> could pull off:", n: 4,
            next: "Let's push it:", tag: "Let's do this now" },
};

// The coach leads: one goal in their words, then it says exactly what to do next and keeps the plan current.
function coach(changes) {
  const el = document.getElementById("coachBody");
  const counts = [0, 0, 0]; ATOMS.forEach(a => counts[levels[a.id]]++);
  const bar = `<div class="prog">${[2, 1, 0].map(l => `<span style="width:${100 * counts[l] / ATOMS.length}%;background:${LEVEL[l].color}"></span>`).join("")}</div>
    <div class="sub">${counts[2]} green · ${counts[1]} yellow · ${counts[0]} red, out of ${ATOMS.length} free things. Nobody knows all of them.</div>
    ${weekGreens() ? `<div class="recap">This week we turned <b>${weekGreens()}</b> ${weekGreens() === 1 ? "atom" : "atoms"} green.</div>` : ""}`;
  const r = recentAtom();
  const ev = r ? (skills.tools?.[r]?.last_event || (levels[r] === 2 ? `got good at ${byId[r].name}` : `started ${byId[r].name}`)) : null;
  const win = r && changes && changes.includes(r);
  const ask = (q, ph) => `<form id="goalForm" class="ask"><label for="goal">${q}</label>
      <div class="row"><input id="goal" maxlength="200" placeholder="${ph}" autocomplete="off"><button class="primary">Go</button></div></form>`;

  // no goal yet: show what we can do together
  if (!goal || !goal.atoms) {
    coachPaths = { usual: null, road: null }; goalPath = null; current = null;
    const V = VOICE[readPerson()];
    let seen = false; try { seen = !!localStorage.getItem("freeMolecule.met"); localStorage.setItem("freeMolecule.met", "1"); } catch {}
    const hello = seen ? "Welcome back." : "Hi, I'm Bob.";
    const dreams = pickDreams(levels, V.n);
    showDreams = dreams;
    el.innerHTML = `<h3 class="hero">${hello} ${V.open}</h3>
      <p class="sub">${ev ? `You ${esc(ev)}. ` : ""}${V.sub}</p>
      <div class="dreams">${dreams.map((d, i) => {
        const have = d.atoms.filter(id => levels[id] === 2), newN = d.atoms.filter(id => levels[id] < 2).length;
        return `<div class="dream${d.wild ? " wild" : ""}" data-i="${i}">
          <div class="t">${d.wild ? "Wild card · " : ""}${stretch(newN)}</div><b>${esc(d.title)}</b>
          <div class="why">${esc(d.pitch)}</div>
          <div class="meta">${have.length ? `You already have ${have.map(id => esc(byId[id].name)).join(", ")}.` : "A fresh start."} ${newN} new ${newN === 1 ? "thing" : "things"} to learn.</div>
          <button class="primary go-dream" data-i="${i}">Let's go</button></div>`; }).join("")}</div>
      ${ask("Or tell me where you want to go", "Say it your way: a game about my dog")}${bar}`;
    el.querySelectorAll(".dream").forEach(n => {
      n.onmouseenter = () => previewDream(+n.dataset.i, true);
      n.onclick = e => { if (!e.target.classList.contains("go-dream")) { previewDream(+n.dataset.i, true); } };
    });
    el.querySelectorAll(".go-dream").forEach(btn => btn.onclick = () => startDream(dreams[+btn.dataset.i]));
    wireAsk(); previewDream(0, false); return;
  }
  stopPreview();

  const plan = goal.atoms;
  if (!plan.length) {
    goalPath = null; current = null; drawPaths();
    el.innerHTML = `<p>I love it. Tell me a bit more about <b>"${esc(goal.text)}"</b>: what would it do, or what would people see? Then I'll map our route.</p>
      ${ask("What would you like to do?", goal.text)}${bar}`;
    wireAsk(); return;
  }

  // chain the plan across the molecule
  goalPath = chain(plan);
  const prev = current;
  current = plan.find(id => levels[id] < 2) || null;
  if (current) { goal.stepSince = goal.stepSince || {}; if (!goal.stepSince[current]) { goal.stepSince[current] = Date.now(); saveGoal(); } }
  const doneN = plan.filter(id => levels[id] === 2).length;

  const list = plan.map(id => {
    const lv = levels[id], mark = lv === 2 ? "✓" : id === current ? "▶" : "·";
    return `<li class="${id === current ? "now" : lv === 2 ? "done" : ""}" data-id="${id}"><span class="dot" style="background:${LEVEL[lv].color}"></span>${mark} ${esc(byId[id].name)}</li>`;
  }).join("");

  let lead;
  if (!current) {
    coachPaths = { usual: null, road: null };
    lead = `<div class="now-card done"><div class="t">We made it</div><b>You have everything "${esc(goal.text)}" needs.</b>
      <div class="why">Finish it and show someone. Then pick where we go next.</div></div><button id="btnNext" class="primary">Where to next?</button>`;
  } else {
    const a = byId[current];
    const stepTxt = goal.steps?.[current] || (levels[current] === 1
      ? `You've started ${a.name}. Stretch it: add one idea of your own that the tutorial didn't cover.`
      : FIRST_STEP[current] || `Open ${a.name} and do its first beginner tutorial.`);
    const days = (Date.now() - goal.stepSince[current]) / 864e5;
    const stuck = days >= STUCK_DAYS;
    const lastT = Math.max(0, ...Object.values(skills.tools || {}).map(x => Date.parse(x.last_used || "") || 0));
    const idle = source === "live" && lastT ? (Date.now() - lastT) / 864e5 : 0;
    // occasional aside: only right after a win
    const base = [...plan].reverse().find(id => levels[id] === 2) || current;
    const road = win || readPerson() === "bold" ? pickRoad(base, current) : null;
    coachPaths = { usual: null, road };
    lead = `${win ? `<p>You ${esc(ev)}. That moves you ${doneN} of ${plan.length} along.</p>` : prev && prev !== current ? `<p>${esc(byId[prev].name)} is done. On to the next one.</p>` : `<p>${doneN ? `We're ${doneN} of ${plan.length} of the way there. ` : ""}${VOICE[readPerson()].next}</p>`}
      <div class="now-card" data-to="${current}"><div class="t">${VOICE[readPerson()].tag}</div><b>${esc(stepTxt)}</b>
        <div class="teach"><b>What it is:</b> ${esc(a.what)}</div>
        <div class="why">${esc(a.free)}${a.age ? ` Sign-up: ${esc(a.age)}.` : ""}</div>
        ${setupBlock(a)}</div>
      ${idle >= 4 && !stuck ? `<div class="stuck">It's been ${Math.floor(idle)} days since we last worked on this. Even 10 minutes today keeps us moving.</div>` : ""}
      ${stuck ? `<div class="stuck"><b>We've been on this one ${Math.floor(days)} days.</b> That's normal, and we'll get past it.
        <button id="btnStuck">Copy a help note</button> and paste it into a free AI chat, or ask a mentor.</div>`
        : `<button id="btnStuck" class="link">I'm stuck</button>`}
      ${road ? `<div class="aside"><span class="t">Side road, if you're curious</span> ${esc(byId[road.at(-1)].name)}: ${esc(bt(road.at(-2), road.at(-1)))}.</div>` : ""}`;
  }
  el.innerHTML = `<div class="goal"><span class="sub">Where we're going</span> <b>${esc(goal.text)}</b> <button id="btnNewGoal" class="link">change</button></div>
    <ol class="plan">${list}</ol>${lead}${bar}`;
  drawPaths();
  el.querySelectorAll(".plan li, .now-card[data-to]").forEach(n => n.onclick = e => { if (e.target.tagName !== "A") select(n.dataset.id || n.dataset.to, true); });
  const nx = document.getElementById("btnNext"); if (nx) nx.onclick = () => { goal = null; saveGoal(); coach([]); };
  const ng = document.getElementById("btnNewGoal"); if (ng) ng.onclick = () => { goal = null; saveGoal(); coach([]); computeFocus(); paint(); };
  const sb = document.getElementById("btnStuck"); if (sb) sb.onclick = () => {
    const a = byId[current];
    const note = `I'm in 7th grade and learning ${a.name}. My goal: ${goal.text}. I'm trying to: ${goal.steps?.[current] || FIRST_STEP[current] || "get started"}. ` +
      `Here's what happens / the error I see: [paste it here]. Explain the fix in simple steps.`;
    navigator.clipboard?.writeText(note).then(() => toast("Help note copied. Paste it into Claude, ChatGPT or Gemini."), () => toast(note));
  };
  wireAsk();
}
function wireAsk() {
  const f = document.getElementById("goalForm"); if (!f) return;
  f.onsubmit = e => { e.preventDefault(); const t = document.getElementById("goal").value.trim(); if (t) makePlan(t); };
}

// ---------- painting ----------
let mode = "know", selected = null, focusSet = null, hovered = null;
let view = params.has("all") ? "all" : "focus", nextSet = new Set(), opened = new Set();
// "Just my next 3": green atoms, the 3 closest atoms that aren't green yet, and the coach's two paths.
function computeFocus() {
  const green = ATOMS.filter(a => levels[a.id] === 2).map(a => a.id);
  const dist = {}, q = [];
  for (const id of green) { dist[id] = 0; q.push(id); }
  if (!q.length) for (const id of ["scratch", "khan"]) { dist[id] = 1; q.push(id); }
  while (q.length) { const c = q.shift(); for (const n of nbrs[c]) if (!(n in dist)) { dist[n] = dist[c] + 1; q.push(n); } }
  const next = ATOMS.map(a => a.id).filter(id => levels[id] < 2 && id in dist)
    .sort((x, y) => dist[x] - dist[y] || levels[y] - levels[x] || knownNbrs(y) - knownNbrs(x)).slice(0, 3);
  nextSet = new Set([...green, ...(goalPath || previewPath || next), ...(coachPaths.usual || []), ...(coachPaths.road || []), ...opened]);
}
const isShown = id => id === NUCLEUS.id || view === "all" || nextSet.has(id) || (focusSet && focusSet.has(id)) || id === selected;
function bondLook() {
  const hl = hovered || selected;
  for (const b of bondMesh) {
    const [a, c] = b.userData.ab;
    b.visible = isShown(a) && isShown(c) && (!focusSet || (focusSet.has(a) && focusSet.has(c)));
    const touch = hl && (a === hl || c === hl);
    b.material.opacity = touch ? 0.95 : hl ? 0.05 : view === "all" ? 0.16 : 0.55;
    b.material.color.set(touch ? "#9fe8ee" : "#3a4a60");
  }
  for (const g of gIds) spoke[g].visible = ATOMS.some(a => a.g === g && isShown(a.id));
  for (const id in nBond) nBond[id].visible = isShown(id);
  for (const o of ideaGroup.children) if (o.userData.to) o.visible = isShown(o.userData.to);
}
function atomColor(id) { return mode === "know" ? LEVEL[levels[id] ?? 0].color : GROUPS[byId[id].g].color; }
function paint() {
  for (const a of ATOMS) {
    const c = new THREE.Color(atomColor(a.id)), m = mesh[a.id].material;
    m.color.copy(c); m.emissive.copy(c).multiplyScalar(0.25);
    const dim = focusSet && !focusSet.has(a.id), shown = isShown(a.id);
    mesh[a.id].visible = shown;
    m.transparent = !!dim; m.opacity = dim ? 0.18 : 1;
    halo[a.id].visible = shown && !dim; halo[a.id].material.opacity = a.id === selected ? 0.55 : 0.22;
    halo[a.id].material.color.set(a.id === selected ? "#ffffff" : GROUPS[a.g].color);
    labelEl[a.id].classList.toggle("dim", !!dim);
  }
  bondLook();
  legend();
  const bv = document.getElementById("btnView");
  bv.textContent = view === "all" ? "Just my next 3" : `Show everything (${ATOMS.length})`;
}
function legend() {
  const L = document.getElementById("legend");
  const items = mode === "know"
    ? LEVEL.map(l => `<div><i style="background:${l.color}"></i>${l.name}</div>`).join("")
    : gIds.map(g => `<div><i style="background:${GROUPS[g].color}"></i>${GROUPS[g].name}</div>`).join("");
  L.innerHTML = items + `<div><i class="ln" style="background:${GOLD}"></i>Your path</div>
    <div><i class="ln" style="background:${ROAD}"></i>Side road</div>`;
}
function drawPaths(extra) {
  lit.clear();
  const add = (path, color, r, dashed) => {
    if (!path) return;
    const mat = new THREE.MeshBasicMaterial({ color });
    for (let i = 0; i + 1 < path.length; i++) {
      if (!dashed) { lit.add(stick(path[i], path[i + 1], r, mat)); continue; }
      const p = pos[path[i]], q = pos[path[i + 1]], n = Math.max(3, Math.round(p.distanceTo(q) / 0.7));
      for (let k = 0; k < n; k += 2) {
        pos["_a"] = p.clone().lerp(q, k / n); pos["_b"] = p.clone().lerp(q, Math.min(1, (k + 1) / n));
        lit.add(stick("_a", "_b", r, mat));
      }
    }
  };
  if (extra) add(extra, ACC, 0.13);
  else {
    add(goalPath || previewPath, GOLD, previewPath && !goalPath ? 0.15 : 0.12); add(coachPaths.usual, ACC, 0.13); add(coachPaths.road, ROAD, 0.12, true);
    if (current) { const ring = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.08, 10, 40), new THREE.MeshBasicMaterial({ color: GOLD }));
      ring.position.copy(pos[current]); ring.userData.spin = true; lit.add(ring); }
  }
}

// ---------- selection + info card ----------
let flyTo = null;
function select(id, fly) {
  selected = id;
  const a = id === NUCLEUS.id ? { ...NUCLEUS, g: null, url: "#", age: null } : byId[id], card = document.getElementById("info");
  if (!a) { card.hidden = true; paint(); return; }
  if (id === NUCLEUS.id) return selectNucleus(card, fly);
  if (view === "focus" && !nextSet.has(id)) { opened.add(id); nextSet.add(id); }
  card.hidden = false;
  document.getElementById("iDot").style.background = GROUPS[a.g].color;
  document.getElementById("iName").textContent = a.name;
  document.getElementById("iArea").textContent = GROUPS[a.g].name;
  const lv = levels[id] ?? 0, lvEl = document.getElementById("iLevel");
  lvEl.textContent = LEVEL[lv].name; lvEl.style.color = LEVEL[lv].color;
  document.getElementById("iWhat").textContent = a.what;
  document.getElementById("iFree").textContent = a.free;
  document.getElementById("iLimits").textContent = a.limits;
  document.getElementById("iAgeRow").hidden = !a.age;
  document.getElementById("iAge").textContent = a.age || "";
  const link = document.getElementById("iLink"); link.hidden = false; link.href = a.url; link.textContent = "Get it free ↗";
  const ul = document.getElementById("iBonds");
  ul.innerHTML = (nucBondText[id] ? `<li data-id="${NUCLEUS.id}"><span class="dot" style="background:#fff"></span><b>Free Hive</b>: ${nucBondText[id]}</li>` : "") + nbrs[id].map(n => `<li data-id="${n}"><span class="dot" style="background:${atomColor(n)}"></span><b>${byId[n].name}</b>: ${bt(id, n)}</li>`).join("");
  ul.querySelectorAll("li").forEach(li => li.onclick = () => select(li.dataset.id, true));
  paint();
  if (fly) { flyTo = pos[id].clone(); controls.autoRotate = false; }
  card.scrollIntoView({ block: "nearest", behavior: "smooth" });
}
document.getElementById("iClose").onclick = () => { select(null); };
addEventListener("keydown", e => { if (e.key === "Escape") { focusSet = null; drawPaths(); select(null); } });

function selectNucleus(card, fly) {
  card.hidden = false; selected = NUCLEUS.id;
  document.getElementById("iDot").style.background = "#ffffff";
  document.getElementById("iName").textContent = NUCLEUS.name;
  document.getElementById("iArea").textContent = "The nucleus: everything bonds through here";
  const lvEl = document.getElementById("iLevel"); lvEl.textContent = source === "live" ? "Running on your computer" : "Not running yet (showing a demo)";
  lvEl.style.color = source === "live" ? "#3fb950" : "#e3b341";
  document.getElementById("iWhat").textContent = NUCLEUS.what;
  document.getElementById("iFree").textContent = NUCLEUS.free;
  document.getElementById("iLimits").textContent = NUCLEUS.limits;
  document.getElementById("iAgeRow").hidden = true;
  const link = document.getElementById("iLink"); link.hidden = !HIVE_PAGE; if (HIVE_PAGE) { link.href = HIVE_PAGE; link.textContent = "Get the Free Hive starter kit ↗"; }
  const ul = document.getElementById("iBonds");
  ul.innerHTML = NUCLEUS_BONDS.map(([n, t]) => `<li data-id="${n}"><span class="dot" style="background:${atomColor(n)}"></span><b>${byId[n].name}</b>: ${t}</li>`).join("");
  ul.querySelectorAll("li").forEach(li => li.onclick = () => select(li.dataset.id, true));
  paint();
  if (fly) { flyTo = new THREE.Vector3(); controls.autoRotate = false; }
}

// click vs drag
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(); let down = null;
canvas.addEventListener("pointerdown", e => { down = [e.clientX, e.clientY]; controls.autoRotate = false; });
canvas.addEventListener("pointermove", e => {
  if (e.buttons) return;
  const r = canvas.getBoundingClientRect();
  ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const hit = ray.intersectObjects(Object.values(mesh).filter(m => m.visible))[0];
  const id = hit ? hit.object.userData.id : null;
  if (id !== hovered) { hovered = id; canvas.style.cursor = id ? "pointer" : ""; bondLook(); }
});
canvas.addEventListener("pointerup", e => {
  if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return;
  const r = canvas.getBoundingClientRect();
  ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const hit = ray.intersectObjects(Object.values(mesh).filter(m => m.visible))[0];
  if (hit) select(hit.object.userData.id, false);
});

// mode, search, missions
document.getElementById("btnView").onclick = () => {
  view = view === "all" ? "focus" : "all"; opened.clear(); computeFocus(); paint();
  if (view === "focus") { flyTo = new THREE.Vector3(); }
};
(document.getElementById("mode") || {}).onchange = e => { mode = e.target.value; paint(); if (selected) select(selected); };
document.getElementById("search").oninput = e => {
  const q = e.target.value.trim().toLowerCase();
  for (const a of ATOMS) labelEl[a.id].classList.toggle("hit", !!q && a.name.toLowerCase().includes(q));
  const m = q && ATOMS.find(a => a.name.toLowerCase().includes(q));
  if (m) select(m.id, true);
};
const msel = document.getElementById("mission") || document.createElement("select"); // missions menu retired: the coach leads now
MISSIONS.forEach(m => msel.add(new Option(m.name, m.id)));
msel.onchange = () => {
  const m = MISSIONS.find(x => x.id === msel.value);
  if (!m) { focusSet = null; drawPaths(); paint(); return; }
  focusSet = new Set(m.atoms);
  const path = []; for (let i = 0; i + 1 < m.atoms.length; i++) { const p = bfsPath(m.atoms[i], m.atoms[i + 1]) || []; path.push(...(i ? p.slice(1) : p)); }
  path.forEach(id => focusSet.add(id));
  drawPaths(path); select(m.atoms.find(id => levels[id] < 2) || m.atoms[0], true);
};

// toast
let toastT;
function toast(msg) {
  const t = document.getElementById("toast"); t.textContent = msg; t.hidden = false;
  clearTimeout(toastT); toastT = setTimeout(() => t.hidden = true, 3500);
}

// reward: a burst of sparks from an atom that just turned green
const bursts = [];
function celebrate(id) {
  const n = 90, g = new THREE.BufferGeometry(), p = new Float32Array(n * 3), vel = [];
  for (let i = 0; i < n; i++) { p.set([pos[id].x, pos[id].y, pos[id].z], i * 3); vel.push(new THREE.Vector3().randomDirection().multiplyScalar(0.05 + Math.random() * 0.12)); }
  g.setAttribute("position", new THREE.BufferAttribute(p, 3));
  const pts = new THREE.Points(g, new THREE.PointsMaterial({ color: [0x3fb950, 0xffd866, 0x39c5cf][bursts.length % 3], size: 0.35, transparent: true }));
  scene.add(pts); bursts.push({ pts, vel, t: 0 });
}
function stepBursts() {
  for (let k = bursts.length - 1; k >= 0; k--) {
    const b = bursts[k], a = b.pts.geometry.attributes.position; b.t++;
    for (let i = 0; i < b.vel.length; i++) { a.array[i * 3] += b.vel[i].x; a.array[i * 3 + 1] += b.vel[i].y; a.array[i * 3 + 2] += b.vel[i].z; b.vel[i].multiplyScalar(0.97); }
    a.needsUpdate = true; b.pts.material.opacity = Math.max(0, 1 - b.t / 90);
    if (b.t > 90) { scene.remove(b.pts); bursts.splice(k, 1); }
  }
}

// ---------- idea cloud: catch every thought, split it, spot the ones that fit together ----------
let ideas = [];
try { ideas = JSON.parse(localStorage.getItem("freeMolecule.ideas") || "[]"); } catch {}
const ideaGroup = new THREE.Group(); scene.add(ideaGroup);
const ideaLabEl = {};
function saveIdeas() { try { localStorage.setItem("freeMolecule.ideas", JSON.stringify(ideas)); } catch {} }
function catchIdeas(text) {
  const parts = splitIdeas(text);
  let n = 0;
  for (const t of parts) {
    if (ideas.some(i => i.text.toLowerCase() === t.toLowerCase())) continue;
    ideas.push({ id: "i" + Date.now().toString(36) + n, text: t, atoms: planLocal(t).atoms }); n++;
  }
  saveIdeas(); renderIdeas();
  toast(n ? `Caught ${n} ${n === 1 ? "idea" : "ideas"}. Nothing gets lost.` : "Already have those.");
}
function ideaPos(idea, k) {
  const c = new THREE.Vector3();
  if (idea.atoms.length) { idea.atoms.forEach(id => c.add(pos[id])); c.divideScalar(idea.atoms.length); }
  else c.copy(fib(Math.max(ideas.length, 1), 1, k));
  return c.normalize().multiplyScalar(44 + (k % 3) * 3).add(new THREE.Vector3(0, (k % 2 ? 1 : -1) * 2, 0));
}
function renderIdeas() {
  ideaGroup.clear();
  for (const id in ideaLabEl) { ideaLabEl[id].remove(); delete ideaLabEl[id]; }
  const lineMat = new THREE.MeshBasicMaterial({ color: "#ffd866", transparent: true, opacity: 0.18 });
  ideas.forEach((idea, k) => {
    const p = ideaPos(idea, k); pos["idea:" + idea.id] = p;
    const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.9), new THREE.MeshStandardMaterial({ color: "#fff3c4", emissive: "#ffd866", emissiveIntensity: 0.6 }));
    m.position.copy(p); m.userData.idea = idea.id; m.userData.spinIdea = true; ideaGroup.add(m);
    for (const a of idea.atoms) { const l = stick("idea:" + idea.id, a, 0.03, lineMat); l.userData.to = a; l.visible = isShown(a); ideaGroup.add(l); }
    const el = document.createElement("div"); el.className = "idea-lab"; el.textContent = idea.text.length > 34 ? idea.text.slice(0, 32) + "…" : idea.text;
    labels.appendChild(el); ideaLabEl[idea.id] = el;
  });
  // the coach's side
  const body = document.getElementById("ideaBody");
  if (!ideas.length) { body.innerHTML = `<p class="sub">Every idea becomes a star around your map, linked to the tools it needs.</p>`; return; }
  const pairs = [];
  for (let i = 0; i < ideas.length; i++) for (let j = i + 1; j < ideas.length; j++) {
    const o = overlap(ideas[i].atoms, ideas[j].atoms);
    if (o.shared.length >= 2 || (o.shared.length >= 1 && o.j >= 0.34)) pairs.push([i, j, o.shared]);
  }
  body.innerHTML = (pairs.length ? pairs.slice(0, 2).map(([i, j, sh]) => `<div class="combine">
      <b>These two fit together:</b> "${esc(ideas[i].text)}" + "${esc(ideas[j].text)}". Both need ${sh.map(x => esc(byId[x].name)).join(", ")}.
      <button class="primary merge" data-i="${ideas[i].id}" data-j="${ideas[j].id}">Combine them</button></div>`).join("") : "") +
    `<ul class="idealist">${ideas.map(i => `<li><span class="star">✦</span> <b>${esc(i.text)}</b>
      <div class="chips">${i.atoms.length ? i.atoms.map(a => `<span class="chip" style="border-color:${LEVEL[levels[a] ?? 0].color}">${esc(byId[a].name)}</span>`).join("") : `<span class="sub">I'll find the tools for this one as we go.</span>`}</div>
      <button class="link use" data-id="${i.id}">Make this our path</button> <button class="link drop" data-id="${i.id}">let it go</button></li>`).join("")}</ul>`;
  body.querySelectorAll(".merge").forEach(b => b.onclick = () => {
    const A = ideas.find(x => x.id === b.dataset.i), B = ideas.find(x => x.id === b.dataset.j);
    const text = `${A.text} + ${B.text}`;
    ideas = ideas.filter(x => x !== A && x !== B);
    ideas.push({ id: "i" + Date.now().toString(36), text, atoms: planLocal(A.text + " " + B.text).atoms.length ? [...new Set([...planLocal(A.text + " " + B.text).atoms])] : [...new Set([...A.atoms, ...B.atoms])] });
    saveIdeas(); renderIdeas(); toast("Combined into one bigger idea.");
  });
  body.querySelectorAll(".use").forEach(b => b.onclick = () => {
    const idea = ideas.find(x => x.id === b.dataset.id);
    if (goal && goal.atoms?.length && goal.text !== idea.text && !ideas.some(x => x.text === goal.text))
      ideas.push({ id: "i" + Date.now().toString(36), text: goal.text, atoms: goal.atoms }); // the old goal waits in the cloud
    ideas = ideas.filter(x => x !== idea); saveIdeas();
    stopPreview(); makePlan(idea.text); renderIdeas();
  });
  body.querySelectorAll(".drop").forEach(b => b.onclick = () => { ideas = ideas.filter(x => x.id !== b.dataset.id); saveIdeas(); renderIdeas(); });
}
document.getElementById("ideaForm").onsubmit = e => {
  e.preventDefault(); const t = document.getElementById("ideaText"); if (t.value.trim()) { catchIdeas(t.value); t.value = ""; }
};

// ---------- demo month ----------
const DEMO_STEPS = [
  s => { Object.assign(s.tools.audacity, { uses: 10, last_used: "2026-12-15T18:00:00Z", last_event: "recorded your dog's bark and two more sound effects" }); },
  s => { Object.assign(s.tools.godot, { uses: 12, last_used: "2026-12-16T18:00:00Z", last_event: "got your dog running and jumping in Godot" }); },
  s => { s.missions_done.push("game3d"); s.tools.itch = { connected: true, uses: 1, last_used: "2026-12-17T18:00:00Z", last_event: "put your dog game on itch.io" }; },
]
let demoTimer = null;
document.getElementById("btnDemo").onclick = e => {
  if (demoTimer) return;
  const s = structuredClone(DEMO_SKILLS);
  if (!goal) { stopPreview(); goal = { text: DREAMS.find(d => d.id === "game").title, atoms: DREAMS.find(d => d.id === "game").atoms.slice(), steps: {}, set: Date.now(), stepSince: {} }; saveGoal(); }
  apply(s, "demo", true);
  let i = 0; e.target.disabled = true;
  demoTimer = setInterval(() => {
    if (i >= DEMO_STEPS.length) { clearInterval(demoTimer); demoTimer = null; e.target.disabled = false; return; }
    const n = structuredClone(skills); DEMO_STEPS[i++](n); apply(n, "demo");
  }, 2600);
};

// ---------- loop ----------
const v = new THREE.Vector3();
function frame() {
  if (flyTo) { controls.target.lerp(flyTo, 0.08); if (controls.target.distanceTo(flyTo) < 0.02) flyTo = null; }
  controls.update();
  for (const o of lit.children) if (o.userData.spin) o.quaternion.copy(camera.quaternion);
  stepBursts();
  for (const o of ideaGroup.children) if (o.userData.spinIdea) o.rotation.y += 0.01;
  renderer.render(scene, camera);
  const w = stage.clientWidth, h = stage.clientHeight;
  const onPath = new Set([...(coachPaths.usual || []), ...(coachPaths.road || []), ...(goal?.atoms || []), ...(!goal && showDreams[previewI] ? showDreams[previewI].atoms : [])]);
  // candidates: [priority, element, world position, lift]; lower priority wins a spot
  const cand = [];
  for (const id in labelEl) {
    const el = labelEl[id];
    if (!isShown(id) || (focusSet && !focusSet.has(id) && id !== NUCLEUS.id)) { el.style.display = "none"; continue; }
    const d = camera.position.distanceTo(pos[id]);
    const star = id === selected || id === hovered || id === current;
    const show = star || id === NUCLEUS.id || onPath.has(id) || view === "focus" || focusSet || d < 38 || el.classList.contains("hit");
    if (!show) { el.style.display = "none"; continue; }
    cand.push([star ? 0 : id === NUCLEUS.id ? 1 : onPath.has(id) ? 2 : 4 + d / 1000, el, pos[id], id === NUCLEUS.id ? 2.0 : 0.95]);
  }
  for (const g in clabEl) {
    const el = clabEl[g];
    if (!ATOMS.some(a => a.g === g && isShown(a.id))) { el.style.display = "none"; continue; }
    cand.push([view === "focus" ? 5 : 3, el, clusterLabelPos[g], 0]);
  }
  for (const idea of ideas) if (ideaLabEl[idea.id]) cand.push([6, ideaLabEl[idea.id], pos["idea:" + idea.id], 1.4]);
  cand.sort((a, b) => a[0] - b[0]);
  const placed = [];
  for (const [, el, p, dy] of cand) {
    v.copy(p); v.y += dy; v.project(camera);
    if (v.z > 1) { el.style.display = "none"; continue; }
    const x = (v.x + 1) / 2 * w, y = (1 - v.y) / 2 * h;
    el.style.display = "";
    const bw = el.offsetWidth || 60, bh = el.offsetHeight || 14;
    const box = [x - bw / 2 - 2, y - bh - 1, x + bw / 2 + 2, y + 1];
    if (placed.some(q => box[0] < q[2] && box[2] > q[0] && box[1] < q[3] && box[3] > q[1])) { el.style.display = "none"; continue; }
    placed.push(box);
    el.style.transform = `translate(-50%,-100%) translate(${x}px,${y}px)`;
    el.style.opacity = 1;
  }
  requestAnimationFrame(frame);
}

// ---------- start ----------
(async () => {
  try { prevLevels = JSON.parse(localStorage.getItem("freeMolecule.levels") || "null"); } catch {}
  const live = await fetchHive();
  if (live) {
    apply(live, "live", !prevLevels);
    setInterval(async () => { const s = await fetchHive(); if (s) apply(s, "live"); }, POLL_MS);
  } else {
    prevLevels = null; // demo never compares against a real past
    apply(structuredClone(DEMO_SKILLS), "demo", true);
    if (current) flyTo = pos[current].clone();
  }
  renderIdeas();
  const sel = params.get("tool"); if (sel && byId[sel]) select(sel, true);
  window.__mol = { levels: () => levels, coachPaths: () => coachPaths, select, ATOMS, BONDS };
  frame();
})();

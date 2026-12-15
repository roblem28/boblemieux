// Bob's Free Molecule. three.js view + auto skill levels + coach.
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { NUCLEUS, NUCLEUS_BONDS, GROUPS, ATOMS, BONDS, MISSIONS, DEMO_SKILLS } from "./data.js";

const HIVE_URL = "http://127.0.0.1:8765/api/skills"; // free hive starter app, on the user's own computer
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

async function fetchHive() {
  if (params.has("demo")) return null;
  try {
    const ctl = new AbortController(); setTimeout(() => ctl.abort(), 1500);
    const r = await fetch(HIVE_URL, { signal: ctl.signal, cache: "no-store" });
    if (!r.ok) return null;
    const j = await r.json(); return j && j.tools ? j : null;
  } catch { return null; }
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
  if (changes.length && !quiet) toast(changes.map(id => `${byId[id].name} turned ${["red", "yellow", "green"][L[id]]}`).join(" · "));
  const pill = document.getElementById("source");
  pill.textContent = src === "live" ? "● live from your free hive" : "demo profile (free hive not running)";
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
    if (levels[a.id] !== 0 || a.g === byId[r].g || (usual && a.g === byId[usual].g)) continue;
    const p = bfsPath(r, a.id); if (!p || p.length > 3) continue;
    const s = (p.length === 2 ? 2 : 1) + (known(a.g) === 0 ? 2 : 0) + (a.g !== byId[p[1]].g ? 0.5 : 0);
    if (s > bs) { bs = s; best = p; }
  }
  return best;
}
let coachPaths = { usual: null, road: null };
function coach(changes) {
  const el = document.getElementById("coachBody");
  const counts = [0, 0, 0]; ATOMS.forEach(a => counts[levels[a.id]]++);
  const bar = `<div class="prog">${[2, 1, 0].map(l => `<span style="width:${100 * counts[l] / ATOMS.length}%;background:${LEVEL[l].color}"></span>`).join("")}</div>
    <div class="sub">${counts[2]} green · ${counts[1]} yellow · ${counts[0]} red, out of ${ATOMS.length} free tools</div>
    <div class="sub">Nobody knows all of these. The map shows what you know plus your next 3; more open up as you go.</div>`;
  const r = recentAtom();
  if (!r) {
    coachPaths = { usual: null, road: null }; drawPaths();
    el.innerHTML = `<p>Nothing yet, and that's fine. A good first atom is <b>Scratch</b> or <b>Khan Academy</b>: free, no install.</p>${bar}`;
    return;
  }
  const ev = skills.tools?.[r]?.last_event || (levels[r] === 2 ? `got good at ${byId[r].name}` : `started using ${byId[r].name}`);
  const u = pickUsual(r), road = pickRoad(r, u);
  coachPaths = { usual: u ? (bfsPath(r, u) || [r, u]) : null, road };
  drawPaths();
  const step = (cls, title, path, why) => `<div class="step ${cls}" data-to="${path[path.length - 1]}">
      <div class="t">${title}</div><b>${path.slice(1).map(id => byId[id].name).join(" → ")}</b>
      <div class="why">${why}</div></div>`;
  el.innerHTML = `<p>You ${ev}. Nice.</p>
    ${u ? step("usual", "Usual next step", coachPaths.usual, bt(coachPaths.usual.at(-2), u) + (levels[u] === 1 ? " You've already started this one." : "")) : ""}
    ${road ? step("road", "Road less traveled", road, bt(road.at(-2), road.at(-1)) + ". Fewer people go this way, and that can make all the difference.") : ""}
    ${bar}`;
  el.querySelectorAll(".step").forEach(s => s.onclick = () => select(s.dataset.to, true));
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
  nextSet = new Set([...green, ...next, ...(coachPaths.usual || []), ...(coachPaths.road || []), ...opened]);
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
  L.innerHTML = items + `<div><i class="ln" style="background:${ACC}"></i>Usual next step</div>
    <div><i class="ln" style="background:${ROAD}"></i>Road less traveled</div>`;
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
  else { add(coachPaths.usual, ACC, 0.13); add(coachPaths.road, ROAD, 0.12, true); }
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
document.getElementById("mode").onchange = e => { mode = e.target.value; paint(); if (selected) select(selected); };
document.getElementById("search").oninput = e => {
  const q = e.target.value.trim().toLowerCase();
  for (const a of ATOMS) labelEl[a.id].classList.toggle("hit", !!q && a.name.toLowerCase().includes(q));
  const m = q && ATOMS.find(a => a.name.toLowerCase().includes(q));
  if (m) select(m.id, true);
};
const msel = document.getElementById("mission");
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

// ---------- demo month ----------
const DEMO_STEPS = [
  s => { Object.assign(s.tools.godot, { uses: 12, last_used: "2026-12-15T18:00:00Z", last_event: "built your first Godot level" }); },
  s => { s.tools.ghpages = { connected: true, uses: 1, last_used: "2026-12-16T18:00:00Z", last_event: "put your game on GitHub Pages" }; },
  s => { s.missions_done.push("game3d"); s.tools.itch = { connected: true, uses: 1, last_used: "2026-12-17T18:00:00Z", last_event: "finished the mission \"Make a 3D game and put it online\"" }; },
  s => { s.tools.arduino = { installed: true, uses: 2, last_used: "2026-12-18T18:00:00Z", last_event: "took the road less traveled and wired up an Arduino" }; },
  s => { Object.assign(s.tools.python, { quiz: 0.85, last_used: "2026-12-19T18:00:00Z", last_event: "passed a Python check-in" }); },
];
let demoTimer = null;
document.getElementById("btnDemo").onclick = e => {
  if (demoTimer) return;
  const s = structuredClone(DEMO_SKILLS); apply(s, "demo", true);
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
  renderer.render(scene, camera);
  const w = stage.clientWidth, h = stage.clientHeight;
  const onPath = new Set([...(coachPaths.usual || []), ...(coachPaths.road || [])]);
  // candidates: [priority, element, world position, lift]; lower priority wins a spot
  const cand = [];
  for (const id in labelEl) {
    const el = labelEl[id];
    if (!isShown(id) || (focusSet && !focusSet.has(id) && id !== NUCLEUS.id)) { el.style.display = "none"; continue; }
    const d = camera.position.distanceTo(pos[id]);
    const star = id === selected || id === hovered;
    const show = star || id === NUCLEUS.id || onPath.has(id) || view === "focus" || focusSet || d < 38 || el.classList.contains("hit");
    if (!show) { el.style.display = "none"; continue; }
    cand.push([star ? 0 : id === NUCLEUS.id ? 1 : onPath.has(id) ? 2 : 4 + d / 1000, el, pos[id], id === NUCLEUS.id ? 2.0 : 0.95]);
  }
  for (const g in clabEl) {
    const el = clabEl[g];
    if (!ATOMS.some(a => a.g === g && isShown(a.id))) { el.style.display = "none"; continue; }
    cand.push([view === "focus" ? 5 : 3, el, clusterLabelPos[g], 0]);
  }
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
  }
  const sel = params.get("tool"); if (sel && byId[sel]) select(sel, true);
  window.__mol = { levels: () => levels, coachPaths: () => coachPaths, select, ATOMS, BONDS };
  frame();
})();

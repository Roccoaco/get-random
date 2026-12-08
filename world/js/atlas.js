// Atlas: a world-map workshop. A draggable, zoomable 3D Earth in the centre (the Blender-built
// earth.glb when present, else a Three.js sphere), 198 flags along the bottom that light up in
// their map colour whenever a country joins the map (live, also from Bingo), map customisation,
// a reference-image overlay, and four Earth tools: site & terrain analysis, building & solar
// studies, height & scale, and diagrams/masterplan exports (PNG, SVG, DXF, GeoJSON).
import * as THREE from '../vendor/three.bundle.js';
import { GLTFLoader } from '../vendor/three.bundle.js';
import { S, W, save, speak, toast, esc, announce } from './state.js';
import { buildKit } from './kits.js';
import { heightAt } from './terrain.js';

let api, C = null, byCC = {}, root = null, R, scene, cam, globe, earth, tex, map, mctx, pin, raf = 0, studio = null;
const TW = 4096, TH = 2048, D2R = Math.PI / 180;
const START = { IT: 'start', GB: 'start', FR: 'start', DE: 'start', ES: 'start' };
const st = () => (S.atlas ||= { on: { ...START }, colors: {}, title: 'My world map', labels: true, grid: true, ocean: '#a9d6ef', fresh: [] });
const $ = (s, r = root) => r.querySelector(s);
let names = null, sel = null, site = null, elev = null, refImg = null, tab = 'country';

const nameOf = cc => { try { return names.of(cc === 'XK' ? 'XK' : cc) || byCC[cc]?.name || cc; } catch { return byCC[cc]?.name || cc; } };
const colOf = cc => st().colors[cc] || C.palette[byCC[cc].col];
const isOn = cc => !!st().on[cc];
const dl = (name, blob) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); };

export function init(a) {
  api = a;
  document.querySelector('#tools').insertAdjacentHTML('afterbegin', '<button data-p="atlas" title="Atlas: 3D Earth, 198 flags, map and site tools">🌍<span>Atlas</span></button>');
  document.querySelector('#tools').addEventListener('click', e => { if (e.target.closest('[data-p=atlas]')) open(); });
}
export function onLang() { if (root && !root.hidden) { names = new Intl.DisplayNames([S.lang], { type: 'region' }); paint(); drawFlags(); side(); } }

/** Add countries to the map from anywhere in the game (Bingo, activities). Flags update live. */
export function addCountries(ccs, why = 'game') {
  const s = st(); const added = [];
  for (const cc of ccs) if (!s.on[cc]) { s.on[cc] = why; s.fresh.push(cc); added.push(cc); }
  if (!added.length) return;
  save();
  const nm = added.map(cc => (names ? nameOf(cc) : cc));
  const label = nm.length > 4 ? `${nm.slice(0, 3).join(', ')} and ${nm.length - 3} more` : nm.join(', ');
  toast(`🌍 Added to your Atlas: ${label}`);
  if (root && !root.hidden) { paint(); drawFlags(added); }
}

// ------------------------------------------------------------------------------------- open/close
async function open() {
  if (!api.world.atlas) { toast('Run worldsmith atlas to add country data.'); return; }
  if (!C) {
    C = await (await fetch(`${W.base}data/countries.json`)).json();
    for (const c of C.countries) {
      byCC[c.cc] = c;
      c.u = c.rings.map(r => unwrap(r.p));                // dateline-safe rings
      c.ub = c.u.map(bboxOf);
    }
  }
  names = new Intl.DisplayNames([S.lang], { type: 'region' });
  if (!root) build();
  root.hidden = false; api.paused = true; document.body.classList.add('atlas-open');
  resize(); paint(); drawFlags(); side();
  root.querySelector('.stage canvas').focus();
  loop();
}
function close() {
  root.hidden = true; api.paused = false; document.body.classList.remove('atlas-open'); cancelAnimationFrame(raf);
  st().fresh = []; save();
}
function unwrap(p) {
  const out = [p[0], p[1]];
  for (let i = 2; i < p.length; i += 2) {
    let x = p[i]; const px = out[out.length - 2];
    while (x - px > 180) x -= 360;
    while (px - x > 180) x += 360;
    out.push(x, p[i + 1]);
  }
  return out;
}
function bboxOf(p) { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (let i = 0; i < p.length; i += 2) { a = Math.min(a, p[i]); c = Math.max(c, p[i]); b = Math.min(b, p[i + 1]); d = Math.max(d, p[i + 1]); } return [a, b, c, d]; }

function build() {
  root = document.createElement('section');
  root.id = 'atlas'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-label', 'Atlas');
  root.innerHTML = `
    <header class="ah"><input class="title" aria-label="Map title" value="${esc(st().title)}">
      <div class="seg" role="group" aria-label="View"><button data-view="globe" aria-pressed="true">🌍 Globe</button><button data-view="flat" aria-pressed="false">🗺️ Flat map</button><button data-view="studio" aria-pressed="false">🏗️ Site studio</button></div>
      <span class="count muted"></span><button class="x" aria-label="Close the Atlas">✕</button></header>
    <div class="stage"><canvas tabindex="0" aria-label="3D Earth: drag to turn, scroll or pinch to zoom, click a country to select it. Use the flags below or the search to reach any country."></canvas>
      <div class="flat" hidden><img class="ref" alt="" hidden></div><div class="tip" role="status"></div>
      <div class="hint muted">Drag to turn · scroll / pinch to zoom · click a country</div></div>
    <aside class="side"><nav class="tabs" role="tablist">${[['country', '📍 Country'], ['map', '🗺️ Map'], ['site', '⛰️ Site & terrain'], ['studio', '☀️ Building & solar'], ['export', '📤 Diagrams']]
      .map(([k, l]) => `<button role="tab" data-tab="${k}" aria-selected="${tab === k}">${l}</button>`).join('')}</nav><div class="sb"></div></aside>
    <footer class="flags" aria-label="198 countries; coloured flags are on your map"></footer>`;
  document.body.appendChild(root);
  const canvas = $('.stage canvas');
  R = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
  R.setPixelRatio(Math.min(devicePixelRatio, 2));
  R.shadowMap.enabled = true;
  scene = new THREE.Scene();
  scene.background = new THREE.Color('#0f1b2b');
  cam = new THREE.PerspectiveCamera(35, 1, 0.01, 100); cam.position.set(0, 0, 3.4);
  scene.add(new THREE.HemisphereLight('#ffffff', '#6b7c8f', 1.9));
  const dir = new THREE.DirectionalLight('#ffffff', 0.9); dir.position.set(-3, 2, 4); scene.add(dir);
  map = document.createElement('canvas'); map.width = TW; map.height = TH; mctx = map.getContext('2d');
  tex = new THREE.CanvasTexture(map); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; tex.wrapS = THREE.RepeatWrapping;
  globe = new THREE.Group(); scene.add(globe);
  const mat = new THREE.MeshLambertMaterial({ map: tex });
  earth = new THREE.Mesh(new THREE.SphereGeometry(1, 128, 64), mat); globe.add(earth);
  // Blender-built Earth (blender/build_kits.py --earth) replaces the sphere when present
  if (api.world.earth) new GLTFLoader().load(`${W.base}assets/earth.glb`, g => {
    let m = null; g.scene.traverse(o => { if (o.isMesh && !m) m = o; });
    if (!m) return;
    const t2 = tex.clone(); t2.flipY = false; t2.needsUpdate = true; tex = t2;
    m.material = new THREE.MeshLambertMaterial({ map: tex });
    m.geometry.computeBoundingSphere(); globe.remove(earth); m.removeFromParent(); m.position.set(0, 0, 0); m.rotation.set(0, 0, 0); m.scale.setScalar(1 / m.geometry.boundingSphere.radius); earth = m; globe.add(m);
    paint();
  }, undefined, () => { /* no earth.glb: keep the sphere */ });
  const halo = new THREE.Mesh(new THREE.SphereGeometry(1.06, 64, 32), new THREE.MeshBasicMaterial({ color: '#7fc3ef', transparent: true, opacity: 0.12, side: THREE.BackSide }));
  scene.add(halo);
  pin = new THREE.Group();
  const pm = new THREE.MeshLambertMaterial({ color: '#d0453a' });
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.018, 16, 12), pm); head.position.y = 0.05;
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.05), pm); stick.position.y = 0.025;
  pin.add(head, stick); pin.visible = false; globe.add(pin);
  bindGlobe(canvas);
  root.addEventListener('click', onClick);
  root.addEventListener('input', onInput);
  root.addEventListener('change', onInput);
  root.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
  $('.x').onclick = close;
  addEventListener('resize', () => root && !root.hidden && resize());
  flyTo(41.9, 12.5, true);
}

function resize() {
  const c = $('.stage canvas'), r = c.parentElement.getBoundingClientRect();
  R.setSize(r.width, r.height, false); cam.aspect = r.width / Math.max(1, r.height); cam.updateProjectionMatrix();
  if (studio) { studio.cam.aspect = cam.aspect; studio.cam.updateProjectionMatrix(); }
}

// ------------------------------------------------------------------------------------- painting
const X = lon => ((lon + 180) / 360) * TW, Y = lat => ((90 - lat) / 180) * TH;
function paint(target = mctx, opts = {}) {
  const s = st(), w = target.canvas.width, h = target.canvas.height, sx = w / TW, sy = h / TH;
  target.save(); target.scale(sx, sy);
  target.fillStyle = s.ocean; target.fillRect(0, 0, TW, TH);
  if (s.grid && !opts.nogrid) {
    target.strokeStyle = 'rgba(255,255,255,.55)'; target.lineWidth = 1.5;
    for (let lon = -180; lon <= 180; lon += 15) { target.beginPath(); target.moveTo(X(lon), 0); target.lineTo(X(lon), TH); target.stroke(); }
    for (let lat = -75; lat <= 75; lat += 15) { target.beginPath(); target.moveTo(0, Y(lat)); target.lineTo(TW, Y(lat)); target.stroke(); }
  }
  for (const c of C.countries) {
    if (!c.rings.length) continue;
    const on = isOn(c.cc);
    target.fillStyle = on ? colOf(c.cc) : '#eeeae1';
    target.strokeStyle = c.cc === sel ? '#1d1b19' : on ? '#ffffff' : '#cbc3b2';
    target.lineWidth = c.cc === sel ? 4 : 1.4;
    for (const shift of [-360, 0, 360]) {
      if (shift && !c.ub.some(b => b[0] + shift < 180 && b[2] + shift > -180)) continue;
      target.beginPath();
      c.u.forEach(p => { for (let i = 0; i < p.length; i += 2) (i ? target.lineTo : target.moveTo).call(target, X(p[i] + shift), Y(p[i + 1])); target.closePath(); });
      target.fill('evenodd'); target.stroke();
    }
  }
  for (const c of C.countries) {
    if (c.rings.length && !c.point) continue;
    const on = isOn(c.cc);
    target.beginPath(); target.arc(X(c.c[0]), Y(c.c[1]), c.cc === sel ? 9 : 6, 0, 7);
    target.fillStyle = on ? colOf(c.cc) : '#eeeae1'; target.fill();
    target.lineWidth = 2; target.strokeStyle = on ? '#5b5550' : '#cbc3b2'; target.stroke();
  }
  if (s.labels && !opts.nolabels) {
    target.textAlign = 'center'; target.textBaseline = 'middle';
    for (const c of C.countries) {
      if (!isOn(c.cc)) continue;
      const wdt = (c.bbox[2] - c.bbox[0]) / 360 * TW;
      const fs = Math.max(13, Math.min(46, wdt / 7));
      target.font = `700 ${fs}px Georgia, serif`;
      target.lineWidth = 4; target.strokeStyle = 'rgba(255,255,255,.85)'; target.fillStyle = '#2a2622';
      const n = nameOf(c.cc).toUpperCase();
      const y = Y(c.c[1]) + (c.rings.length && !c.point ? 0 : -18);
      target.strokeText(n, X(c.c[0]), y); target.fillText(n, X(c.c[0]), y);
    }
  }
  target.restore();
  if (target === mctx) { tex.needsUpdate = true; const f = $('.flat'); if (f && !f.hidden) drawFlat(); }
}

// ------------------------------------------------------------------------------------------ flags
function drawFlags(popped = []) {
  const s = st(), coll = new Intl.Collator(S.lang);
  const list = C.countries.slice().sort((a, b) => coll.compare(nameOf(a.cc), nameOf(b.cc)));
  const f = $('.flags');
  f.innerHTML = list.map(c => {
    const on = isOn(c.cc);
    return `<button class="flag ${on ? 'on' : ''} ${popped.includes(c.cc) || s.fresh.includes(c.cc) ? 'pop' : ''} ${c.cc === sel ? 'sel' : ''}" data-cc="${c.cc}" style="--mc:${colOf(c.cc)}"
      aria-pressed="${on}" aria-label="${esc(nameOf(c.cc))}${on ? ', on your map' : ''}" title="${esc(nameOf(c.cc))}"><img src="${W.base}vendor/flags/${c.cc.toLowerCase()}.svg" alt="" loading="lazy"></button>`;
  }).join('');
  const n = Object.keys(s.on).length;
  $('.count').textContent = `${n} / ${C.countries.length} countries on the map`;
  if (popped.length) { announce(popped.map(nameOf).join(', ')); speak(nameOf(popped[0])); f.querySelector(`[data-cc="${popped[0]}"]`)?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' }); }
}

function toggle(cc, on = !isOn(cc)) {
  const s = st();
  if (on) { s.on[cc] = 'map'; s.fresh.push(cc); } else delete s.on[cc];
  save(); paint(); drawFlags(on ? [cc] : []); side();
}

// ------------------------------------------------------------------------------------------ globe
const vecOf = (lat, lon) => new THREE.Vector3(Math.cos(lat * D2R) * Math.cos(lon * D2R), Math.sin(lat * D2R), -Math.cos(lat * D2R) * Math.sin(lon * D2R));
let fly = null, vel = { x: 0, y: 0 };
function flyTo(lat, lon, now) {
  const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), lat * D2R)
    .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -Math.PI / 2 - lon * D2R));
  if (now) { globe.quaternion.copy(q); return; }
  fly = { from: globe.quaternion.clone(), to: q, t: 0 };
}
function lonlatAt(cx, cy) {
  const r = $('.stage canvas').getBoundingClientRect();
  const ray = new THREE.Raycaster();
  ray.setFromCamera(new THREE.Vector2(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1), cam);
  const hit = ray.intersectObject(earth, false)[0];
  if (!hit) return null;
  const p = globe.worldToLocal(hit.point.clone()).normalize();
  return [Math.atan2(-p.z, p.x) / D2R, Math.asin(Math.max(-1, Math.min(1, p.y))) / D2R];
}
function pip(p, x, y) {
  let inside = false;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
    const xi = p[i], yi = p[i + 1], xj = p[j], yj = p[j + 1];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
function countryAt(lon, lat) {
  let best = null, bd = 1e9;
  for (const c of C.countries) {
    let inside = false;
    c.u.forEach((p, k) => {
      const b = c.ub[k];
      for (const L of [lon, lon - 360, lon + 360]) if (L >= b[0] && L <= b[2] && lat >= b[1] && lat <= b[3] && pip(p, L, lat)) inside = !inside;
    });
    if (inside) return c.cc;
    const d = Math.hypot(c.c[0] - lon, c.c[1] - lat);
    if (!c.rings.length || c.point) if (d < 1.2 && d < bd) { bd = d; best = c.cc; }
  }
  return best;
}
function bindGlobe(cv) {
  const pts = new Map();
  let drag = null, pinch = 0;
  cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); drag = { x: e.clientX, y: e.clientY, moved: 0 }; vel = { x: 0, y: 0 }; fly = null; if (studio?.on) studio.down(e); });
  cv.addEventListener('pointermove', e => {
    if (studio?.on) { studio.move(e, drag); if (drag) { drag.moved += Math.abs(e.clientX - drag.x) + Math.abs(e.clientY - drag.y); drag.x = e.clientX; drag.y = e.clientY; } return; }
    if (pts.has(e.pointerId)) pts.set(e.pointerId, [e.clientX, e.clientY]);
    if (pts.size === 2) {
      const [a, b] = [...pts.values()]; const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (pinch) zoom(pinch / d); pinch = d; return;
    }
    if (drag) {
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.moved += Math.abs(dx) + Math.abs(dy); drag.x = e.clientX; drag.y = e.clientY;
      const k = 0.005 * (cam.position.z - 1) / 2.4;
      vel = { x: dx * k, y: dy * k }; spin(vel.x, vel.y);
    } else hover(e);
  });
  const up = e => {
    pts.delete(e.pointerId); pinch = 0;
    if (studio?.on) { studio.up(e, drag); drag = null; return; }
    if (drag && drag.moved < 5) clickGlobe(e);
    drag = null;
  };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('pointerleave', () => { $('.tip').hidden = true; });
  cv.addEventListener('wheel', e => { e.preventDefault(); if (studio?.on) studio.wheel(e); else zoom(1 + Math.sign(e.deltaY) * 0.08); }, { passive: false });
  cv.addEventListener('keydown', e => {
    const k = { ArrowLeft: [0.08, 0], ArrowRight: [-0.08, 0], ArrowUp: [0, 0.08], ArrowDown: [0, -0.08] }[e.key];
    if (k && !studio?.on) { spin(-k[0], -k[1]); e.preventDefault(); }
    if ((e.key === '+' || e.key === '=') && !studio?.on) zoom(0.9);
    if (e.key === '-' && !studio?.on) zoom(1.1);
  });
}
function spin(dx, dy) {
  globe.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), dx));
  globe.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), dy));
}
function zoom(f) { cam.position.z = Math.max(1.25, Math.min(7, 1 + (cam.position.z - 1) * f)); }
function hover(e) {
  const ll = lonlatAt(e.clientX, e.clientY), tip = $('.tip');
  const cc = ll && countryAt(...ll);
  if (!cc) { tip.hidden = true; return; }
  tip.hidden = false; tip.textContent = nameOf(cc);
  const r = root.querySelector('.stage').getBoundingClientRect();
  tip.style.left = e.clientX - r.left + 14 + 'px'; tip.style.top = e.clientY - r.top + 10 + 'px';
}
function clickGlobe(e) {
  const ll = lonlatAt(e.clientX, e.clientY);
  if (!ll) return;
  pickPoint(ll[0], ll[1]);
}
function pickPoint(lon, lat) {
  if (tab === 'site' || tab === 'studio') { setSite(lat, lon); return; }
  const cc = countryAt(lon, lat);
  if (cc) select(cc);
}
function select(cc, flyThere) {
  sel = cc; tab = 'country'; $('.tip').hidden = true; paint(); side();
  root.querySelectorAll('.flag.sel').forEach(f => f.classList.remove('sel'));
  root.querySelector(`.flag[data-cc="${cc}"]`)?.classList.add('sel');
  speak(nameOf(cc));
  if (flyThere) flyTo(byCC[cc].c[1], byCC[cc].c[0]);
}
function loop() {
  raf = requestAnimationFrame(loop);
  if (studio?.on) { studio.tick(); R.render(studio.scene, studio.cam); return; }
  if (fly) { fly.t = Math.min(1, fly.t + 0.03); globe.quaternion.slerpQuaternions(fly.from, fly.to, 1 - (1 - fly.t) ** 3); if (fly.t >= 1) fly = null; }
  else if (Math.abs(vel.x) + Math.abs(vel.y) > 1e-5) { vel.x *= 0.93; vel.y *= 0.93; spin(vel.x, vel.y); }
  R.render(scene, cam);
}

// ------------------------------------------------------------------------------------------- flat
function drawFlat() {
  const f = $('.flat');
  let c = f.querySelector('canvas');
  if (!c) { c = document.createElement('canvas'); c.width = 2048; c.height = 1024; c.setAttribute('aria-label', 'Flat world map: click a country'); f.prepend(c); c.addEventListener('click', e => {
    const r = c.getBoundingClientRect(); pickPoint(((e.clientX - r.left) / r.width) * 360 - 180, 90 - ((e.clientY - r.top) / r.height) * 180);
  }); }
  c.getContext('2d').drawImage(map, 0, 0, c.width, c.height);
}
function setView(v) {
  $('.tip').hidden = true;
  root.querySelectorAll('[data-view]').forEach(b => b.setAttribute('aria-pressed', b.dataset.view === v));
  $('.flat').hidden = v !== 'flat';
  $('.stage canvas').style.visibility = v === 'flat' ? 'hidden' : 'visible';
  $('.hint').textContent = v === 'studio' ? 'Drag to orbit · shift-drag to pan · scroll to zoom · click to use the tool' : 'Drag to turn · scroll / pinch to zoom · click a country';
  if (v === 'flat') drawFlat();
  if (v === 'studio') { if (!site) setSite(41.9, 12.5, 'demo'); openStudio(); tab = 'studio'; side(); }
  else if (studio) studio.on = false;
}

// ------------------------------------------------------------------------------------ side panel
function side() {
  root.querySelectorAll('[data-tab]').forEach(b => b.setAttribute('aria-selected', b.dataset.tab === tab));
  const sb = $('.sb'), s = st();
  if (tab === 'country') {
    const c = sel && byCC[sel];
    sb.innerHTML = `<label class="block">Find a country<input list="atlas-names" data-search placeholder="Type a name…"></label>
      <datalist id="atlas-names">${C.countries.map(x => `<option value="${esc(nameOf(x.cc))}">`).join('')}</datalist>
      ${c ? `<div class="cinfo"><img src="${W.base}vendor/flags/${c.cc.toLowerCase()}.svg" alt="Flag of ${esc(nameOf(c.cc))}"><h3>${esc(nameOf(c.cc))} <button class="say" data-sayc aria-label="Say ${esc(nameOf(c.cc))}">🔊</button></h3>
        <p class="muted">${esc(c.continent)}${c.capital ? ' · ' + esc(c.capital) : ''}</p>
        <p class="small">Neighbours: ${c.nb.length ? c.nb.map(n => `<button class="linkish" data-goto="${n}">${esc(nameOf(n))}</button>`).join(', ') : 'none (island or enclave)'}</p>
        <div class="row"><button class="primary" data-toggle>${isOn(c.cc) ? 'Remove from my map' : 'Add to my map'}</button>
          <label class="pill">Colour <input type="color" data-color value="${colOf(c.cc)}"></label>
          <button class="ghost" data-site-here>⛰️ Study a site here</button></div></div>` : '<p class="muted">Click a country on the globe or a flag below.</p>'}`;
  } else if (tab === 'map') {
    const conts = [...new Set(C.countries.map(c => c.continent).filter(Boolean))].sort();
    sb.innerHTML = `<label class="block">Map title<input data-title value="${esc(s.title)}"></label>
      <label class="pill"><input type="checkbox" data-labels ${s.labels ? 'checked' : ''}> Country names</label>
      <label class="pill"><input type="checkbox" data-grid ${s.grid ? 'checked' : ''}> Graticule</label>
      <label class="pill">Ocean <input type="color" data-ocean value="${s.ocean}"></label>
      <h4>Add a continent</h4><div class="row">${conts.map(k => `<button class="chip" data-cont="${esc(k)}">${esc(k)}</button>`).join('')}</div>
      <div class="row"><button class="ghost" data-allon>Add all 198</button><button class="ghost" data-reset-colours>Reset colours</button><button class="ghost" data-clear>Clear the map</button></div>
      <h4>Reference image</h4><p class="small muted">Lay a world map picture over the flat map to trace or compare it. It stays on this device.</p>
      <input type="file" accept="image/*" data-ref aria-label="Choose a reference image"><label class="pill">Opacity <input type="range" min="0" max="1" step="0.05" value="${refImg?.op ?? 0.5}" data-refop></label>`;
  } else if (tab === 'site') siteTab(sb);
  else if (tab === 'studio') studioTab(sb);
  else exportTab(sb);
}

function onInput(e) {
  const t = e.target, s = st();
  if (t.matches('.title, [data-title]')) { s.title = t.value; save(); if (t.matches('[data-title]')) $('.title').value = t.value; }
  if (t.matches('[data-labels]')) { s.labels = t.checked; save(); paint(); }
  if (t.matches('[data-grid]')) { s.grid = t.checked; save(); paint(); }
  if (t.matches('[data-ocean]')) { s.ocean = t.value; save(); paint(); }
  if (t.matches('[data-color]') && sel) { s.colors[sel] = t.value; if (!isOn(sel)) s.on[sel] = 'map'; save(); paint(); drawFlags(); }
  if (t.matches('[data-search]') && e.type === 'change') {
    const c = C.countries.find(x => nameOf(x.cc).toLowerCase() === t.value.trim().toLowerCase());
    if (c) select(c.cc, true);
  }
  if (t.matches('[data-refop]') && refImg) { refImg.op = +t.value; $('.ref').style.opacity = t.value; }
  if (t.matches('[data-ref]') && t.files[0]) {
    const img = $('.ref'); img.src = URL.createObjectURL(t.files[0]); img.hidden = false; refImg = { op: 0.5 }; img.style.opacity = 0.5; setView('flat');
  }
  if (studio && t.closest('[data-studio]')) studio.input(t, e.type);
  if (t.matches('[data-radius]')) site && (site.radius = +t.value);
}

function onClick(e) {
  const t = e.target.closest('button'); if (!t) return;
  const s = st();
  if (t.dataset.view) setView(t.dataset.view);
  if (t.dataset.tab) { tab = t.dataset.tab; if (tab === 'studio') setView('studio'); else if (studio?.on && tab !== 'export') setView('globe'); side(); }
  if (t.dataset.cc) { select(t.dataset.cc, true); if (!isOn(t.dataset.cc)) $('.sb [data-toggle]')?.focus(); }
  if (t.matches('[data-toggle]') && sel) toggle(sel);
  if (t.matches('[data-sayc]') && sel) speak(nameOf(sel));
  if (t.dataset.goto) select(t.dataset.goto, true);
  if (t.matches('[data-site-here]') && sel) { tab = 'site'; setSite(byCC[sel].c[1], byCC[sel].c[0]); }
  if (t.dataset.cont) { const add = C.countries.filter(c => c.continent === t.dataset.cont && !isOn(c.cc)).map(c => c.cc); addCountries(add, 'map'); paint(); drawFlags(add); }
  if (t.matches('[data-allon]')) { C.countries.forEach(c => { s.on[c.cc] ||= 'map'; }); save(); paint(); drawFlags(); }
  if (t.matches('[data-clear]')) { if (t.dataset.armed) { s.on = {}; s.fresh = []; save(); paint(); drawFlags(); side(); } else { t.dataset.armed = 1; t.textContent = 'Click again to clear'; } }
  if (t.matches('[data-reset-colours]')) { s.colors = {}; save(); paint(); drawFlags(); }
  if (t.dataset.ext) window.open(t.dataset.ext, '_blank', 'noopener');
  if (t.matches('[data-elev]')) loadElevation(false);
  if (t.matches('[data-demo]')) loadElevation(true);
  if (t.dataset.exp) doExport(t.dataset.exp);
  if (studio && t.closest('[data-studio]')) studio.button(t);
}

// --------------------------------------------------------------------------- 1 site & terrain
function setSite(lat, lon, demo) {
  site = { lat, lon, radius: site?.radius || 500, demo: demo === 'demo', cc: countryAt(lon, lat) };
  elev = null;
  pin.position.copy(vecOf(lat, lon)); pin.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), vecOf(lat, lon)); pin.visible = true;
  if (!studio?.on) flyTo(lat, lon);
  if (tab !== 'studio') tab = 'site';
  if (studio) studio.reset();
  side();
}
function siteTab(sb) {
  if (!site) { sb.innerHTML = '<p>Click anywhere on the globe to choose a site, or pick a country and press “Study a site here”.</p><button class="ghost" data-demo>Use the Open World terrain (offline demo)</button>'; return; }
  const ll = `${site.lat.toFixed(5)}, ${site.lon.toFixed(5)}`;
  sb.innerHTML = `<h3>Site ${site.demo ? '(Open World demo terrain)' : ''}</h3><p class="mono">${ll}${site.cc ? ' · ' + esc(nameOf(site.cc)) : ''}</p>
    <h4>Surrounding context</h4><div class="row">
      <button class="ghost" data-ext="https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${site.lat},${site.lon}">Street View ↗</button>
      <button class="ghost" data-ext="https://www.google.com/maps/@?api=1&map_action=map&center=${site.lat},${site.lon}&zoom=18&basemap=satellite">Satellite ↗</button>
      <button class="ghost" data-ext="https://livingatlas.arcgis.com/wayback/#mapCenter=${site.lon}%2C${site.lat}%2C17">Historical imagery ↗</button>
      <button class="ghost" data-ext="https://www.openstreetmap.org/#map=17/${site.lat}/${site.lon}">OpenStreetMap ↗</button></div>
    <p class="small muted">These open in a new tab (Google Street View, Esri World Imagery Wayback, OpenStreetMap).</p>
    <h4>Elevation</h4><div class="row"><label class="pill">Radius <select data-radius>${[250, 500, 1000, 3000].map(r => `<option value="${r}" ${site.radius === r ? 'selected' : ''}>${r < 1000 ? r + ' m' : r / 1000 + ' km'}</option>`).join('')}</select></label>
      <button class="primary" data-elev>Load elevation</button><button class="ghost" data-demo>Demo terrain</button></div>
    <div class="elev">${elev ? `<canvas class="contours" width="300" height="300" aria-label="Elevation contours; click two points for a cross-section"></canvas>
      <p class="small">${esc(elev.src)} · ${Math.round(elev.min)}–${Math.round(elev.max)} m · contours every ${elev.step} m. Click two points for a cross-section.</p>
      <canvas class="section" width="300" height="130" aria-label="Cross-section profile"></canvas><p class="small sectxt"></p>` : '<p class="small muted">Elevation comes from Open Topo Data (Mapzen terrain). Offline, use the demo terrain.</p>'}</div>`;
  if (elev) drawContours();
}
async function loadElevation(demo) {
  if (!site || demo) { site = { ...(site || {}), lat: site?.lat ?? 41.9, lon: site?.lon ?? 12.5, radius: site?.radius || 500, demo: true }; }
  const n = 10, r = site.radius, pts = [];
  const dLat = r / 110540, dLon = r / (111320 * Math.cos(site.lat * D2R));
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) pts.push([site.lat + dLat * (1 - 2 * j / (n - 1)), site.lon + dLon * (-1 + 2 * i / (n - 1))]);
  let z = null, src = '';
  if (!site.demo) {
    try {
      const url = 'https://api.opentopodata.org/v1/mapzen?locations=' + pts.map(p => p[0].toFixed(5) + ',' + p[1].toFixed(5)).join('|');
      const j = await (await fetch(url)).json();
      if (j.status !== 'OK') throw new Error(j.error || 'no data');
      z = j.results.map(x => x.elevation ?? 0); src = 'Open Topo Data · Mapzen';
    } catch (e) { toast('Elevation service unreachable here; showing the Open World demo terrain instead.', 3600); site.demo = true; }
  }
  if (site.demo) {
    const T = api.world.T || api.T, k = (T.size * 0.45) / r;
    z = pts.map((p, idx) => { const i = idx % n, j = Math.floor(idx / n); return heightAt((-1 + 2 * i / (n - 1)) * r * k, (-1 + 2 * j / (n - 1)) * r * k, T) * 6; });
    src = 'Open World demo terrain (×6)';
  }
  const grid = []; for (let j = 0; j < n; j++) grid.push(z.slice(j * n, j * n + n));
  const min = Math.min(...z), max = Math.max(...z), range = Math.max(1, max - min);
  const raw = range / 8, mag = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 5, 10].map(m => m * mag).find(s => s >= raw);
  elev = { n, r, grid, min, max, step, src, a: null, b: null };
  side();
  if (studio) studio.reset();
}
const sampleE = (gx, gy) => { // grid coords 0..n-1, bilinear
  const n = elev.n, x = Math.max(0, Math.min(n - 1.001, gx)), y = Math.max(0, Math.min(n - 1.001, gy));
  const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, g = elev.grid;
  return g[j][i] * (1 - fx) * (1 - fy) + g[j][i + 1] * fx * (1 - fy) + g[j + 1][i] * (1 - fx) * fy + g[j + 1][i + 1] * fx * fy;
};
function contourSegs(step, res = 60) {
  // marching squares on a resampled grid; returns [[x0,y0,x1,y1,level]] in grid units 0..n-1
  const n = elev.n, s = (n - 1) / (res - 1), v = [];
  for (let j = 0; j < res; j++) { v.push([]); for (let i = 0; i < res; i++) v[j].push(sampleE(i * s, j * s)); }
  const segs = [];
  for (let L = Math.ceil(elev.min / step) * step; L <= elev.max; L += step) {
    for (let j = 0; j < res - 1; j++) for (let i = 0; i < res - 1; i++) {
      const a = v[j][i], b = v[j][i + 1], c = v[j + 1][i + 1], d = v[j + 1][i];
      const e = [];
      const cut = (p, q, x0, y0, x1, y1) => { if ((p < L) !== (q < L)) { const t = (L - p) / (q - p); e.push([(x0 + (x1 - x0) * t) * s, (y0 + (y1 - y0) * t) * s]); } };
      cut(a, b, i, j, i + 1, j); cut(b, c, i + 1, j, i + 1, j + 1); cut(d, c, i, j + 1, i + 1, j + 1); cut(a, d, i, j, i, j + 1);
      if (e.length >= 2) segs.push([...e[0], ...e[1], L]);
      if (e.length === 4) segs.push([...e[2], ...e[3], L]);
    }
  }
  return segs;
}
function drawContours() {
  const cv = $('.contours'), g = cv.getContext('2d'), W2 = cv.width, n = elev.n, k = W2 / (n - 1);
  const img = g.createImageData(W2, W2);
  for (let y = 0; y < W2; y++) for (let x = 0; x < W2; x++) {
    const t = (sampleE(x / k, y / k) - elev.min) / Math.max(1, elev.max - elev.min);
    const o = (y * W2 + x) * 4;
    img.data[o] = 120 + 120 * t; img.data[o + 1] = 170 + 40 * (1 - Math.abs(t - 0.4)); img.data[o + 2] = 110 + 60 * t; img.data[o + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  for (const [x0, y0, x1, y1, L] of contourSegs(elev.step)) {
    g.strokeStyle = L % (elev.step * 5) === 0 ? '#3b2f22' : 'rgba(59,47,34,.55)'; g.lineWidth = L % (elev.step * 5) === 0 ? 1.6 : 0.8;
    g.beginPath(); g.moveTo(x0 * k, y0 * k); g.lineTo(x1 * k, y1 * k); g.stroke();
  }
  g.fillStyle = '#d0453a'; g.beginPath(); g.arc(W2 / 2, W2 / 2, 4, 0, 7); g.fill();
  if (elev.a) { g.strokeStyle = '#1e5bc6'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(elev.a[0], elev.a[1]); g.lineTo(...(elev.b || elev.a)); g.stroke(); g.fillStyle = '#1e5bc6'; g.font = '700 13px system-ui'; g.fillText('A', elev.a[0] + 4, elev.a[1] - 4); if (elev.b) g.fillText('B', elev.b[0] + 4, elev.b[1] - 4); }
  cv.onclick = e => {
    const r = cv.getBoundingClientRect(), p = [(e.clientX - r.left) * W2 / r.width, (e.clientY - r.top) * W2 / r.height];
    if (!elev.a || elev.b) { elev.a = p; elev.b = null; } else { elev.b = p; drawSection(); }
    drawContours();
  };
}
function drawSection() {
  const cv = $('.section'), g = cv.getContext('2d'), W2 = $('.contours').width, n = elev.n, k = W2 / (n - 1);
  const N = 80, prof = [];
  for (let i = 0; i <= N; i++) { const t = i / N; prof.push(sampleE((elev.a[0] + (elev.b[0] - elev.a[0]) * t) / k, (elev.a[1] + (elev.b[1] - elev.a[1]) * t) / k)); }
  const lenM = Math.hypot(elev.b[0] - elev.a[0], elev.b[1] - elev.a[1]) / W2 * 2 * elev.r;
  const lo = Math.min(...prof), hi = Math.max(...prof), pad = Math.max(2, (hi - lo) * 0.15);
  g.clearRect(0, 0, cv.width, cv.height); g.fillStyle = '#f7f3ea'; g.fillRect(0, 0, cv.width, cv.height);
  const px = i => 30 + (i / N) * (cv.width - 40), py = z => cv.height - 18 - ((z - lo + pad) / (hi - lo + 2 * pad)) * (cv.height - 30);
  g.beginPath(); g.moveTo(px(0), cv.height - 18); prof.forEach((z, i) => g.lineTo(px(i), py(z))); g.lineTo(px(N), cv.height - 18); g.closePath();
  g.fillStyle = '#b9d59b'; g.fill(); g.strokeStyle = '#3b6b2a'; g.lineWidth = 2; g.stroke();
  g.fillStyle = '#4a443c'; g.font = '11px system-ui';
  g.fillText(`${Math.round(hi)} m`, 2, py(hi) + 4); g.fillText(`${Math.round(lo)} m`, 2, py(lo) + 4); g.fillText('A', px(0) - 4, cv.height - 4); g.fillText(`B · ${Math.round(lenM)} m`, px(N) - 50, cv.height - 4);
  let maxS = 0; for (let i = 1; i <= N; i++) maxS = Math.max(maxS, Math.abs(prof[i] - prof[i - 1]) / (lenM / N));
  $('.sectxt').textContent = `Section A–B: ${Math.round(lenM)} m long, rises ${Math.round(hi - lo)} m, steepest slope ${(maxS * 100).toFixed(1)} %.`;
}

// ------------------------------------------------------------------- 2+3 studio: building, solar, height & scale
function sunPos(date, lat, lon) {
  const d = date.getTime() / 86400000 - 10957.5;               // days since J2000
  const g = (357.529 + 0.98560028 * d) * D2R, q = 280.459 + 0.98564736 * d;
  const L = (q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * D2R, e = (23.439 - 0.00000036 * d) * D2R;
  const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L)), dec = Math.asin(Math.sin(e) * Math.sin(L));
  const gmst = ((18.697374558 + 24.06570982441908 * d) % 24 + 24) % 24;
  const H = (gmst * 15 + lon) * D2R - ra, la = lat * D2R;
  const alt = Math.asin(Math.sin(la) * Math.sin(dec) + Math.cos(la) * Math.cos(dec) * Math.cos(H));
  const az = Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(la) - Math.tan(dec) * Math.cos(la)) + Math.PI;
  return { alt, az };   // az from north, clockwise
}
const area = p => Math.abs(p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0)) / 2;
const perim = p => p.reduce((s, a, i) => s + Math.hypot(...[0, 1].map(k => p[(i + 1) % p.length][k] - a[k])), 0);

function openStudio() {
  if (!studio) studio = makeStudio();
  studio.on = true; studio.reset(); resize();
}
function makeStudio() {
  const sc = new THREE.Scene(); sc.background = new THREE.Color('#dfeaf2');
  const cam2 = new THREE.PerspectiveCamera(45, 1, 0.5, 20000);
  sc.add(new THREE.HemisphereLight('#ffffff', '#8a8a7a', 1.0));
  const sun = new THREE.DirectionalLight('#fff6e0', 2.2); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sc.add(sun, sun.target);
  const groups = { ground: new THREE.Group(), parcel: new THREE.Group(), build: new THREE.Group(), osm: new THREE.Group(), props: new THREE.Group(), ruler: new THREE.Group() };
  Object.values(groups).forEach(g => sc.add(g));
  const S2 = { on: false, scene: sc, cam: cam2, sun, groups, tool: 'parcel', parcel: [], closed: false, floors: 4, fh: 3.2, setback: 3, ruler: [], props: [], osm: [],
    date: new Date().toISOString().slice(0, 10), hour: 12, orbit: { yaw: 0.7, pitch: 0.75, dist: 420, tx: 0, tz: 0 }, metrics: {} };
  const ray = new THREE.Raycaster();
  const hAt = (x, z) => { if (!elev) return 0; const n = elev.n; return sampleE((x / elev.r + 1) / 2 * (n - 1), (z / elev.r + 1) / 2 * (n - 1)) - elev.min; };
  const groundHit = e => {
    const r = R.domElement.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), cam2);
    const h = ray.intersectObjects([...groups.ground.children, ...groups.build.children, ...groups.osm.children], false)[0];
    return h ? h.point : null;
  };
  const line = (pts, col, w = 1) => { const g = new THREE.BufferGeometry().setFromPoints(pts.map(p => new THREE.Vector3(p[0], p[1], p[2]))); return new THREE.Line(g, new THREE.LineBasicMaterial({ color: col, linewidth: w })); };
  S2.reset = () => {
    Object.values(groups).forEach(g => g.clear());
    S2.parcel = []; S2.closed = false; S2.ruler = []; S2.osm = []; S2.metrics = {};
    const r = elev?.r || site?.radius || 500, n = 64;
    const geo = new THREE.PlaneGeometry(2 * r, 2 * r, n, n); geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setY(i, hAt(pos.getX(i), pos.getZ(i)));
    geo.computeVertexNormals();
    const gm = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: '#b9d59b', flatShading: false })); gm.receiveShadow = true; groups.ground.add(gm);
    if (elev) for (const [x0, y0, x1, y1] of contourSegs(elev.step, 40)) {
      const k = 2 * r / (elev.n - 1), p0 = [x0 * k - r, 0, y0 * k - r], p1 = [x1 * k - r, 0, y1 * k - r];
      p0[1] = hAt(p0[0], p0[2]) + 0.4; p1[1] = hAt(p1[0], p1[2]) + 0.4; groups.ground.add(line([p0, p1], '#6b5a3a'));
    }
    const person = buildKit(W.kits, 'person', '#d0453a'); person.scale.setScalar(1.75 / 2.0); person.position.set(6, hAt(6, 6), 6); person.traverse(m => { m.castShadow = true; }); groups.props.add(person);
    S2.orbit.dist = r * 0.9;
    S2.sunUpdate();
  };
  S2.sunUpdate = () => {
    const [y, m, d] = S2.date.split('-').map(Number);
    const utcH = S2.hour - (site?.lon || 0) / 15;
    const date = new Date(Date.UTC(y, m - 1, d, 0, 0, 0) + utcH * 3600000);
    const p = sunPos(date, site?.lat ?? 41.9, site?.lon ?? 12.5);
    S2.solar = p;
    const R2 = 2000;
    S2.sun.position.set(Math.cos(p.alt) * Math.sin(p.az) * R2, Math.max(0.02, Math.sin(p.alt)) * R2, -Math.cos(p.alt) * Math.cos(p.az) * R2);
    S2.sun.intensity = p.alt > 0 ? 2.2 : 0.15;
    const r = elev?.r || site?.radius || 500;
    Object.assign(S2.sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 10, far: 5000 }); S2.sun.shadow.camera.updateProjectionMatrix();
    // day length: scan the day in 5-minute steps
    let rise = null, set = null;
    for (let t = 0; t <= 24 * 60; t += 5) {
      const q = sunPos(new Date(Date.UTC(y, m - 1, d) + (t / 60 - (site?.lon || 0) / 15) * 3600000), site?.lat ?? 41.9, site?.lon ?? 12.5);
      if (q.alt > -0.0145 && rise === null) rise = t; if (q.alt > -0.0145) set = t;
    }
    S2.day = { rise, set };
  };
  S2.tick = () => {
    const o = S2.orbit;
    cam2.position.set(o.tx + Math.sin(o.yaw) * Math.cos(o.pitch) * o.dist, Math.sin(o.pitch) * o.dist + hAt(o.tx, o.tz), o.tz + Math.cos(o.yaw) * Math.cos(o.pitch) * o.dist);
    cam2.lookAt(o.tx, hAt(o.tx, o.tz), o.tz);
  };
  S2.down = () => {};
  S2.move = (e, drag) => {
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y, o = S2.orbit;
    if (e.shiftKey || e.buttons === 2) { const k = o.dist / 600; o.tx -= (Math.cos(o.yaw) * dx - Math.sin(o.yaw) * dy) * k; o.tz -= (-Math.sin(o.yaw) * dx - Math.cos(o.yaw) * dy) * k * -1; }
    else { o.yaw -= dx * 0.006; o.pitch = Math.max(0.08, Math.min(1.5, o.pitch + dy * 0.005)); }
  };
  S2.wheel = e => { S2.orbit.dist = Math.max(8, Math.min(6000, S2.orbit.dist * (1 + Math.sign(e.deltaY) * 0.1))); };
  S2.up = (e, drag) => {
    if (drag && drag.moved > 5) return;
    const p = groundHit(e); if (!p) return;
    if (S2.tool === 'parcel' && !S2.closed) { S2.parcel.push([p.x, p.z]); drawParcel(); }
    if (S2.tool === 'ruler') { S2.ruler.push([p.x, p.y, p.z]); if (S2.ruler.length > 2) S2.ruler = [S2.ruler[2]]; drawRuler(); }
    if (S2.tool === 'place') placeProp(p);
    if (S2.tool === 'inspect') inspect(e);
    studioTab($('.sb'));
  };
  const drawParcel = () => {
    groups.parcel.clear();
    const pts = S2.parcel.map(([x, z]) => [x, hAt(x, z) + 0.5, z]);
    if (pts.length) groups.parcel.add(line(S2.closed ? [...pts, pts[0]] : pts, '#d0453a'));
    pts.forEach(p => { const m = new THREE.Mesh(new THREE.SphereGeometry(Math.max(0.6, S2.orbit.dist / 250), 10, 8), new THREE.MeshBasicMaterial({ color: '#d0453a' })); m.position.set(...p); groups.parcel.add(m); });
    S2.metrics.parcel = S2.closed ? area(S2.parcel) : 0;
  };
  const footprint = () => {
    const c = S2.parcel.reduce((s, p) => [s[0] + p[0] / S2.parcel.length, s[1] + p[1] / S2.parcel.length], [0, 0]);
    const rad = Math.sqrt(area(S2.parcel) / Math.PI), f = Math.max(0.05, 1 - S2.setback / Math.max(1, rad));
    return S2.parcel.map(p => [c[0] + (p[0] - c[0]) * f, c[1] + (p[1] - c[1]) * f]);
  };
  const drawBuilding = () => {
    groups.build.clear();
    if (!S2.closed || S2.parcel.length < 3) return;
    const fp = footprint();
    const base = Math.min(...fp.map(p => hAt(p[0], p[1])));
    const shape = new THREE.Shape(fp.map(p => new THREE.Vector2(p[0], -p[1])));
    const H = S2.floors * S2.fh;
    const geo = new THREE.ExtrudeGeometry(shape, { depth: H, bevelEnabled: false }); geo.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: '#f4f1ea' })); m.position.y = base; m.castShadow = m.receiveShadow = true; groups.build.add(m);
    for (let f = 1; f < S2.floors; f++) groups.build.add(line([...fp, fp[0]].map(p => [p[0], base + f * S2.fh, p[1]]), '#b9b2a4'));
    S2.metrics = { ...S2.metrics, footprint: area(fp), height: H, gfa: area(fp) * S2.floors, roof: area(fp), fp };
  };
  const drawRuler = () => {
    groups.ruler.clear();
    if (!S2.ruler.length) return;
    groups.ruler.add(line(S2.ruler.map(p => [p[0], p[1] + 0.3, p[2]]), '#1e5bc6'));
    S2.ruler.forEach(p => { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 3), new THREE.MeshBasicMaterial({ color: '#1e5bc6' })); m.position.set(p[0], p[1] + 1.5, p[2]); groups.ruler.add(m); });
  };
  const placeProp = p => {
    const kind = S2.placeKind || 'house';
    if (kind === 'glb' && S2.glb) { const o = S2.glb.clone(); o.position.copy(p); groups.props.add(o); S2.props.push({ kind: S2.glbName, x: p.x, z: p.z, size: S2.glbSize }); return; }
    const g = buildKit(W.kits, kind, '#d9a679'); g.position.copy(p); g.traverse(m => { m.castShadow = true; }); groups.props.add(g);
    const sz = new THREE.Box3().setFromObject(g).getSize(new THREE.Vector3());
    S2.props.push({ kind, x: p.x, z: p.z, size: [sz.x, sz.y, sz.z] });
  };
  const inspect = e => {
    const r = R.domElement.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), cam2);
    const h = ray.intersectObjects([...groups.osm.children, ...groups.build.children, ...groups.props.children], true)[0];
    if (!h) { S2.inspected = null; return; }
    let o = h.object; while (o.parent && !o.userData.h && o.parent !== sc && !Object.values(groups).includes(o.parent)) o = o.parent;
    const b = new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3());
    S2.inspected = { h: o.userData.h ?? b.y, est: o.userData.est, w: b.x, d: b.z, name: o.userData.name };
  };
  S2.button = t => {
    if (t.dataset.tool) { S2.tool = t.dataset.tool; }
    if (t.matches('[data-close]') && S2.parcel.length >= 3) { S2.closed = true; drawParcel(); drawBuilding(); }
    if (t.matches('[data-undo]')) { S2.parcel.pop(); S2.closed = false; drawParcel(); groups.build.clear(); }
    if (t.matches('[data-clearparcel]')) { S2.parcel = []; S2.closed = false; drawParcel(); groups.build.clear(); }
    if (t.matches('[data-osm]')) loadOSM();
    if (t.matches('[data-top]')) { S2.orbit.pitch = 1.5; S2.orbit.yaw = 0; }
    studioTab($('.sb'));
  };
  S2.input = (t, type) => {
    // typed fields update live on 'input' and keep focus; selects and files act on 'change'
    const live = t.matches('input[type=number], input[type=range], input[type=date]');
    if (live === (type === 'change')) return;
    if (t.matches('[data-floors]')) S2.floors = Math.max(1, +t.value || 1);
    if (t.matches('[data-fh]')) S2.fh = Math.max(2.2, +t.value || 3);
    if (t.matches('[data-setback]')) S2.setback = Math.max(0, +t.value || 0);
    if (t.matches('[data-date]')) S2.date = t.value || S2.date;
    if (t.matches('[data-hour]')) S2.hour = +t.value;
    if (t.matches('[data-kind]')) S2.placeKind = t.value;
    if (t.matches('[data-glb]') && t.files[0]) {
      const f = t.files[0];
      new GLTFLoader().load(URL.createObjectURL(f), g => {
        S2.glb = g.scene; S2.glbName = f.name; const sz = new THREE.Box3().setFromObject(g.scene).getSize(new THREE.Vector3()); S2.glbSize = [sz.x, sz.y, sz.z];
        S2.placeKind = 'glb'; S2.tool = 'place'; toast(`${f.name}: ${sz.x.toFixed(1)} × ${sz.z.toFixed(1)} m, ${sz.y.toFixed(1)} m high (1 unit = 1 m). Click the ground to place it.`, 4500); studioTab($('.sb'));
      }, undefined, () => toast('Could not read that glTF file.'));
    }
    if (t.matches('[data-floors], [data-fh], [data-setback]')) drawBuilding();
    if (t.matches('[data-date], [data-hour]')) S2.sunUpdate();
    if (live) { const el = $('.sunread'); if (el) el.innerHTML = sunText(); const mt = $('.metrics'); if (mt) mt.innerHTML = metricsRows(); return; }
    studioTab($('.sb'));
  };
  async function loadOSM() {
    if (!site || site.demo) { toast('Choose a real site on the globe first (the demo terrain has no buildings).'); return; }
    const r = elev?.r || site.radius, dLat = r / 110540, dLon = r / (111320 * Math.cos(site.lat * D2R));
    const q = `[out:json][timeout:25];way["building"](${site.lat - dLat},${site.lon - dLon},${site.lat + dLat},${site.lon + dLon});out geom 600;`;
    try {
      toast('Loading OpenStreetMap buildings…');
      const j = await (await fetch('https://overpass-api.de/api/interpreter', { method: 'POST', body: 'data=' + encodeURIComponent(q), headers: { 'Content-Type': 'application/x-www-form-urlencoded' } })).json();
      groups.osm.clear(); S2.osm = [];
      for (const w of j.elements || []) {
        if (!w.geometry || w.geometry.length < 4) continue;
        const pts = w.geometry.map(g => [(g.lon - site.lon) * 111320 * Math.cos(site.lat * D2R), -(g.lat - site.lat) * 110540]);
        const tg = w.tags || {};
        const hm = parseFloat(tg.height), lv = parseFloat(tg['building:levels']);
        const H = hm || (lv ? lv * 3 : 9), est = !hm;
        const base = Math.min(...pts.map(p => hAt(p[0], p[1])));
        const geo = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(p => new THREE.Vector2(p[0], -p[1]))), { depth: H, bevelEnabled: false }); geo.rotateX(-Math.PI / 2);
        const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: est ? '#d6d0c4' : '#c9b8a0' })); m.position.y = base; m.castShadow = m.receiveShadow = true;
        m.userData = { h: H, est, name: tg.name || tg.building }; groups.osm.add(m);
        S2.osm.push({ pts, h: H, est, ll: w.geometry.map(g => [g.lon, g.lat]) });
      }
      toast(`${S2.osm.length} buildings from OpenStreetMap (© OpenStreetMap contributors). Pale ones have estimated heights.`, 4500);
    } catch { toast('OpenStreetMap (Overpass) is unreachable from here.', 3500); }
  }
  return S2;
}
function sunText() {
  const p = studio.solar, alt = p.alt / D2R, az = p.az / D2R;
  const fmt = t => (t === null ? '—' : `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`);
  const H = studio.metrics.height;
  return `Sun: altitude <b>${alt.toFixed(1)}°</b>, azimuth <b>${az.toFixed(0)}°</b> (from north). Sunrise ${fmt(studio.day.rise)}, sunset ${fmt(studio.day.set)} (solar time).
    ${H && alt > 0 ? `Shadow of the building: <b>${(H / Math.tan(p.alt)).toFixed(1)} m</b>.` : alt <= 0 ? 'The sun is below the horizon.' : ''}`;
}
function metricsRows() {
  const m = studio.metrics, S2 = studio, r1 = x => (x ? x.toFixed(1) : '—');
  const pa = S2.closed ? area(S2.parcel) : 0;
  return `<tr><th>Parcel</th><td>${r1(pa)} m² · perimeter ${S2.closed ? perim(S2.parcel).toFixed(1) : '—'} m</td></tr>
      <tr><th>Footprint</th><td>${r1(m.footprint)} m² · coverage ${pa && m.footprint ? (100 * m.footprint / pa).toFixed(0) + ' %' : '—'}</td></tr>
      <tr><th>Height</th><td>${r1(m.height)} m (${S2.floors} × ${S2.fh} m)</td></tr>
      <tr><th>Floor area</th><td>${r1(m.gfa)} m² · FAR ${pa && m.gfa ? (m.gfa / pa).toFixed(2) : '—'}</td></tr>
      <tr><th>Roof solar</th><td>${m.roof ? `${(m.roof * 0.7 * 0.2).toFixed(1)} kWp (rough: 70 % of roof × 0.2 kWp/m²)` : '—'}</td></tr>`;
}
function studioTab(sb) {
  if (!studio) { sb.innerHTML = '<p>Open the Site studio view above.</p>'; return; }
  const S2 = studio;
  const rl = S2.ruler.length === 2 ? (() => { const [a, b] = S2.ruler; const hz = Math.hypot(b[0] - a[0], b[2] - a[2]); return `Ruler: <b>${hz.toFixed(1)} m</b> horizontal, ${Math.hypot(hz, b[1] - a[1]).toFixed(1)} m along the ground, height difference <b>${(b[1] - a[1]).toFixed(1)} m</b> (slope ${(100 * (b[1] - a[1]) / Math.max(0.01, hz)).toFixed(1)} %).`; })() : '';
  sb.innerHTML = `<div data-studio>
    <p class="small muted">${site?.demo ? 'Open World demo terrain' : `Site ${site.lat.toFixed(4)}, ${site.lon.toFixed(4)}`} · ${elev ? 'terrain from elevation' : 'flat ground (load elevation in Site & terrain)'} · 1 unit = 1 m · a 1.75 m figure stands near the centre for scale.</p>
    <div class="seg" role="group" aria-label="Tool">${[['parcel', '📐 Parcel'], ['ruler', '📏 Ruler'], ['place', '🏢 Place model'], ['inspect', '🔍 Inspect height']].map(([k, l]) => `<button data-tool="${k}" aria-pressed="${S2.tool === k}">${l}</button>`).join('')}</div>
    ${S2.tool === 'parcel' ? `<p class="small">Click the ground to draw the parcel, then close it.</p><div class="row"><button class="primary" data-close ${S2.parcel.length < 3 || S2.closed ? 'disabled' : ''}>Close parcel (${S2.parcel.length} points)</button><button class="ghost" data-undo>Undo</button><button class="ghost" data-clearparcel>Clear</button></div>` : ''}
    ${S2.tool === 'place' ? `<div class="row"><label class="pill">Model <select data-kind>${['house', 'building', 'tree', 'bus', 'person', 'streetlamp', 'windmill'].map(k => `<option ${S2.placeKind === k ? 'selected' : ''}>${k}</option>`).join('')}${S2.glb ? `<option value="glb" selected>${esc(S2.glbName)}</option>` : ''}</select></label>
      <label class="pill">Your .glb <input type="file" accept=".glb,.gltf" data-glb></label></div>
      ${S2.props.length ? `<p class="small">${S2.props.slice(-3).map(p => `${esc(p.kind)}: ${p.size.map(v => v.toFixed(1)).join(' × ')} m`).join('<br>')}</p>` : ''}` : ''}
    ${S2.tool === 'inspect' ? `<p class="small">${S2.inspected ? `Height <b>${S2.inspected.h.toFixed(1)} m</b>${S2.inspected.est ? ' (estimated from levels or a default)' : ''}, footprint ${S2.inspected.w.toFixed(1)} × ${S2.inspected.d.toFixed(1)} m${S2.inspected.name ? ' · ' + esc(S2.inspected.name) : ''}` : 'Click a building or model.'}</p>` : ''}
    ${rl ? `<p class="small">${rl}</p>` : ''}
    <h4>Building</h4><div class="row"><label class="pill">Floors <input type="number" min="1" max="80" value="${S2.floors}" data-floors></label><label class="pill">Floor height <input type="number" step="0.1" min="2.2" max="6" value="${S2.fh}" data-fh> m</label>
      <label class="pill">Setback <input type="number" min="0" max="30" value="${S2.setback}" data-setback> m</label></div>
    <table class="metrics">${metricsRows()}</table>
    <h4>Sun</h4><div class="row"><label class="pill">Date <input type="date" value="${S2.date}" data-date></label><label class="pill">Solar time <input type="range" min="0" max="24" step="0.25" value="${S2.hour}" data-hour></label></div>
    <p class="small sunread">${sunText()}</p>
    <h4>3D buildings</h4><div class="row"><button class="ghost" data-osm>Load OpenStreetMap buildings</button><button class="ghost" data-top>Top view</button></div></div>`;
}

// ------------------------------------------------------------------------------------- 4 export
function exportTab(sb) {
  sb.innerHTML = `<h4>World map</h4><div class="row"><button class="primary" data-exp="map-png">PNG (4096 × 2048)</button><button class="ghost" data-exp="map-png-clean">PNG, no labels or grid</button>
    <button class="ghost" data-exp="map-geojson">GeoJSON</button><button class="ghost" data-exp="map-svg">SVG</button></div>
    <h4>Site diagrams and masterplans</h4><p class="small muted">Top-down, at a set scale, with north arrow and scale bar; layers: terrain contours, parcel, building, OpenStreetMap buildings, ruler. Open the DXF in CAD, the PNG in Photoshop.</p>
    <div class="row"><button class="primary" data-exp="site-png" ${studio ? '' : 'disabled'}>Base image PNG</button><button class="ghost" data-exp="site-dxf" ${studio ? '' : 'disabled'}>DXF (CAD)</button>
    <button class="ghost" data-exp="site-svg" ${studio ? '' : 'disabled'}>SVG layers</button><button class="ghost" data-exp="site-geojson" ${studio && site && !site.demo ? '' : 'disabled'}>GeoJSON</button></div>
    ${studio ? '' : '<p class="small muted">Open the Site studio first.</p>'}`;
}
function siteLayers() {
  const r = elev?.r || site?.radius || 500, L = {};
  if (elev) { const k = 2 * r / (elev.n - 1); L.CONTOURS = contourSegs(elev.step, 50).map(([x0, y0, x1, y1, z]) => ({ pts: [[x0 * k - r, y0 * k - r], [x1 * k - r, y1 * k - r]], z })); }
  if (studio.closed) L.PARCEL = [{ pts: studio.parcel, closed: true }];
  if (studio.metrics.fp) L.BUILDING = [{ pts: studio.metrics.fp, closed: true, h: studio.metrics.height }];
  if (studio.osm.length) L.OSM_BUILDINGS = studio.osm.map(b => ({ pts: b.pts, closed: true, h: b.h }));
  if (studio.ruler.length === 2) L.RULER = [{ pts: studio.ruler.map(p => [p[0], p[2]]) }];
  return { r, L };
}
function doExport(kind) {
  const s = st(), title = (s.title || 'map').replace(/[^\w-]+/g, '_');
  if (kind.startsWith('map-png')) {
    const c = document.createElement('canvas'); c.width = TW; c.height = TH;
    paint(c.getContext('2d'), kind === 'map-png-clean' ? { nolabels: 1, nogrid: 1 } : {});
    c.toBlob(b => dl(title + '.png', b));
  }
  if (kind === 'map-geojson') {
    const fc = { type: 'FeatureCollection', name: s.title, features: C.countries.filter(c => isOn(c.cc)).map(c => ({ type: 'Feature', properties: { iso_a2: c.cc, name: nameOf(c.cc), fill: colOf(c.cc) },
      geometry: c.rings.length ? { type: 'MultiPolygon', coordinates: c.rings.filter(r => !r.h).map(r => [r.p.reduce((a, v, i) => (i % 2 ? a[a.length - 1].push(v) : a.push([v]), a), [])]) } : { type: 'Point', coordinates: c.c } })) };
    dl(title + '.geojson', new Blob([JSON.stringify(fc)], { type: 'application/geo+json' }));
  }
  if (kind === 'map-svg') {
    const sx = lon => ((lon + 180) * 2).toFixed(1), sy = lat => ((90 - lat) * 2).toFixed(1);
    const body = C.countries.filter(c => c.rings.length).map(c => `<path data-iso="${c.cc}" fill="${isOn(c.cc) ? colOf(c.cc) : '#eeeae1'}" fill-rule="evenodd" stroke="#fff" stroke-width=".3" d="${c.rings.map(r => 'M' + r.p.reduce((a, v, i) => a + (i % 2 ? sy(v) + ' ' : sx(v) + ','), '').trim().replace(/ /g, 'L') + 'Z').join('')}"><title>${esc(nameOf(c.cc))}</title></path>`).join('');
    dl(title + '.svg', new Blob([`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 720 360"><rect width="720" height="360" fill="${s.ocean}"/>${body}</svg>`], { type: 'image/svg+xml' }));
  }
  if (!studio) return;
  if (kind === 'site-png') {
    const { r } = siteLayers(), N = 2048;
    const oc = new THREE.OrthographicCamera(-r, r, r, -r, 1, 20000); oc.position.set(0, 5000, 0); oc.up.set(0, 0, -1); oc.lookAt(0, 0, 0);
    const keep = R.getSize(new THREE.Vector2()); const bg = studio.scene.background;
    R.setSize(N, N, false); studio.scene.background = new THREE.Color('#ffffff'); studio.groups.ruler.visible = false;
    R.render(studio.scene, oc);
    const c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'); g.drawImage(R.domElement, 0, 0);
    studio.scene.background = bg; studio.groups.ruler.visible = true; R.setSize(keep.x, keep.y, false);
    // north arrow + scale bar
    const m = N / (2 * r), bar = [10, 20, 50, 100, 200, 500, 1000].find(b => b * m > N / 6) || 1000;
    g.fillStyle = '#111'; g.fillRect(60, N - 80, bar * m, 12); g.font = '700 34px system-ui'; g.fillText(`${bar} m`, 60, N - 96);
    g.beginPath(); g.moveTo(N - 90, 60); g.lineTo(N - 120, 150); g.lineTo(N - 90, 125); g.lineTo(N - 60, 150); g.closePath(); g.fill(); g.fillText('N', N - 102, 190);
    c.toBlob(b => dl(`site_${(site?.lat ?? 0).toFixed(4)}_${(site?.lon ?? 0).toFixed(4)}.png`, b));
  }
  if (kind === 'site-dxf') {
    const { L } = siteLayers();
    let o = '0\nSECTION\n2\nHEADER\n9\n$ACADVER\n1\nAC1009\n9\n$INSUNITS\n70\n6\n0\nENDSEC\n0\nSECTION\n2\nENTITIES\n';
    for (const [layer, items] of Object.entries(L)) for (const it of items) {
      const z = it.z ?? 0;
      o += `0\nPOLYLINE\n8\n${layer}\n66\n1\n70\n${it.closed ? 1 : 0}\n`;
      for (const [x, y] of it.pts) o += `0\nVERTEX\n8\n${layer}\n10\n${x.toFixed(3)}\n20\n${(-y).toFixed(3)}\n30\n${(+z).toFixed(3)}\n`;
      o += '0\nSEQEND\n';
      if (it.h) { const c = it.pts.reduce((s2, p) => [s2[0] + p[0] / it.pts.length, s2[1] + p[1] / it.pts.length], [0, 0]); o += `0\nTEXT\n8\n${layer}_LABEL\n10\n${c[0].toFixed(2)}\n20\n${(-c[1]).toFixed(2)}\n40\n2.5\n1\nH ${it.h.toFixed(1)} m\n`; }
    }
    o += '0\nENDSEC\n0\nEOF\n';
    dl('site.dxf', new Blob([o], { type: 'application/dxf' }));
  }
  if (kind === 'site-svg') {
    const { r, L } = siteLayers(), col = { CONTOURS: '#8a7a5a', PARCEL: '#d0453a', BUILDING: '#1d1b19', OSM_BUILDINGS: '#7a7468', RULER: '#1e5bc6' };
    const body = Object.entries(L).map(([k, items]) => `<g id="${k}" fill="none" stroke="${col[k]}" stroke-width="${k === 'CONTOURS' ? 0.6 : 1.5}">${items.map(it => `<${it.closed ? 'polygon' : 'polyline'} points="${it.pts.map(p => p.map(v => v.toFixed(2)).join(',')).join(' ')}"/>`).join('')}</g>`).join('');
    dl('site.svg', new Blob([`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-r} ${-r} ${2 * r} ${2 * r}"><rect x="${-r}" y="${-r}" width="${2 * r}" height="${2 * r}" fill="#fff"/>${body}</svg>`], { type: 'image/svg+xml' }));
  }
  if (kind === 'site-geojson' && site && !site.demo) {
    const toLL = ([x, z]) => [+(site.lon + x / (111320 * Math.cos(site.lat * D2R))).toFixed(7), +(site.lat - z / 110540).toFixed(7)];
    const { L } = siteLayers(), feats = [];
    for (const [k, items] of Object.entries(L)) for (const it of items) {
      const c = it.pts.map(toLL);
      feats.push({ type: 'Feature', properties: { layer: k, ...(it.h ? { height_m: it.h } : {}), ...(it.z !== undefined ? { elevation_m: it.z } : {}) },
        geometry: it.closed ? { type: 'Polygon', coordinates: [[...c, c[0]]] } : { type: 'LineString', coordinates: c } });
    }
    dl('site.geojson', new Blob([JSON.stringify({ type: 'FeatureCollection', features: feats })], { type: 'application/geo+json' }));
  }
}

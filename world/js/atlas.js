// Atlas: "My world map". A 3D Earth in the centre (the Blender-built earth.glb when present, else
// a Three.js sphere) that always stays upright: drag sideways to turn it east-west, up and down
// to tilt it north-south, with eased, inertial movement. 198 flags along the bottom, rendered as
// small 3D cloth flags (flags3d.js), light up in their map colour whenever a country joins the
// map (live, also from Bingo). Tabs: Country, Map (customise) and Find me (coordinates you can
// copy, your own location, surrounding context and elevation).
import * as THREE from '../vendor/three.bundle.js';
import { GLTFLoader } from '../vendor/three.bundle.js';
import { S, W, save, speak, toast, esc, announce } from './state.js';
import { heightAt } from './terrain.js';
import * as FL from './flags3d.js';
import * as MI from './milan.js';

let api, C = null, byCC = {}, root = null, R, scene, cam, globe, earth, tex, map, mctx, pin, raf = 0;
const TW = 4096, TH = 2048, D2R = Math.PI / 180;
const START = { IT: 'start', GB: 'start', FR: 'start', DE: 'start' };
const st = () => (S.atlas ||= { on: { ...START }, colors: {}, title: 'My world map', labels: true, grid: true, ocean: '#a9d6ef', fresh: [] });
const $ = (s, r = root) => r.querySelector(s);
let names = null, sel = null, site = null, elev = null, tab = 'country';

const nameOf = cc => { try { return names.of(cc) || byCC[cc]?.name || cc; } catch { return byCC[cc]?.name || cc; } };
const colOf = cc => st().colors[cc] || C.palette[byCC[cc].col];
const isOn = cc => !!st().on[cc];

export function init(a) {
  api = a;
  document.querySelector('#tools').insertAdjacentHTML('afterbegin', '<button data-p="atlas" title="Atlas: 3D Earth, 198 flags, coordinates">Atlas</button>');
  document.querySelector('#tools').addEventListener('click', e => { if (e.target.closest('[data-p=atlas]')) open(); });
}
export function onLang() { if (root && !root.hidden) { names = new Intl.DisplayNames([S.lang], { type: 'region' }); paint(); drawFlags(); side(); } }
export const isOpen = () => !!root && !root.hidden;

/** Add countries to the map from anywhere in the game (Bingo, activities). Flags update live. */
export function addCountries(ccs, why = 'game') {
  const s = st(); const added = [];
  for (const cc of ccs) if (!s.on[cc]) { s.on[cc] = why; s.fresh.push(cc); added.push(cc); }
  if (!added.length) return;
  save();
  const nm = added.map(cc => (names ? nameOf(cc) : cc));
  toast(`Added to your Atlas: ${nm.length > 4 ? `${nm.slice(0, 3).join(', ')} and ${nm.length - 3} more` : nm.join(', ')}`);
  if (isOpen()) { paint(); drawFlags(added); }
}

// ------------------------------------------------------------------------------------- open/close
async function open() {
  if (!api.world.atlas) { toast('Run worldsmith atlas to add country data.'); return; }
  if (!C) {
    C = await (await fetch(`${W.base}data/countries.json`)).json();
    for (const c of C.countries) { byCC[c.cc] = c; c.u = c.rings.map(r => unwrap(r.p)); c.ub = c.u.map(bboxOf); }
  }
  names = new Intl.DisplayNames([S.lang], { type: 'region' });
  if (!root) build();
  root.hidden = false; api.paused = true; document.body.classList.add('atlas-open');
  resize(); paint(); drawFlags(); side();
  $('.stage canvas').focus({ preventScroll: true });
  last = performance.now(); cancelAnimationFrame(raf); loop(last);
}
export function close() {
  if (!isOpen()) return;
  root.hidden = true; api.paused = false; document.body.classList.remove('atlas-open'); cancelAnimationFrame(raf); FL.stopAll();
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
  root.id = 'atlas'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-label', 'Atlas: my world map');
  root.innerHTML = `
    <header class="ah"><span class="globe-badge" aria-hidden="true"><i data-ic="globe"></i></span><input class="title" aria-label="Map title" value="${esc(st().title)}">
      <span class="count muted"></span>
      <button class="ib soft" data-menu title="Menu (M)"><i data-ic="menu"></i></button><button class="ib soft" data-x title="Close the Atlas"><i data-ic="close"></i></button></header>
    <div class="stage"><canvas tabindex="0" aria-label="3D Earth, north always up. Drag or use the arrow keys to turn it, scroll, pinch or plus and minus to zoom, click a country. In Find me, click any point to read its coordinates; press C to copy them."></canvas>
      <div class="tip" role="status" hidden></div>
      <div class="coords" hidden><span class="mono"></span><button class="ib soft sm" data-copy="dec" title="Copy coordinates"><i data-ic="copy"></i></button></div>
      <div class="hint muted">Drag to turn · scroll or pinch to zoom · click a country</div></div>
    <aside class="side"><nav class="tabs" role="tablist">${[['country', 'pin', 'Country'], ['map', 'palette', 'Map'], ['find', 'locate', 'Find me']]
      .map(([k, i, l]) => `<button role="tab" data-tab="${k}" aria-selected="${tab === k}"><i data-ic="${i}"></i>${l}</button>`).join('')}</nav><div class="sb"></div></aside>
    <footer class="flags" aria-label="198 countries; coloured flags are on your map"></footer>`;
  document.body.appendChild(root);
  const canvas = $('.stage canvas');
  R = new THREE.WebGLRenderer({ canvas, antialias: true });
  R.setPixelRatio(Math.min(devicePixelRatio, 2));
  scene = new THREE.Scene();
  scene.background = new THREE.Color('#0f1b2b');
  cam = new THREE.PerspectiveCamera(35, 1, 0.01, 100); cam.position.set(0, 0, nav.z);
  scene.add(new THREE.HemisphereLight('#ffffff', '#6b7c8f', 1.9));
  const dir = new THREE.DirectionalLight('#ffffff', 0.9); dir.position.set(-3, 2, 4); scene.add(dir);
  map = document.createElement('canvas'); map.width = TW; map.height = TH; mctx = map.getContext('2d');
  tex = new THREE.CanvasTexture(map); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; tex.wrapS = THREE.RepeatWrapping;
  globe = new THREE.Group(); scene.add(globe);
  earth = new THREE.Mesh(new THREE.SphereGeometry(1, 128, 64), new THREE.MeshLambertMaterial({ map: tex })); globe.add(earth);
  // Blender-built Earth (blender/build_kits.py --earth) replaces the sphere when present
  if (api.world.earth) new GLTFLoader().load(`${W.base}assets/earth.glb`, g => {
    let m = null; g.scene.traverse(o => { if (o.isMesh && !m) m = o; });
    if (!m) return;
    const t2 = tex.clone(); t2.flipY = false; t2.needsUpdate = true; tex = t2;
    m.material = new THREE.MeshLambertMaterial({ map: tex });
    m.geometry.computeBoundingSphere(); globe.remove(earth); m.removeFromParent(); m.position.set(0, 0, 0); m.rotation.set(0, 0, 0); m.scale.setScalar(1 / m.geometry.boundingSphere.radius); earth = m; globe.add(m);
    paint();
  }, undefined, () => { /* keep the sphere */ });
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(1.06, 64, 32), new THREE.MeshBasicMaterial({ color: '#7fc3ef', transparent: true, opacity: 0.12, side: THREE.BackSide })));
  pin = new THREE.Group();
  const pm = new THREE.MeshLambertMaterial({ color: '#d0453a' });
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.018, 16, 12), pm); head.position.y = 0.05;
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.05), pm); stick.position.y = 0.025;
  pin.add(head, stick); pin.visible = false; globe.add(pin);
  bindGlobe(canvas);
  root.addEventListener('click', onClick);
  root.addEventListener('input', onInput);
  root.addEventListener('change', onInput);
  root.addEventListener('keydown', e => { if (e.key === 'Escape' && !document.body.classList.contains('menu-open')) close(); });
  new ResizeObserver(() => isOpen() && resize()).observe($('.stage'));
  FL.bind($('.flags'));
  flyTo(41.9, 12.5, true);
}

function resize() {
  const c = $('.stage canvas'), r = c.parentElement.getBoundingClientRect();
  R.setSize(r.width, r.height, false); cam.aspect = r.width / Math.max(1, r.height); cam.updateProjectionMatrix();
}

// ------------------------------------------------------------------------------------- painting
const X = lon => ((lon + 180) / 360) * TW, Y = lat => ((90 - lat) / 180) * TH;
function paint() {
  const s = st(), g = mctx;
  g.fillStyle = s.ocean; g.fillRect(0, 0, TW, TH);
  if (s.grid) {
    g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 1.5;
    for (let lon = -180; lon <= 180; lon += 15) { g.beginPath(); g.moveTo(X(lon), 0); g.lineTo(X(lon), TH); g.stroke(); }
    for (let lat = -75; lat <= 75; lat += 15) { g.beginPath(); g.moveTo(0, Y(lat)); g.lineTo(TW, Y(lat)); g.stroke(); }
    g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(0, Y(0)); g.lineTo(TW, Y(0)); g.stroke();   // the equator
  }
  for (const c of C.countries) {
    if (!c.rings.length) continue;
    const on = isOn(c.cc);
    g.fillStyle = on ? colOf(c.cc) : '#eeeae1';
    g.strokeStyle = c.cc === sel ? '#1d1b19' : on ? '#ffffff' : '#cbc3b2';
    g.lineWidth = c.cc === sel ? 4 : 1.4;
    for (const shift of [-360, 0, 360]) {
      if (shift && !c.ub.some(b => b[0] + shift < 180 && b[2] + shift > -180)) continue;
      g.beginPath();
      c.u.forEach(p => { for (let i = 0; i < p.length; i += 2) (i ? g.lineTo : g.moveTo).call(g, X(p[i] + shift), Y(p[i + 1])); g.closePath(); });
      g.fill('evenodd'); g.stroke();
    }
  }
  for (const c of C.countries) {
    if (c.rings.length && !c.point) continue;
    const on = isOn(c.cc);
    g.beginPath(); g.arc(X(c.c[0]), Y(c.c[1]), c.cc === sel ? 9 : 6, 0, 7);
    g.fillStyle = on ? colOf(c.cc) : '#eeeae1'; g.fill();
    g.lineWidth = 2; g.strokeStyle = on ? '#5b5550' : '#cbc3b2'; g.stroke();
  }
  if (s.labels) {
    g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const c of C.countries) {
      if (!isOn(c.cc)) continue;
      const fs = Math.max(13, Math.min(46, (c.bbox[2] - c.bbox[0]) / 360 * TW / 7));
      g.font = `700 ${fs}px "Barlow Condensed", "Arial Narrow", system-ui, sans-serif`;
      g.lineWidth = 4; g.strokeStyle = 'rgba(255,255,255,.85)'; g.fillStyle = '#2a2622';
      const n = nameOf(c.cc).toUpperCase(), y = Y(c.c[1]) + (c.rings.length && !c.point ? 0 : -18);
      g.strokeText(n, X(c.c[0]), y); g.fillText(n, X(c.c[0]), y);
    }
  }
  tex.needsUpdate = true;
}

// ------------------------------------------------------------------------------------------ flags
function drawFlags(popped = []) {
  const s = st(), coll = new Intl.Collator(S.lang);
  const list = C.countries.slice().sort((a, b) => coll.compare(nameOf(a.cc), nameOf(b.cc)));
  FL.draw($('.flags'), list.map(c => ({ cc: c.cc, name: nameOf(c.cc), on: isOn(c.cc), col: colOf(c.cc), sel: c.cc === sel,
    pop: popped.includes(c.cc) || s.fresh.includes(c.cc), url: `${W.base}vendor/flags/${c.cc.toLowerCase()}.svg` })));
  $('.count').textContent = `${Object.keys(s.on).length} / ${C.countries.length} countries`;
  if (popped.length) { announce(popped.map(nameOf).join(', ')); speak(nameOf(popped[0])); FL.pop($('.flags'), popped[0]); }
}
function toggle(cc, on = !isOn(cc)) {
  const s = st();
  if (on) { s.on[cc] = 'map'; s.fresh.push(cc); } else delete s.on[cc];
  save(); paint(); drawFlags(on ? [cc] : []); side();
}

// ------------------------------------------------------------------------------------------ globe
// The view is a point (lat, lon) at the centre of the screen, north always up. Targets are eased
// towards every frame; a drag moves the targets directly, a release keeps a decaying velocity.
const nav = { lat: 41.9, lon: 12.5, tLat: 41.9, tLon: 12.5, vLat: 0, vLon: 0, z: 3.4, tz: 3.4, rate: 14, drag: false };
const vecOf = (lat, lon) => new THREE.Vector3(Math.cos(lat * D2R) * Math.cos(lon * D2R), Math.sin(lat * D2R), -Math.cos(lat * D2R) * Math.sin(lon * D2R));
const qx = new THREE.Quaternion(), qy = new THREE.Quaternion(), AX = new THREE.Vector3(1, 0, 0), AY = new THREE.Vector3(0, 1, 0);
const clampLat = v => Math.max(-80, Math.min(80, v));
function flyTo(lat, lon, now) {
  const d = ((lon - nav.lon) % 360 + 540) % 360 - 180;      // the short way round
  nav.tLon = nav.lon + d; nav.tLat = clampLat(lat); nav.vLat = nav.vLon = 0; nav.rate = 5;
  if (now) { nav.lon = nav.tLon; nav.lat = nav.tLat; applyNav(); }
}
function applyNav() {
  qx.setFromAxisAngle(AX, nav.lat * D2R); qy.setFromAxisAngle(AY, -Math.PI / 2 - nav.lon * D2R);
  globe.quaternion.copy(qx).multiply(qy);
  cam.position.z = nav.z;
  if (pin) pin.scale.setScalar(Math.max(0.2, (nav.z - 1) / 2.4));
}
const degPerPx = () => { const h = R.domElement.clientHeight || 600; const rpx = (h / 2) / (Math.tan(cam.fov / 2 * D2R) * nav.z); return 1 / rpx / D2R; };
function zoomBy(f) { nav.tz = Math.max(1.35, Math.min(7, 1 + (nav.tz - 1) * f)); }

function lonlatAt(cx, cy) {
  const r = $('.stage canvas').getBoundingClientRect(), ray = new THREE.Raycaster();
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
    if ((!c.rings.length || c.point) && d < 1.2 && d < bd) { bd = d; best = c.cc; }
  }
  return best;
}
function bindGlobe(cv) {
  const pts = new Map();
  let drag = null, pinch = 0;
  cv.addEventListener('pointerdown', e => {
    cv.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]);
    drag = { x: e.clientX, y: e.clientY, t: performance.now(), moved: 0 }; nav.drag = true; nav.vLat = nav.vLon = 0; nav.rate = 14;
    cv.classList.add('grabbing');
  });
  cv.addEventListener('pointermove', e => {
    if (pts.has(e.pointerId)) pts.set(e.pointerId, [e.clientX, e.clientY]);
    if (pts.size === 2) { const [a, b] = [...pts.values()]; const d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) zoomBy(pinch / d); pinch = d; return; }
    if (drag) {
      const now = performance.now(), dt = Math.max(1, now - drag.t) / 1000;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y, k = degPerPx();
      drag.moved += Math.abs(dx) + Math.abs(dy); drag.x = e.clientX; drag.y = e.clientY; drag.t = now;
      nav.tLon -= dx * k; nav.tLat = clampLat(nav.tLat + dy * k);
      // velocity in degrees per second, smoothed so a flick glides and a careful drag stops
      nav.vLon = nav.vLon * 0.6 + (-dx * k / dt) * 0.4; nav.vLat = nav.vLat * 0.6 + (dy * k / dt) * 0.4;
    }
    hover(e);
  });
  const up = e => {
    pts.delete(e.pointerId); pinch = 0; cv.classList.remove('grabbing');
    if (drag && drag.moved < 5) { nav.vLat = nav.vLon = 0; clickGlobe(e); }
    if (drag && performance.now() - drag.t > 90) nav.vLat = nav.vLon = 0;    // held still before letting go
    drag = null; nav.drag = false;
  };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('pointerleave', () => { $('.tip').hidden = true; });
  cv.addEventListener('wheel', e => { e.preventDefault(); zoomBy(1 + Math.sign(e.deltaY) * 0.12); }, { passive: false });
  cv.addEventListener('keydown', e => {
    const step = 6 * (nav.z - 1) / 2.4;
    const k = { ArrowLeft: [0, -step], ArrowRight: [0, step], ArrowUp: [step, 0], ArrowDown: [-step, 0] }[e.key];
    if (k) { nav.rate = 9; nav.tLat = clampLat(nav.tLat + k[0]); nav.tLon += k[1]; e.preventDefault(); }
    if (e.key === '+' || e.key === '=') zoomBy(0.85);
    if (e.key === '-') zoomBy(1.18);
    if ((e.key === 'c' || e.key === 'C') && site) copyCoords('dec');
  });
}
let last = 0;
function loop(now) {
  raf = requestAnimationFrame(loop);
  const dt = Math.min(0.05, Math.max(0, now - last) / 1000); last = now;
  if (!nav.drag && Math.abs(nav.vLon) + Math.abs(nav.vLat) > 0.05) {          // inertia
    nav.tLon += nav.vLon * dt; nav.tLat = clampLat(nav.tLat + nav.vLat * dt);
    const f = Math.exp(-dt * 3.2); nav.vLon *= f; nav.vLat *= f;
  }
  const a = 1 - Math.exp(-dt * nav.rate), b = 1 - Math.exp(-dt * 10);
  nav.lon += (nav.tLon - nav.lon) * a; nav.lat += (nav.tLat - nav.lat) * a; nav.z += (nav.tz - nav.z) * b;
  if (Math.abs(nav.tLon - nav.lon) + Math.abs(nav.tLat - nav.lat) < 0.01) nav.rate = 14;
  applyNav();
  R.render(scene, cam);
}
const norm = lon => ((lon % 360) + 540) % 360 - 180;
const fmtLL = (lat, lon) => `${Math.abs(lat).toFixed(2)}° ${lat >= 0 ? 'N' : 'S'}, ${Math.abs(norm(lon)).toFixed(2)}° ${norm(lon) >= 0 ? 'E' : 'W'}`;
function hover(e) {
  const ll = lonlatAt(e.clientX, e.clientY), tip = $('.tip');
  if (!ll) { tip.hidden = true; return; }
  const cc = countryAt(...ll);
  tip.hidden = false;
  tip.innerHTML = `${cc ? `<b>${esc(nameOf(cc))}</b>` : ''}<span class="mono">${fmtLL(ll[1], ll[0])}</span>`;
  const r = $('.stage').getBoundingClientRect();
  tip.style.left = e.clientX - r.left + 14 + 'px'; tip.style.top = e.clientY - r.top + 12 + 'px';
}
function clickGlobe(e) {
  const ll = lonlatAt(e.clientX, e.clientY);
  if (!ll) return;
  if (tab === 'find') { setSite(ll[1], ll[0]); return; }
  const cc = countryAt(ll[0], ll[1]);
  if (cc) select(cc);
}
function select(cc, flyThere) {
  sel = cc; tab = 'country'; $('.tip').hidden = true; paint(); side();
  FL.select($('.flags'), cc);
  speak(nameOf(cc));
  if (flyThere) flyTo(byCC[cc].c[1], byCC[cc].c[0]);
}

// ------------------------------------------------------------------------------------ side panel
function side() {
  root.querySelectorAll('[data-tab]').forEach(b => b.setAttribute('aria-selected', b.dataset.tab === tab));
  $('.hint').textContent = tab === 'find' ? 'Click any point to read its coordinates · C copies them' : 'Drag to turn · scroll or pinch to zoom · click a country';
  const sb = $('.sb'), s = st();
  if (tab === 'country') {
    const c = sel && byCC[sel];
    sb.innerHTML = `<label class="block">Find a country<input list="atlas-names" data-search placeholder="Type a name…"></label>
      <datalist id="atlas-names">${C.countries.map(x => `<option value="${esc(nameOf(x.cc))}">`).join('')}</datalist>
      ${c ? `<div class="cinfo"><img src="${W.base}vendor/flags/${c.cc.toLowerCase()}.svg" alt="Flag of ${esc(nameOf(c.cc))}"><h3>${esc(nameOf(c.cc))} <button class="say" data-sayc aria-label="Say ${esc(nameOf(c.cc))}"><i data-ic="speaker"></i></button></h3>
        <p class="muted">${esc(c.continent)}${c.capital ? ' · ' + esc(c.capital) : ''}</p>
        <p class="small">Neighbours: ${c.nb.length ? c.nb.map(n => `<button class="linkish" data-goto="${n}">${esc(nameOf(n))}</button>`).join(', ') : 'none (island or enclave)'}</p>
        <div class="row"><button class="primary" data-toggle>${isOn(c.cc) ? 'Remove from my map' : 'Add to my map'}</button>
          <label class="pill">Colour <input type="color" data-color value="${colOf(c.cc)}"></label>
          <button class="ghost" data-coords-here><i data-ic="pin"></i>Coordinates here</button>
          ${c.cc === 'IT' && MI.available() ? '<button class="ghost" data-milan-3d><i data-ic="compass"></i>Explore Milan in 3D</button>' : ''}</div></div>` : '<p class="muted">Click a country on the globe or a flag below.</p>'}`;
  } else if (tab === 'map') {
    const conts = [...new Set(C.countries.map(c => c.continent).filter(Boolean))].sort();
    sb.innerHTML = `<label class="block">Map title<input data-title value="${esc(s.title)}"></label>
      <label class="pill"><input type="checkbox" data-labels ${s.labels ? 'checked' : ''}> Country names</label>
      <label class="pill"><input type="checkbox" data-grid ${s.grid ? 'checked' : ''}> Graticule</label>
      <label class="pill">Ocean <input type="color" data-ocean value="${s.ocean}"></label>
      <h4>Add a continent</h4><div class="row">${conts.map(k => `<button class="chip" data-cont="${esc(k)}">${esc(k)}</button>`).join('')}</div>
      <div class="row"><button class="ghost" data-allon>Add all 198</button><button class="ghost" data-reset-colours>Reset colours</button><button class="ghost" data-clear>Clear the map</button></div>`;
  } else findTab(sb);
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
  if (t.matches('[data-radius]') && site) site.radius = +t.value;
}
function onClick(e) {
  const t = e.target.closest('button'); if (!t) return;
  const s = st();
  if (t.matches('[data-x]')) close();
  if (t.matches('[data-menu]')) document.querySelector('#menubtn')?.click();
  if (t.dataset.tab) { tab = t.dataset.tab; side(); }
  if (t.dataset.cc) { select(t.dataset.cc, true); if (!isOn(t.dataset.cc)) $('.sb [data-toggle]')?.focus(); }
  if (t.matches('[data-toggle]') && sel) toggle(sel);
  if (t.matches('[data-sayc]') && sel) speak(nameOf(sel));
  if (t.dataset.goto) select(t.dataset.goto, true);
  if (t.matches('[data-milan-3d]')) { close(); MI.enter(); }
  if (t.matches('[data-milan-here]') && site) { close(); MI.enter({ lat: site.lat, lon: norm(site.lon) }); }
  if (t.matches('[data-milan-find]')) setSite(45.4642, 9.1900);
  if (t.matches('[data-coords-here]') && sel) setSite(byCC[sel].c[1], byCC[sel].c[0]);
  if (t.dataset.cont) { const add = C.countries.filter(c => c.continent === t.dataset.cont && !isOn(c.cc)).map(c => c.cc); addCountries(add, 'map'); paint(); drawFlags(add); }
  if (t.matches('[data-allon]')) { C.countries.forEach(c => { s.on[c.cc] ||= 'map'; }); save(); paint(); drawFlags(); }
  if (t.matches('[data-clear]')) { if (t.dataset.armed) { s.on = {}; s.fresh = []; save(); paint(); drawFlags(); side(); } else { t.dataset.armed = 1; t.textContent = 'Click again to clear'; } }
  if (t.matches('[data-reset-colours]')) { s.colors = {}; save(); paint(); drawFlags(); }
  if (t.dataset.ext) window.open(t.dataset.ext, '_blank', 'noopener');
  if (t.dataset.copy) copyCoords(t.dataset.copy);
  if (t.matches('[data-locate]')) locate();
  if (t.matches('[data-goll]')) goTo($('[data-ll]')?.value || '');
  if (t.matches('[data-elev]')) loadElevation(false);
  if (t.matches('[data-demo]')) loadElevation(true);
}

// ------------------------------------------------------------------------- Find me: coordinates
function dms(v, pos, neg) {
  const a = Math.abs(v), d = Math.floor(a), m = Math.floor((a - d) * 60), s = ((a - d) * 60 - m) * 60;
  return `${d}°${String(m).padStart(2, '0')}′${s.toFixed(1).padStart(4, '0')}″${v >= 0 ? pos : neg}`;
}
const fmt = {
  dec: s => `${s.lat.toFixed(5)}, ${norm(s.lon).toFixed(5)}`,
  dms: s => `${dms(s.lat, 'N', 'S')} ${dms(norm(s.lon), 'E', 'W')}`,
};
async function copyCoords(kind) {
  if (!site) return;
  const text = fmt[kind](site);
  let ok = false;
  try { await navigator.clipboard.writeText(text); ok = true; } catch {
    const ta = document.createElement('textarea'); ta.value = text; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;opacity:0';
    document.body.appendChild(ta); ta.select(); try { ok = document.execCommand('copy'); } catch { /* blocked */ } ta.remove();
  }
  toast(ok ? `Copied: ${text}` : `Copy this: ${text}`, 3200);
  announce(ok ? 'Coordinates copied' : text);
  root.querySelectorAll(`[data-copy="${kind}"]`).forEach(b => { b.classList.add('done'); setTimeout(() => b.classList.remove('done'), 1200); });
}
function locate() {
  if (!navigator.geolocation) { toast('This browser cannot share your location.'); return; }
  const b = $('[data-locate]'); if (b) { b.disabled = true; b.lastChild.textContent = 'Finding you…'; }
  navigator.geolocation.getCurrentPosition(p => {
    setSite(p.coords.latitude, p.coords.longitude, p.coords.accuracy);
    nav.tz = 1.6; toast('Found you. Your location stays on this device.', 3000);
  }, err => {
    toast(err.code === 1 ? 'Location permission was declined. You can still click the globe.' : 'Could not find your location right now.', 3400);
    side();
  }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 });
}
function goTo(text) {
  const m = text.replace(/[°]/g, ' ').match(/(-?\d+(?:\.\d+)?)[\s,;]+(-?\d+(?:\.\d+)?)/);
  if (!m || Math.abs(+m[1]) > 90 || Math.abs(+m[2]) > 180) { toast('Type latitude, longitude, for example 41.9, 12.5'); return; }
  setSite(+m[1], +m[2]); nav.tz = Math.min(nav.tz, 2.2);
}
function showCoords() { const co = $('.coords'); co.hidden = !site; if (site) co.querySelector('.mono').textContent = fmt.dec(site); }
function setSite(lat, lon, acc) {
  site = { lat, lon, acc, radius: site?.radius || 500, demo: false, cc: countryAt(norm(lon), lat) };
  elev = null;
  pin.position.copy(vecOf(lat, lon)); pin.quaternion.setFromUnitVectors(AY, vecOf(lat, lon)); pin.visible = true;
  flyTo(lat, lon);
  tab = 'find'; showCoords(); side();
  announce(`${fmt.dec(site)}${site.cc ? ', ' + nameOf(site.cc) : ''}`);
}
function findTab(sb) {
  const top = `<h3>Find me</h3><div class="row"><button class="primary" data-locate><i data-ic="locate"></i><span>Use my location</span></button></div>
    <label class="block">Go to coordinates<span class="row tight"><input data-ll placeholder="41.9, 12.5" aria-label="Latitude, longitude"><button class="ghost" data-goll>Go</button></span></label>`;
  const milan = !MI.available() ? '' : site && !site.demo && MI.inside(site.lat, norm(site.lon))
    ? '<div class="row"><button class="primary" data-milan-here><i data-ic="compass"></i>Walk here in 3D Milan</button></div><p class="small muted">Milan is laid out at real scale: this exact point is where you will stand.</p>'
    : '<p class="small muted">Milan is a 3D zone at real scale. <button class="linkish" data-milan-find>Find Milan</button></p>';
  if (!site) { sb.innerHTML = `${top}${milan}<p class="small muted">Or click anywhere on the globe to read its coordinates.</p><button class="ghost" data-demo><i data-ic="mountain"></i>Try the elevation tools on the Open World terrain</button>`; return; }
  const q = `${site.lat},${norm(site.lon)}`;
  sb.innerHTML = `${top}
    <h3>Coordinates</h3>
    <div class="ccard"><p class="where">${site.demo ? 'Open World terrain' : site.cc ? esc(nameOf(site.cc)) : 'Open sea'}${site.acc ? ` <span class="muted small">± ${Math.round(site.acc)} m</span>` : ''}</p>
      <div class="cline"><span class="mono">${fmt.dec(site)}</span><button class="ib soft" data-copy="dec" title="Copy decimal coordinates"><i data-ic="copy"></i></button></div>
      <div class="cline"><span class="mono">${fmt.dms(site)}</span><button class="ib soft" data-copy="dms" title="Copy degrees, minutes, seconds"><i data-ic="copy"></i></button></div></div>
    ${milan}
    <h4>Look around</h4><div class="row">
      <button class="ghost" data-ext="https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${q}">Street View<i data-ic="external"></i></button>
      <button class="ghost" data-ext="https://www.google.com/maps/@?api=1&map_action=map&center=${q}&zoom=18&basemap=satellite">Satellite<i data-ic="external"></i></button>
      <button class="ghost" data-ext="https://livingatlas.arcgis.com/wayback/#mapCenter=${norm(site.lon)}%2C${site.lat}%2C17">Historical imagery<i data-ic="external"></i></button>
      <button class="ghost" data-ext="https://www.openstreetmap.org/#map=17/${site.lat}/${norm(site.lon)}">OpenStreetMap<i data-ic="external"></i></button></div>
    <h4>Elevation</h4><div class="row"><label class="pill">Radius <select data-radius>${[250, 500, 1000, 3000].map(r => `<option value="${r}" ${site.radius === r ? 'selected' : ''}>${r < 1000 ? r + ' m' : r / 1000 + ' km'}</option>`).join('')}</select></label>
      <button class="ghost" data-elev><i data-ic="mountain"></i>Load elevation</button></div>
    <div class="elev">${elev ? `<canvas class="contours" width="300" height="300" aria-label="Elevation contours; click two points for a cross-section"></canvas>
      <p class="small">${esc(elev.src)} · ${Math.round(elev.min)}–${Math.round(elev.max)} m · contours every ${elev.step} m. Click two points for a cross-section.</p>
      <canvas class="section" width="300" height="130" aria-label="Cross-section profile"></canvas><p class="small sectxt"></p>` : '<p class="small muted">From Open Topo Data (Mapzen terrain).</p>'}</div>`;
  if (elev) drawContours();
}

// ------------------------------------------------------------------------------------ elevation
async function loadElevation(demo) {
  if (!site || demo) { site = { ...(site || { lat: 41.9, lon: 12.5, radius: 500 }), demo: true }; showCoords(); }
  const n = 10, r = site.radius, pts = [];
  const dLat = r / 110540, dLon = r / (111320 * Math.cos(site.lat * D2R));
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) pts.push([site.lat + dLat * (1 - 2 * j / (n - 1)), norm(site.lon) + dLon * (-1 + 2 * i / (n - 1))]);
  let z = null, src = '';
  if (!site.demo) {
    try {
      const j = await (await fetch('https://api.opentopodata.org/v1/mapzen?locations=' + pts.map(p => p[0].toFixed(5) + ',' + p[1].toFixed(5)).join('|'))).json();
      if (j.status !== 'OK') throw new Error(j.error || 'no data');
      z = j.results.map(x => x.elevation ?? 0); src = 'Open Topo Data · Mapzen';
    } catch { toast('The elevation service is unreachable; showing the Open World terrain instead.', 3600); site.demo = true; }
  }
  if (site.demo) {
    const T = api.T, k = (T.size * 0.45) / r;
    z = pts.map((p, idx) => { const i = idx % n, j = Math.floor(idx / n); return heightAt((-1 + 2 * i / (n - 1)) * r * k, (-1 + 2 * j / (n - 1)) * r * k, T) * 6; });
    src = 'Open World terrain (×6)';
  }
  const grid = []; for (let j = 0; j < n; j++) grid.push(z.slice(j * n, j * n + n));
  const min = Math.min(...z), max = Math.max(...z), range = Math.max(1, max - min);
  const raw = range / 8, mag = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 5, 10].map(m => m * mag).find(s => s >= raw);
  elev = { n, r, grid, min, max, step, src, a: null, b: null };
  tab = 'find'; side();
}
const sampleE = (gx, gy) => {
  const n = elev.n, x = Math.max(0, Math.min(n - 1.001, gx)), y = Math.max(0, Math.min(n - 1.001, gy));
  const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, g = elev.grid;
  return g[j][i] * (1 - fx) * (1 - fy) + g[j][i + 1] * fx * (1 - fy) + g[j + 1][i] * (1 - fx) * fy + g[j + 1][i + 1] * fx * fy;
};
function contourSegs(step, res = 60) {
  const n = elev.n, s = (n - 1) / (res - 1), v = [];
  for (let j = 0; j < res; j++) { v.push([]); for (let i = 0; i < res; i++) v[j].push(sampleE(i * s, j * s)); }
  const segs = [];
  for (let L = Math.ceil(elev.min / step) * step; L <= elev.max; L += step) {
    for (let j = 0; j < res - 1; j++) for (let i = 0; i < res - 1; i++) {
      const a = v[j][i], b = v[j][i + 1], c = v[j + 1][i + 1], d = v[j + 1][i], e = [];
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
    const t = (sampleE(x / k, y / k) - elev.min) / Math.max(1, elev.max - elev.min), o = (y * W2 + x) * 4;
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

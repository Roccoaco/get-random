// Open World runtime: scene, explorer, picking, labels, minimap, language switch.
import * as THREE from '../vendor/three.bundle.js';
import { GLTFLoader } from '../vendor/three.bundle.js';
import { heightAt, surfaceAt, buildTerrain, roadDist } from './terrain.js';
import { buildKit, animate, greyOf } from './kits.js';
import { S, W, save, word, noun, zoneOf, langMeta, langColor, others, TRIAD, RAIL, collect, inLens, speak, toast, esc } from './state.js';
import * as A from './activities.js';
import * as M from './missions.js';
import * as C from './culture.js';
import * as AT from './atlas.js';
import { fill as fillIcons } from './ui.js';
import * as MENU from './menu.js';
import * as MI from './milan.js';
import * as EX from './explore.js';
import * as CTRL from './controls.js';
import * as SC from './scenery.js';
import * as CH from './challenges.js';
import * as BAG from './backpack.js';
import * as WC from './wordcard.js';
import * as PORT from './portals.js';
import * as RESTO from './restaurant.js';

const $ = s => document.querySelector(s);
const base = new URL('.', import.meta.url).href.replace(/js\/$/, '');
const getJSON = (p, optional) => fetch(base + p).then(r => (r.ok ? r.json() : optional ? null : Promise.reject(new Error(p + ' ' + r.status))));

const [world, kits, tokens, expressions] = await Promise.all([getJSON('data/world.json'), getJSON('data/kits.json'), getJSON('data/motion_tokens.json'), getJSON('data/expressions.json', 1)]);
const eds = Object.keys(world.workbook.editions || {});
const [assets, voiceMan, ...books] = await Promise.all([world.assets ? getJSON('data/assets.json', 1) : null, world.voices ? getJSON('data/voices.json', 1) : null,
  ...eds.map(l => getJSON(`data/workbook_${l}.json`, 1))]);
Object.assign(W, { world, kits, tokens, assets, base, books: Object.fromEntries(eds.map((l, i) => [l, books[i]]).filter(([, b]) => b)),
  voices: voiceMan ? Object.fromEntries(Object.entries(voiceMan.langs).map(([l, ids]) => [l, new Set(ids)])) : null });
const T = world.terrain;
document.documentElement.style.setProperty('--label-in', tokens.label.in + 's');
document.documentElement.style.setProperty('--label-ease', tokens.label.ease);
document.documentElement.style.setProperty('--wipe', tokens.wipe.dur + 's');

// ---------------------------------------------------------------- scene
const canvas = $('#scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;      // r187: PCF with a radius gives the soft edge
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
const scene = new THREE.Scene();
const SKY = new THREE.Color(SC.SKY.horizon);
scene.background = SKY;
scene.fog = new THREE.Fog(SKY, 90, 520);
const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 2000);
const skyDome = SC.sky(); scene.add(skyDome);
scene.add(new THREE.HemisphereLight('#dcefff', '#6b7a4a', 1.35));
const sun = new THREE.DirectionalLight('#ffeccc', 2.3);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -60, right: 60, top: 60, bottom: -60, near: 1, far: 260 });
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03; sun.shadow.radius = 3;
scene.add(sun, sun.target);

const { ground, water } = buildTerrain(T, world.zones);
scene.add(ground, water);
const around = SC.surroundings(T), roadMesh = SC.roads(T);
scene.add(around, roadMesh);
RESTO.prepare(world, (x, z) => heightAt(x, z, T));       // the trattoria's tables move indoors (js/restaurant.js)
const signs = SC.signs(T, world.zones, (x, z) => heightAt(x, z, T));
scene.add(signs.group);
const signPick = [];
signs.group.traverse(m => { if (m.isMesh) signPick.push(m); });
const paintSigns = () => signs.update(S.lang, z => z.at[S.lang], langColor(S.lang));
paintSigns();

// ---------------------------------------------------------------- objects
const objects = [];      // { o, group, id, zone }
const pickables = [];
const colliders = [];    // [x, z, r]
const bridges = [];
const anims = [];
for (const [i, o] of world.objects.entries()) {
  const g = buildKit(kits, o.k, o.t);
  g.position.set(o.p[0], o.p[1], o.p[2]);
  g.rotation.y = o.yaw;
  if (o.s) g.scale.setScalar(o.s);
  g.userData.obj = i;
  scene.add(g);
  const rec = { o, group: g, id: o.v, zone: o.zone };
  objects.push(rec);
  g.traverse(m => { if (m.isMesh) { m.userData.obj = i; m.userData.mat = m.material; pickables.push(m); } });
  g.userData.anim.forEach(m => anims.push([m, i * 0.7]));
  if (o.k === 'bridge') bridges.push(o);
  else if (!o.float && o.on === undefined && !['flower', 'mushroom', 'shell', 'towel', 'crab', 'kite', 'fish', 'plate', 'chair'].includes(o.k)) {
    const r = { building: 6.5, house: 4, train: 0, platform: 0, stall: 1.2, shelf: 1.0, fountain: 1.7, chapel: 2.8, windmill: 1.5, bus: 0 }[o.k];
    if (r !== 0) colliders.push([o.p[0], o.p[2], r ?? 0.6 * (o.s || 1)]);
  }
  if (o.k === 'train' || o.k === 'bus' || o.k === 'platform') {
    // long objects: a row of small colliders along their local x axis
    const L = { train: 6, bus: 4, platform: 7 }[o.k], c = Math.cos(o.yaw), s = Math.sin(o.yaw);
    for (let t = -L; t <= L; t += 1.5) colliders.push([o.p[0] + c * t, o.p[2] - s * t, o.k === 'platform' ? 1.6 : 1.5]);
  }
}

// Optional foundation layer and per-word models from the user's zip (tools/worldsmith.py ingest-zip)
let foundation = null;
const loader = new GLTFLoader();
function register(group, vid, pos) {
  const i = objects.length;
  const near = world.zones.find(z => Math.hypot(pos[0] - z.center[0], pos[2] - z.center[1]) < z.radius);
  const zone = near?.id || (world.words[vid]?.zone !== '*' ? world.words[vid]?.zone : null) || null;
  objects.push({ o: { v: vid, k: 'zip', p: pos, zone }, group, id: vid, zone });
  group.traverse(m => { if (m.isMesh) { m.userData.obj = i; m.userData.mat = m.material; pickables.push(m); } });
}
if (assets?.foundation) {
  try {
    const gltf = await loader.loadAsync(base + assets.foundation.path);
    foundation = gltf.scene;
    foundation.scale.setScalar(assets.foundation.scale || 1);
    foundation.traverse(m => { if (m.isMesh) { m.castShadow = m.receiveShadow = true; } });
    scene.add(foundation);
    foundation.updateMatrixWorld(true);
    if (assets.foundation.replaceTerrain) { ground.visible = false; }
    if (assets.foundation.replaceObjects) {
      for (const r of objects) { r.group.visible = false; r.hidden = true; }
      colliders.length = 0;
    }
    const tags = {};
    for (const [name, vid] of Object.entries(assets.nodeTags?.[assets.foundation.path] || {})) tags[THREE.PropertyBinding.sanitizeNodeName(name)] = vid;
    const found = [];
    foundation.traverse(n => { const vid = tags[n.name] || n.userData?.vocab; if (vid && world.words[vid] && n !== foundation) found.push([n, vid]); });
    for (const [n, vid] of found) {
      if (vid === 'grass') continue;   // the ground keeps its surface words (grass, sand, road …)
      register(n, vid, n.getWorldPosition(new THREE.Vector3()).toArray());
    }
  } catch (e) { console.warn('Foundation layer failed to load', e); toast('The zip foundation layer could not be loaded; using the built-in map.'); }
}
for (const [vid, path] of Object.entries(assets?.byWord || {})) {
  loader.loadAsync(base + path).then(g => {
    for (const r of objects) {
      if (r.id !== vid || r.o.k === 'zip' || r.hidden) continue;
      const old = new Set(); r.group.traverse(m => old.add(m));
      for (let k = pickables.length - 1; k >= 0; k--) if (old.has(pickables[k])) pickables.splice(k, 1);
      r.group.clear();
      const c = g.scene.clone(true);
      c.traverse(m => { if (m.isMesh) { m.castShadow = true; m.userData.obj = objects.indexOf(r); m.userData.mat = m.material; pickables.push(m); } });
      r.group.add(c);
    }
  }).catch(e => console.warn('Model for', vid, 'failed', e));
}
const downRay = new THREE.Raycaster();
function groundAt(x, z) {
  if (MI.isOn()) return MI.groundAt(x, z);
  let h = heightAt(x, z, T);
  if (foundation && assets.foundation.replaceTerrain) {
    downRay.set(new THREE.Vector3(x, 400, z), new THREE.Vector3(0, -1, 0));
    const hit = downRay.intersectObject(foundation, true)[0];
    if (hit) h = hit.point.y;
  }
  if (roadDist(x, z, T) < T.roadW + 1.3) h += 0.14;     // you walk on the road surface, not under it
  const fl = RESTO.floorAt(x, z); if (fl !== null) return fl;   // the trattoria's floor
  for (const b of bridges) {
    const dx = x - b.p[0], dz = z - b.p[2], c = Math.cos(b.yaw), s = Math.sin(b.yaw);
    const lx = dx * c - dz * s, lz = dx * s + dz * c;
    if (Math.abs(lx) < 1.4 && Math.abs(lz) < 7.5) h = Math.max(h, b.p[1] + 2.35);
  }
  return h;
}

// ---------------------------------------------------------------- explorer
const hero = new THREE.Group();
const scarfMat = new THREE.MeshLambertMaterial({ color: langColor(S.lang) });
const skin = new THREE.MeshLambertMaterial({ color: '#d9a77c' });
const body = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 1.1, 12), new THREE.MeshLambertMaterial({ color: '#f4efe4' }));
body.position.y = 0.95;
const head = new THREE.Mesh(new THREE.SphereGeometry(0.26, 16, 12), skin); head.position.y = 1.75;
const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.08, 8, 16), scarfMat); scarf.rotation.x = Math.PI / 2; scarf.position.y = 1.5;
const pack = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.55, 0.22), scarfMat); pack.position.set(0, 1.05, -0.35);
const legs = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.45, 0.3), new THREE.MeshLambertMaterial({ color: '#3d4a5c' })); legs.position.y = 0.22;
[body, head, scarf, pack, legs].forEach(m => { m.castShadow = true; hero.add(m); });
scene.add(hero);
const P = { x: world.spawn[0], z: world.spawn[1], y: 0, yaw: Math.PI, camYaw: 0, camPitch: 0.38, dist: 11, vy: 0 };
if (S.at && S.region !== 'milan' && !blocked(S.at[0], S.at[1])) { P.x = S.at[0]; P.z = S.at[1]; P.camYaw = S.at[2] || 0; }   // back where you left off
P.y = groundAt(P.x, P.z);
// keep your place when you go to Get Random (or close the tab), so coming back puts you where you were
addEventListener('pagehide', () => { if (!MI.isOn()) S.at = [Math.round(P.x * 10) / 10, Math.round(P.z * 10) / 10, Math.round(P.camYaw * 100) / 100]; save(); });
const keys = new Set();
addEventListener('keydown', e => {
  if (e.target.closest('input, textarea, select, [contenteditable]') || document.body.classList.contains('menu-open')) return;
  keys.add(e.code);
  if (e.code === 'KeyL') cycleLang();
  if (e.code === 'Escape') A.closePanels();
});
addEventListener('keyup', e => keys.delete(e.code));
addEventListener('blur', () => keys.clear());

// pointer: drag = look, tap/click = learn
let drag = null;
canvas.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, moved: 0, id: e.pointerId }; canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener('pointermove', e => {
  if (!drag || drag.id !== e.pointerId) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  drag.moved += Math.abs(dx) + Math.abs(dy); drag.x = e.clientX; drag.y = e.clientY;
  P.camYaw -= dx * 0.006; P.camPitch = Math.max(0.05, Math.min(1.25, P.camPitch + dy * 0.004));
});
canvas.addEventListener('pointerup', e => { if (drag && drag.moved < 6) pick(e.clientX, e.clientY); drag = null; });
canvas.addEventListener('wheel', e => { P.dist = Math.max(4, Math.min(40, P.dist * (1 + Math.sign(e.deltaY) * 0.1))); e.preventDefault(); }, { passive: false });

// touch joystick
const joy = { x: 0, y: 0 };
const stick = $('#stick'), knob = $('#knob');
stick.addEventListener('pointerdown', e => { stick.setPointerCapture(e.pointerId); moveStick(e); });
stick.addEventListener('pointermove', e => { if (e.buttons || e.pointerType === 'touch') moveStick(e); });
stick.addEventListener('pointerup', () => { joy.x = joy.y = 0; knob.style.transform = ''; });
function moveStick(e) {
  const r = stick.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  let dx = (e.clientX - cx) / (r.width / 2), dy = (e.clientY - cy) / (r.height / 2);
  const m = Math.hypot(dx, dy); if (m > 1) { dx /= m; dy /= m; }
  joy.x = dx; joy.y = dy; knob.style.transform = `translate(${dx * 28}px, ${dy * 28}px)`;
}

function blocked(x, z) {
  if (MI.isOn()) return MI.blocked(x, z);
  if (Math.abs(x) > T.size / 2 - 4 || Math.abs(z) > T.size / 2 - 4) return true;
  if (groundAt(x, z) < -0.9) return true;      // too deep: the sea
  for (const [cx, cz, r] of colliders) if ((x - cx) ** 2 + (z - cz) ** 2 < (r + 0.35) ** 2) return true;
  return false;
}

function updateHero(dt) {
  let f = 0, s = 0;
  if (keys.has('KeyW') || keys.has('ArrowUp')) f += 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) f -= 1;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) s -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) s += 1;
  f -= joy.y; s += joy.x;
  const run = keys.has('ShiftLeft') || keys.has('ShiftRight') || Math.hypot(joy.x, joy.y) > 0.95;
  const m = Math.hypot(f, s);
  if (m > 0.05) {
    const sp = (run ? 13 : 6.5) * dt / Math.max(1, m);
    const fx = -Math.sin(P.camYaw), fz = -Math.cos(P.camYaw);       // camera forward on the ground
    const rx = -fz, rz = fx;
    const dx = (fx * f + rx * s) * sp, dz = (fz * f + rz * s) * sp;
    const climb = (nx, nz) => groundAt(nx, nz) - P.y < 1.1;
    if (!blocked(P.x + dx, P.z) && climb(P.x + dx, P.z)) P.x += dx;
    if (!blocked(P.x, P.z + dz) && climb(P.x, P.z + dz)) P.z += dz;
    P.yaw = Math.atan2(dx, dz);
    hero.rotation.y += ((P.yaw - hero.rotation.y + Math.PI * 3) % (Math.PI * 2) - Math.PI) * Math.min(1, dt * 10);
  }
  const g = groundAt(P.x, P.z);
  P.y += (Math.max(g, T.water - 0.9) - P.y) * Math.min(1, dt * 12);
  hero.position.set(P.x, P.y, P.z);
  legs.scale.y = m > 0.05 ? 1 + Math.sin(performance.now() / 90) * 0.12 : 1;
}

function updateCamera() {
  const d = Math.min(P.dist, RESTO.camLimit(P)), cp = Math.cos(P.camPitch);
  const tx = P.x + Math.sin(P.camYaw) * d * cp, tz = P.z + Math.cos(P.camYaw) * d * cp;
  let ty = P.y + 2 + Math.sin(P.camPitch) * d;
  ty = Math.max(ty, groundAt(tx, tz) + 1.2);
  camera.position.lerp(new THREE.Vector3(tx, ty, tz), 0.25);
  camera.lookAt(P.x, P.y + 1.6, P.z);
  skyDome.position.copy(camera.position);
  sun.position.set(P.x + 60, P.y + 110, P.z + 40);
  sun.target.position.set(P.x, P.y, P.z);
}

// ---------------------------------------------------------------- picking + labels
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
const labelsEl = $('#labels');
const labels = [];   // { el, pos: Vector3, until, id }
function pick(cx, cy) {
  const r = canvas.getBoundingClientRect();
  ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  if (MI.isOn()) {
    const mh = ray.intersectObjects(MI.pickList(), false).find(h => h.object.visible);
    if (mh) MI.learn(mh);
    return;
  }
  const nh = ray.intersectObjects(CH.pickList(), false).find(h => h.object.visible);
  const ph = ray.intersectObjects(PORT.pickList(), false).find(h => h.object.visible);
  const chh = ray.intersectObjects(BAG.pickList(), false).find(h => h.object.visible);
  const near = [nh, ph, chh].filter(Boolean).sort((a, b) => a.distance - b.distance)[0];
  if (near === nh && nh) { CH.talk(nh.object.userData.npc); return; }
  if (near === ph && ph) { PORT.open(ph.object.userData.portal); return; }
  if (near === chh && chh) { BAG.openChest(chh.object.userData.chest); return; }
  const sh = ray.intersectObjects(signPick, false)[0];
  const hits = ray.intersectObjects([...pickables, ground, water], false).concat(foundation ? ray.intersectObject(foundation, true) : []).sort((a, b) => a.distance - b.distance);
  const hit = hits.find(h => { let o = h.object; while (o) { if (!o.visible) return false; o = o.parent; } return true; });
  if (sh && (!hit || sh.distance < hit.distance)) {
    let o = sh.object; while (o && !o.userData.zone) o = o.parent;
    learn('zone:' + o.userData.zone, o.position.clone().add(new THREE.Vector3(0, 3.6, 0)), null);
    CH.origin.sign(o.userData.zone);
    return;
  }
  if (!hit) { const p = ray.ray.at(60, new THREE.Vector3()); return learn('sky', p, null); }
  if (hit.object === ground || hit.object === water || hit.object.userData.obj === undefined) {
    const id = hit.object === water ? (hit.point.z > T.coast.z0 + 20 ? 'sea' : 'water') : surfaceAt(hit.point.x, hit.point.z, T, world.zones);
    return learn(id, hit.point.clone().add(new THREE.Vector3(0, 0.6, 0)), null);
  }
  const rec = objects[hit.object.userData.obj];
  const box = new THREE.Box3().setFromObject(rec.group);
  learn(rec.id, new THREE.Vector3((box.min.x + box.max.x) / 2, box.max.y + 0.3, (box.min.z + box.max.z) / 2), rec);
}

/** Crop the last frame around a 3D box: the object's own picture for the card's practice pop-ups. */
function snapOf(box) {
  const pts = [];
  for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) pts.push(new THREE.Vector3(x, y, z).project(camera));
  const W2 = canvas.width, H2 = canvas.height;
  let x0 = Math.min(...pts.map(p => p.x)), x1 = Math.max(...pts.map(p => p.x)), y0 = Math.min(...pts.map(p => p.y)), y1 = Math.max(...pts.map(p => p.y));
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, half = Math.max(x1 - x0, (y1 - y0) * H2 / W2, 0.06) * 0.8;
  const sx = ((cx - half) * 0.5 + 0.5) * W2, sw = half * W2, hh = sw * 0.75, sy = (-cy * 0.5 + 0.5) * H2 - hh / 2;
  const c = document.createElement('canvas'); c.width = 320; c.height = 240;
  try { c.getContext('2d').drawImage(canvas, Math.max(0, sx), Math.max(0, sy), Math.min(sw, W2), Math.min(hh, H2), 0, 0, 320, 240); return c.toDataURL('image/jpeg', 0.8); } catch { return null; }
}

/** The core interaction: any object becomes a card with its name, its sound and four ways to practise it.
 *  No translation on the card: the language chip shows the word in another language for a moment. */
function learn(id, pos, rec) {
  if (rec && !inLens(id)) { toast('That one is outside your Lens filters. Change them in Lens.'); return; }
  renderer.render(scene, camera);
  const snap = rec ? snapOf(new THREE.Box3().setFromObject(rec.group)) : renderer.domElement.toDataURL('image/jpeg', 0.7);
  const first = collect(id);
  if (first) BAG.refresh();
  const w = word(id);
  if (S.autoSpeak !== false) speak(w);
  const el = document.createElement('div');
  el.className = 'label wc';
  el.dataset.cl = S.lang;
  el.style.setProperty('--c', langColor(S.lang));
  const act = rec && actionFor(rec);
  el.innerHTML = `<button class="x" data-a="x" aria-label="Close"><i data-ic="close"></i></button>
    <div class="w"><b class="nm">${esc(w)}</b><button class="lgc" data-a="lang" title="See it in another language for a moment">${S.lang.toUpperCase()}</button></div>
    ${first && W.world.words[id] ? '<div class="got"><i data-ic="backpack"></i> New in your Backpack</div>' : ''}
    <div class="acts4"><button data-a="say" title="Listen"><i data-ic="speaker"></i></button><button data-a="quiz" title="Choose the right word"><i data-ic="grid4"></i></button><button data-a="sketch" title="Draw it"><i data-ic="pencil"></i></button><button data-a="write" title="Write it"><i data-ic="write"></i></button></div>
    ${act ? `<button class="primary portal" data-a="act"><i data-ic="${act.icon}"></i> ${esc(act.label)}</button>` : ''}`;
  const cl = () => el.dataset.cl;
  el.addEventListener('click', e => {
    const a = e.target.closest('button')?.dataset.a;
    if (a === 'say') speak(word(id, cl()), cl());
    if (a === 'lang') {
      const l = WC.nextLang(cl()); el.dataset.cl = l;
      el.querySelector('.nm').textContent = word(id, l); e.target.closest('button').textContent = l.toUpperCase();
      el.style.setProperty('--c', langColor(l)); speak(word(id, l), l);
    }
    if (a === 'quiz') WC.choose(id, cl(), snap);
    if (a === 'sketch') A.sketch(id, snap);
    if (a === 'write') WC.write(id, cl(), snap);
    if (a === 'act') { el.remove(); act.run(); }
    if (a === 'x') el.remove();
  });
  addLabel(el, pos, id);
  if (rec?.id === 'noticeboard') M.openBoard(rec.zone);
  A.onLearn(id, rec);
  CH.onLearn(id);
  if (rec && rec.id !== 'noticeboard') CH.origin.object(rec, pos);
  if (rec?.zone === curZone?.id) zoneBanner(true);
}
/** Some objects lead somewhere: the train at the station goes to Milano Centrale. */
function actionFor(rec) {
  if ((rec.id === 'train' || rec.id === 'platform') && MI.available()) return { icon: 'train', label: 'Travel to Milano Centrale', run: () => { usePortal('train'); MI.enter(); } };
  return null;
}
function usePortal(id) { (S.portals ||= {})[id] = 1; save(); }

function addLabel(el, pos, id) {
  labelsEl.appendChild(el);
  labels.push({ el, pos, until: performance.now() + S.labelSecs * 1000, id });
  while (labels.length > 4) labels.shift().el.remove();
}
/** A label like the vocabulary ones, with free content (Milan places, metro stops). */
function card(pos, { html, say }) {
  const el = document.createElement('div');
  el.className = 'label';
  el.style.setProperty('--c', langColor(S.lang));
  el.innerHTML = `${html}<div class="acts"><button data-a="say" title="Say it"><i data-ic="speaker"></i></button><button data-a="x" title="Close"><i data-ic="close"></i></button></div>`;
  el.addEventListener('click', e => { const a = e.target.closest('button')?.dataset.a; if (a === 'say') say(); if (a === 'x') el.remove(); });
  addLabel(el, pos, null);
  return el;
}

function updateLabels(now) {
  const v = new THREE.Vector3();
  for (let i = labels.length - 1; i >= 0; i--) {
    const L = labels[i];
    if (L.el.matches(':hover, :focus-within')) L.until = Math.max(L.until, now + 2500);   // reading or using it
    if (now > L.until || !L.el.isConnected) { L.el.classList.add('out'); setTimeout(() => L.el.remove(), 260); labels.splice(i, 1); continue; }
    v.copy(L.pos).project(camera);
    const hidden = v.z > 1;
    L.el.style.transform = `translate(${(v.x * 0.5 + 0.5) * innerWidth}px, ${(-v.y * 0.5 + 0.5) * innerHeight}px) translate(-50%, -100%)`;
    L.el.style.visibility = hidden ? 'hidden' : '';
  }
}
function relabel() {
  for (const L of labels) {
    if (!L.id || !L.el.querySelector('.nm')) continue;
    L.el.dataset.cl = S.lang;
    L.el.querySelector('.nm').textContent = word(L.id);
    const chip = L.el.querySelector('.lgc'); if (chip) chip.textContent = S.lang.toUpperCase();
    L.el.style.setProperty('--c', langColor(S.lang));
  }
}

// Lens dimming: objects outside the learner's filters turn grey
export function applyLens() {
  for (const rec of objects) {
    const on = inLens(rec.id);
    rec.group.traverse(m => { if (m.isMesh && m.userData.mat) m.material = on ? m.userData.mat : greyOf(m.userData.mat); });
  }
}

// ---------------------------------------------------------------- language switch (IT · EN · FR)
const rail = $('#rail');
function renderRail() {
  const extra = world.order.filter(l => !RAIL.includes(l));
  rail.innerHTML = RAIL.map(l => `<button class="lang ${S.lang === l ? 'on' : ''}" data-l="${l}" style="--c:${langColor(l)}" aria-pressed="${S.lang === l}">
      <b>${l.toUpperCase()}</b><span>${esc(langMeta(l).name)}</span><i>${W.books[l] ? esc(W.books[l].title) : l === 'en' ? 'bridge language' : 'voices and activities'}</i></button>`).join('')
    + `<select id="more" aria-label="More languages"><option value="">+</option>${extra.map(l => `<option value="${l}" ${S.lang === l ? 'selected' : ''}>${l.toUpperCase()} ${esc(langMeta(l).name)}</option>`).join('')}</select>`;
  rail.style.setProperty('--c', langColor(S.lang));
}
rail.addEventListener('click', e => { const b = e.target.closest('.lang'); if (b) setLang(b.dataset.l); });
rail.addEventListener('change', e => { if (e.target.id === 'more' && e.target.value) setLang(e.target.value); });
export function cycleLang() { const i = RAIL.indexOf(S.lang); setLang(RAIL[(i + 1) % RAIL.length]); }
export function setLang(l) {
  if (l === S.lang) return;
  const from = S.lang;
  S.lang = l;
  if (S.gloss === l) S.gloss = l === 'en' ? from : 'en';
  save();
  const wipe = $('#wipe');
  wipe.style.setProperty('--c', langColor(l));
  wipe.innerHTML = `<div><b>${l.toUpperCase()}</b><span>${esc(langMeta(l).name)}</span><small>${W.books[l] ? esc(W.books[l].title) : 'English bridge: Italian and French side by side'}</small></div>`;
  wipe.classList.remove('go'); void wipe.offsetWidth; wipe.classList.add('go');
  scarfMat.color.set(langColor(l));
  renderRail(); relabel(); paintSigns(); zoneBanner(true); RESTO.onLang(); A.onLang(from, l); M.onLang(from, l); C.onLang(from, l); AT.onLang(from, l);
  document.documentElement.lang = l;
}

// ---------------------------------------------------------------- zone banner + minimap
let curZone = null;
export const currentZone = () => curZone;
// The place card: the name (with its sound), one everyday expression of this place drawn at random
// from its 200 (with how many you have met), and two counts: words found here, missions done here.
const PER = expressions?.per || 200;
function zoneWords(zid) { return Object.keys(world.words).filter(id => world.words[id].zone === zid && !id.startsWith('zone:') && id !== 'noticeboard' && inLens(id)); }
function missionsOf(z) {
  const st = S.chal || { done: {} }, got = S.collected[S.lang] || {};
  const words = zoneWords(z.id), list = [];
  const npc = CH.npcIn(z.id);
  list.push({ t: 'Read the sign', ok: st.done['read-sign|zone:' + z.id] !== undefined, how: 'Click the signpost by the road' });
  if (BAG.hasChest(z.id)) list.push({ t: 'Open the chest', ok: BAG.chestsDone(z.id), how: 'Look for the glow' });
  if (npc) list.push({ t: z.id === 'restaurant' ? `Order a meal from ${npc.name}` : `Talk to ${npc.name}`, ok: st.done['talk|' + npc.id] !== undefined, how: 'Click the person with the speech mark' });
  const objDone = new Set(Object.keys(st.done).filter(k => /^(name-it|ask-for-it|where-is-it)\|/.test(k) && world.words[k.split('|')[1]]?.zone === z.id).map(k => k.split('|')[1])).size;
  list.push({ t: 'Play a challenge with something here', ok: objDone >= 1, how: 'Click things: a challenge appears' });
  list.push({ t: 'Play a second one', ok: objDone >= 2, how: 'Click something else' });
  const pt = PORT.inZone(z.id); if (pt) list.push({ t: `Use ${pt.name[S.lang] || pt.name.en}`, ok: !!S.portals?.[pt.id], how: 'Click the yellow marker' });
  for (const n of world.missions[z.id] || []) list.push({ t: `Workbook theme ${n}`, ok: !!S.missions[`${n}:${S.track}`]?.done, how: 'Open the noticeboard', board: true });
  if (words.length) list.push({ t: 'Find every word here', ok: words.every(id => got[id]), how: 'Click everything you see' });
  return list;
}
function expression(z, fresh) {
  const E = expressions?.zones?.[z.id]; if (!E) return null;
  const seen = ((S.seen[z.id] ||= {})[S.lang] ||= []);
  if (fresh || !seen.length) {
    const left = []; for (let i = 0; i < PER; i++) if (!seen.includes(i)) left.push(i);
    const pick = left.length ? left[Math.floor(Math.random() * left.length)] : Math.floor(Math.random() * PER);
    if (!seen.includes(pick)) seen.push(pick);
    S.seenAt = pick; save();
  }
  const i = seen.includes(S.seenAt) ? S.seenAt : seen[seen.length - 1];
  return { text: E[S.lang][i], n: seen.length };
}
let zoneOpen = '';
function zoneBanner(force, fresh) {
  if (MI.isOn()) { MI.banner(force); return; }
  let best = null, bd = 1e9;
  for (const z of world.zones) { const d = Math.hypot(P.x - z.center[0], P.z - z.center[1]); if (d < z.radius && d / z.radius < bd) { bd = d / z.radius; best = z; } }
  if (best?.id === curZone?.id && !force) return;
  const entering = best?.id !== curZone?.id;
  curZone = best;
  if (best && !force) CH.enterZone(best);
  const el = $('#zone');
  if (!best) { el.classList.remove('show'); return; }
  const ex = expression(best, entering && !force || fresh);
  const words = zoneWords(best.id), got = S.collected[S.lang] || {}, have = words.filter(id => got[id]).length;
  const ms = missionsOf(best), done = ms.filter(m => m.ok).length;
  const bar = (a, b) => `<span class="bar"><i style="width:${b ? Math.round(100 * a / b) : 0}%"></i></span>`;
  el.style.setProperty('--c', langColor(S.lang));
  el.innerHTML = `<div class="zn">${esc(best.name[S.lang])}<button data-say="name" title="Listen"><i data-ic="speaker"></i></button></div>
    ${ex ? `<div class="ex"><p class="ph">“${esc(ex.text)}”</p>
      <div class="exrow"><button data-say="expr" title="Listen"><i data-ic="speaker"></i></button><button data-more title="Another expression of this place"><i data-ic="dice"></i></button><span class="exn" title="Everyday expressions of this place you have met">(${ex.n}/${PER})</span></div></div>` : ''}
    <div class="counts">
      <button class="cnt" data-open="words" aria-expanded="${zoneOpen === 'words'}"><i data-ic="pin"></i><span>Words</span><b>${have}/${words.length}</b>${bar(have, words.length)}</button>
      <button class="cnt" data-open="missions" aria-expanded="${zoneOpen === 'missions'}"><i data-ic="flag"></i><span>Missions</span><b>${done}/${ms.length}</b>${bar(done, ms.length)}</button>
    </div>
    ${zoneOpen === 'words' ? `<div class="zlist words">${words.map(id => got[id] ? `<button class="zw ok" data-w="${id}">${esc(word(id))}</button>` : '<span class="zw">?</span>').join('')}</div>` : ''}
    ${zoneOpen === 'missions' ? `<ul class="zlist missions">${ms.map(m => `<li class="${m.ok ? 'ok' : ''}"><i data-ic="${m.ok ? 'checkCircle' : 'chevR'}"></i><span>${esc(m.t)}${m.ok ? '' : `<small>${esc(m.how)}</small>`}</span>${m.board && !m.ok ? '<button class="linkish" data-board>Open</button>' : ''}</li>`).join('')}</ul>` : ''}`;
  el.dataset.expr = ex?.text || '';
  el.classList.add('show');
  if (!force) speak(best.name[S.lang]);
}
$('#zone').addEventListener('change', e => { if (MI.isOn()) MI.onZoneChange(e); });
$('#zone').addEventListener('click', e => {
  if (MI.isOn()) { MI.onZoneClick(e); return; }
  const s = e.target.closest('[data-say]')?.dataset.say;
  if (s === 'name' && curZone) speak(curZone.name[S.lang]);
  if (s === 'expr') speak($('#zone').dataset.expr);
  if (e.target.closest('[data-more]') && curZone) { zoneBanner(true, true); speak($('#zone').dataset.expr); }
  const o = e.target.closest('[data-open]')?.dataset.open; if (o) { zoneOpen = zoneOpen === o ? '' : o; zoneBanner(true); }
  const w = e.target.closest('[data-w]')?.dataset.w; if (w) speak(word(w));
  if (e.target.closest('[data-board]') && curZone) M.openBoard(curZone.id);
});

const mm = $('#minimap'), mctx = mm.getContext('2d');
let target = null;
export function setTarget(t, milan) { if (t && MI.isOn() && !milan) MI.leave(); target = t; }
function drawMinimap() {
  if (MI.isOn()) { MI.minimap(mctx, mm.width, P, target, mm.classList.contains('big')); return; }
  const W2 = mm.width, sc = W2 / T.size, X = x => (x + T.size / 2) * sc, Z = z => (z + T.size / 2) * sc;
  mctx.fillStyle = '#7fae5f'; mctx.fillRect(0, 0, W2, W2);
  mctx.fillStyle = '#e6d29c'; mctx.fillRect(0, Z(T.coast.z0 - 8), W2, W2);
  mctx.fillStyle = '#3e8fc2'; mctx.fillRect(0, Z(T.coast.z0 + 32), W2, W2);
  mctx.strokeStyle = '#3e8fc2'; mctx.lineWidth = 4; mctx.beginPath();
  T.river.pts.forEach(([x, z], i) => (i ? mctx.lineTo(X(x), Z(z)) : mctx.moveTo(X(x), Z(z)))); mctx.stroke();
  mctx.strokeStyle = '#55524f'; mctx.lineWidth = 2;
  for (const [a, b] of T.roads) { mctx.beginPath(); mctx.moveTo(X(a[0]), Z(a[1])); mctx.lineTo(X(b[0]), Z(b[1])); mctx.stroke(); }
  const big = mm.classList.contains('big');
  mctx.font = `700 ${big ? 16 : 11}px "Barlow Condensed", "Arial Narrow", system-ui, sans-serif`; mctx.textAlign = 'center';
  for (const z of world.zones) {
    mctx.fillStyle = z.id === curZone?.id ? 'rgba(255,255,255,.6)' : 'rgba(255,255,255,.25)';
    mctx.beginPath(); mctx.arc(X(z.center[0]), Z(z.center[1]), z.radius * sc, 0, 7); mctx.fill();
  }
  for (const z of world.zones) {
    if (!big && z.radius < 30 && z.id !== curZone?.id) continue;
    const nm = z.name[S.lang].replace(/^(the|il|lo|la|le|i|gli|les|der|die|das) |^l'/i, '');
    mctx.fillStyle = '#23303d'; mctx.fillText(nm.charAt(0).toUpperCase() + nm.slice(1), X(z.center[0]), Z(z.center[1]) + 3);
  }
  if (target) { mctx.strokeStyle = '#e53935'; mctx.lineWidth = 2; mctx.beginPath(); mctx.arc(X(target[0]), Z(target[1]), 6, 0, 7); mctx.stroke(); }
  mctx.save(); mctx.translate(X(P.x), Z(P.z)); mctx.rotate(-P.camYaw);
  mctx.fillStyle = langColor(S.lang); mctx.beginPath(); mctx.moveTo(0, -7); mctx.lineTo(5, 5); mctx.lineTo(-5, 5); mctx.fill(); mctx.restore();
}
mm.addEventListener('click', () => { mm.classList.toggle('big'); const n = mm.classList.contains('big') ? 520 : 200; mm.width = mm.height = n; });

// compass arrow toward the current target
const arrow = $('#arrow');
function drawArrow() {
  if (!target || A.noHints()) { arrow.hidden = true; return; }
  arrow.hidden = false;
  const a = Math.atan2(target[0] - P.x, target[1] - P.z) - P.camYaw + Math.PI;
  const d = Math.hypot(target[0] - P.x, target[1] - P.z);
  arrow.style.transform = `rotate(${-a}rad)`;
  arrow.dataset.d = d >= 1000 ? (d / 1000).toFixed(1) + ' km' : Math.round(d) + ' m';
}

// ---------------------------------------------------------------- regions: the village, or Milan (js/milan.js)
function setRegion(r) {
  const v = r !== 'milan';
  ground.visible = water.visible = around.visible = roadMesh.visible = signs.group.visible = skyDome.visible = v;
  for (const o of objects) o.group.visible = v && !o.hidden;
  CH.setVisible(v); BAG.setVisible(v); PORT.setVisible(v); RESTO.setVisible(v);
  if (foundation) foundation.visible = v;
  camera.far = v ? 2000 : 6000; camera.updateProjectionMatrix();
  scene.fog.near = v ? 90 : 240; scene.fog.far = v ? 520 : 2200;
  scene.background = scene.fog.color = new THREE.Color(v ? SC.SKY.horizon : '#d6e4ec');
  renderer.toneMappingExposure = v ? 1.12 : 1;
  for (const L of labels.splice(0)) L.el.remove();
  zoneBanner(true); drawMinimap();
}

// ---------------------------------------------------------------- loop
function resize() { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }
addEventListener('resize', resize); resize();
let last = performance.now(), frame = 0;
function loop(now) {
  if (api.paused) { last = now; requestAnimationFrame(loop); return; }   // the Atlas has the screen
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  updateHero(dt); updateCamera();
  const t = now / 1000;
  for (const [m, ph] of anims) animate(m, t, ph);
  water.position.y = T.water + Math.sin(t * 0.8) * 0.04;
  if (MI.isOn()) MI.tick(t, camera);
  else { BAG.tick(t); PORT.tick(t); RESTO.tick(P, camera); }
  if (frame++ % 10 === 0) { zoneBanner(false); drawMinimap(); A.tick(P); CH.tick(curZone); }
  drawArrow();
  renderer.render(scene, camera);
  updateLabels(now);
  requestAnimationFrame(loop);
}

// ---------------------------------------------------------------- API for the activity layer
export const api = {
  P, objects, scene, camera, renderer, world, T, groundAt,
  teleport(x, z, milan) { if (MI.isOn() && !milan) MI.leave(); P.x = x; P.z = z; P.y = groundAt(x, z); },
  label: card, setRegion, closeOverlays() { AT.close(); A.closePanels(); },
  fog(near, far) { scene.fog.near = near; scene.fog.far = far; },
  nearest(id) { let b = null, bd = 1e9; for (const r of objects) if (r.id === id && !r.hidden) { const d = Math.hypot(r.o.p[0] - P.x, r.o.p[2] - P.z); if (d < bd) { bd = d; b = r; } } return b; },
  setTarget, applyLens, setLang, cycleLang, learn, paused: false, currentZone: () => curZone,
  blocked, roadDist: (x, z) => roadDist(x, z, T),
  collider: (x, z, r) => colliders.push([x, z, r]),
  register: (group, vid, pos) => register(group, vid, pos),
  bag: tab => BAG.open(tab), order: () => RESTO.order(), refresh: () => zoneBanner(true),
  portal(id) {
    usePortal(id);
    if (id === 'atlas' || id === 'explore' || id === 'culture') { if (id !== 'atlas') AT.close(); if (id !== 'explore') EX.close(); document.querySelector(`#tools [data-p="${id}"]`)?.click(); }
    if (id === 'recipes') A.recipesPanel();
    if (id === 'lost') A.startLost();
    if (id === 'sketch') A.sketchModel();
    zoneBanner(true);
  },
};
A.init(api); M.init(api); C.init(api); AT.init(api); MI.init(api); EX.init(api); CTRL.init();
await RESTO.init(api);            // before the chests and portals: they stand on its floor and around it
await CH.init(api); BAG.init(api); PORT.init(api);
BAG.addChest('restaurant', ...RESTO.chestSpot(), -Math.PI / 2);
MENU.init({
  go: p => {
    if (p !== 'atlas') AT.close(); if (p !== 'explore') EX.close();
    if (p === 'riddle' || p === 'listen') return A.startRiddle(p === 'listen');
    if (p === 'bag') return BAG.open();
    document.querySelector(`#tools [data-p="${p}"]`)?.click();
  },
});
fillIcons(document.body);
window.openWorld = api;   // handy in devtools and for automated checks
renderRail(); applyLens();
document.documentElement.lang = S.lang;
$('#loading').remove();
requestAnimationFrame(loop);
if (!S.onboarded) A.passport();

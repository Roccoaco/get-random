/* ============ EXPLORE HOST — the small slice of Painted Front that explore.js and survey.js expect, and nothing more ============
   explore.js (the globe, the flags, the planets on Kepler orbits, the sun, the ruler) and survey.js (plan, contours,
   heights, section, solar study) run unchanged on top of this file. It supplies:
     helpers      $, seed, R, pick, hex, rgba, blot, store, toast
     data         SCENARIOS (names, palettes, art, peaceful briefs) and TCITY (the cities' coordinates and airports)
     the menu     go(), drawDoors(), state, JR, initAudio(), lock()
     a site       startLevel(i) opens a STAND-IN SITE to walk and survey: generic blocks, terraces and markers laid out
                  from a seed, NOT the real city. The sun over it is the real sun for that city's latitude and longitude
                  now, so the solar study is true to the place even though the buildings are not.
   Walking uses PFM (movement/src/pf-movement.js). */
'use strict';
const $ = id => document.getElementById(id);
let rs = 1; function seed(n) { rs = n >>> 0 }
function R(a = 1, b) { rs = (rs + 0x6D2B79F5) >>> 0; let t = rs; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); const r = ((t ^ t >>> 14) >>> 0) / 4294967296; return b === undefined ? r * a : a + r * (b - a) }
const pick = a => a[Math.floor(R(a.length))];
const hex = c => '#' + c.toString(16).padStart(6, '0');
const rgba = (c, a) => `rgba(${c >> 16 & 255},${c >> 8 & 255},${c & 255},${a})`;
function blot(c, x, y, r, col, a) { const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, rgba(col, a)); g.addColorStop(1, rgba(col, 0)); c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2) }
const store = {get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v) } catch (e) { return d } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)) } catch (e) {} }};
let toastT = 0; function toast(s) { const m = $('msg'); m.textContent = s; m.style.opacity = 1; clearTimeout(toastT); toastT = setTimeout(() => m.style.opacity = 0, 2600) }

const SCENARIOS = PLACES.places.map((p, i) => Object.assign({}, p, {art: PLACES.art[i] || ''}));
for (const i in PLACES.brief) SCENARIOS[i].brief = PLACES.brief[i];
const TCITY = PLACES.tcity;

/* ---------- the menu: one screen, the globe ---------- */
let state = 'menu';
const JR = {on: false};
function go(name) { for (const s of document.querySelectorAll('.scr')) s.hidden = s.id !== 'scr' + name }
function drawDoors() {}
function initAudio() {}
function lock() { const c = $('gl'); if (c.requestPointerLock) try { const r = c.requestPointerLock(); if (r && r.catch) r.catch(() => {}) } catch (e) {} }

/* ---------- the stand-in site ---------- */
const renderer = new THREE.WebGLRenderer({canvas: $('gl'), antialias: true}); renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.toneMapping = THREE.ACESFilmicToneMapping;
const camera = new THREE.PerspectiveCamera(75, 1, .1, 900);
let scene = new THREE.Scene(), L = null, S = null, levelIdx = -1, BOUNDS = {x0: -110, x1: 110, z0: -90, z1: 90}, walker = null, controls = null;
function resize() { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix() } addEventListener('resize', resize); resize();

function startLevel(i) {
  const C = window.EXPLORE_CONFIG || {}, s0 = SCENARIOS[i];
  if (C.onPlay && !(typeof SV !== 'undefined' && SV.pending === i)) { C.onPlay(i, s0); return }
  levelIdx = i; const s = SCENARIOS[i], city = TCITY[i], pal = s.card || [0xc8bca8, 0x8a7a60, 0x4a5a6a];
  scene = new THREE.Scene(); const world = new PFM.World({bounds: BOUNDS}); seed(4242 + i);
  const sky = new THREE.Mesh(new THREE.SphereGeometry(400, 24, 16), new THREE.MeshBasicMaterial({color: city ? 0x9cc4e4 : pal[pal.length - 1], side: THREE.BackSide, fog: false})); scene.add(sky);
  scene.fog = new THREE.Fog(city ? 0x9cc4e4 : pal[pal.length - 1], 120, 380);
  scene.add(new THREE.HemisphereLight(0xdfefff, 0x8a7a60, .65));
  const sun = new THREE.DirectionalLight(0xfff1d8, 1.3); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, {left: -140, right: 140, top: 140, bottom: -140, near: 1, far: 500}); sun.shadow.bias = -.0005; scene.add(sun, sun.target);
  // the sun: where it really is over this city right now (scene north is -z, east is +x); a fixed afternoon light for the canvases
  const sunDir = new THREE.Vector3(.5, .8, .3).normalize();
  if (city) { const p = xpSunPos(Date.now(), city.lat, city.lon), r = Math.PI / 180, alt = Math.max(8, p.alt) * r, az = p.az * r; sunDir.set(Math.sin(az) * Math.cos(alt), Math.sin(alt), -Math.cos(az) * Math.cos(alt)).normalize(); if (p.alt < 0) sun.intensity = .35 }
  const mat = c => new THREE.MeshStandardMaterial({color: c, roughness: .85});
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(800, 800), mat(city ? 0xa39883 : pal[0])); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
  // a stepped hill in one corner (for contours and sections), blocks of several heights on a loose grid, a plaza kept clear
  const hill = []; for (let k = 0; k < 6; k++) hill.push([70, 0, -55, 60 - k * 9, 2 * (k + 1), 50 - k * 7]); hill.reverse(); PFM.steps(scene, world, hill.map(h => [h[0], 0, h[2], h[3], h[4], h[5]]), mat(city ? 0x8a9a6a : pal[1]));
  PFM.stair(scene, world, {x: 70, z: -27.5, dir: 'n', rise: 2, steps: 5, width: 4});
  for (let gx = -96; gx <= 96; gx += 24) for (let gz = -76; gz <= 76; gz += 24) {
    if (Math.hypot(gx, gz) < 30 || (gx > 30 && gz < -20)) continue; if (R() < .25) continue;
    const w = R(8, 18), d = R(8, 18), h = R() < .12 ? R(30, 55) : R(6, 22), x = gx + R(-3, 3), z = gz + R(-3, 3);
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(pick(city ? [0xe0d4bc, 0xcfc6b4, 0xb8ab94, 0xd8c8a8, 0xa89c86] : pal))); m.position.set(x, h / 2, z); m.castShadow = m.receiveShadow = true; scene.add(m); world.addBox(x, 0, z, w, h, d);
  }
  const marks = [];
  for (const [n, x, z] of [['Stand-in plaza', 0, 0], ['Stand-in hill top', 70, -55], ['Stand-in north gate', 0, -84], ['Stand-in south gate', 0, 84], ['Stand-in west yard', -84, 0], ['Stand-in east yard', 96, 30]]) {
    const y = world.groundAt(x, z, .5, 100, 200), post = new THREE.Mesh(new THREE.CylinderGeometry(.15, .15, 5, 8), mat(0xf2c230)); post.position.set(x, y + 2.5, z); scene.add(post); marks.push({n, sub: 'not a real sight', x, z, y: y + 6});
  }
  L = {sky, sun, sunDir, marks, world};
  S = {name: `${s.name} · STAND-IN SITE`};
  sun.position.copy(sunDir).multiplyScalar(150); sun.target.position.set(0, 0, 0);
  walker = new PFM.Walker(world, camera); walker.place(0, 0, 18, 0);
  if (!controls) controls = new PFM.Controls(renderer.domElement, walker, {layout: 'wasd'}); else controls.w = walker;
  $('menu').hidden = true; $('gl').hidden = false; $('hud').hidden = false; $('end').hidden = true;
  $('hudName').textContent = S.name; $('hudSun').textContent = city ? sunLine(city) : 'A canvas: no place on Earth, so a fixed painted light.';
  state = 'play';
}
function sunLine(c) { const p = xpSunPos(Date.now(), c.lat, c.lon); return `Real sun over ${c.n} now: ${p.alt.toFixed(1)}° high, bearing ${p.az.toFixed(0)}°${p.alt < 0 ? ' (below the horizon; the site is lit for reading)' : ''}.` }

/* pause toggles between walking and the pause sheet; survey.js wraps both */
function pause() {
  if (state === 'play') { state = 'pause'; if (document.pointerLockElement) document.exitPointerLock();
    $('end').hidden = false; $('eT').textContent = S ? S.name : ''; const b = $('eB'); b.replaceChildren();
    const btn = (t, f) => { const e = document.createElement('button'); e.className = 'btn'; e.textContent = t; e.onclick = f; b.append(e) };
    btn('RESUME', resume); btn('BACK TO THE GLOBE', toMenu);
  } else if (state === 'pause') resume();
}
function resume() { $('end').hidden = true; $('hud').hidden = false; state = 'play'; lock() }
function toMenu() { state = 'menu'; $('end').hidden = true; $('hud').hidden = true; $('gl').hidden = true; $('menu').hidden = false; if (document.pointerLockElement) document.exitPointerLock(); go('Arcade') }
document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && state === 'play' && !SV_open()) pause() });
function SV_open() { return typeof SV !== 'undefined' && SV.open }
addEventListener('keydown', e => { if (e.code === 'KeyP' && (state === 'play' || state === 'pause') && !SV_open()) pause() });
$('gl').addEventListener('click', () => { if (state === 'play' && !document.pointerLockElement) lock() });

let last = 0;
function frame(t) {
  requestAnimationFrame(frame); const dt = Math.min(.05, (t - last) / 1000); last = t;
  if (state === 'menu' || !walker) return;
  if (state === 'play') walker.update(dt, controls.intent(dt));
  L.sun.position.copy(walker.pos).addScaledVector(L.sunDir, 150); L.sun.target.position.copy(walker.pos); L.sun.target.updateMatrixWorld();
  renderer.render(scene, camera);
}
requestAnimationFrame(frame);

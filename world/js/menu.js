// The M menu: Riddle, Listening hunt, Backpack, Lens and Passport as a small pop-up card. Each destination is a real HTML button (keyboard, VoiceOver),
// and a Three.js scene behind the card draws its 3D model on a soft pedestal: they pop in one
// after another on a spring, bob gently, and lift and turn towards you on hover or focus.
import * as THREE from '../vendor/three.bundle.js';
import { makeIcon } from './icons.js';
import { S } from './state.js';

// What the menu shows. Atlas, Explore, the train to Milano Centrale, the other activities, the
// curriculum map and the cultural challenges are still there (HIDDEN keeps their entries), but they are
// found as things in the world now (js/portals.js), so the menu keeps only what you use anywhere.
const ITEMS = [
  { p: 'riddle', model: 'puzzle', label: 'Riddle', hint: 'Read a clue, find the thing', col: '#8fd19e' },
  { p: 'listen', model: 'headphones', label: 'Listening hunt', hint: 'Hear a word, find it', col: '#a9cfe3' },
  { p: 'bag', model: 'backpack', label: 'Backpack', hint: 'Words, notes, sketches', col: '#f3d27a' },
  { p: 'lens', model: 'lens', label: 'Lens', hint: 'Choose what you see', col: '#c9b5e6' },
  { p: 'me', model: 'passport', label: 'Passport', hint: 'Languages, level, school, themes', col: '#efc9b0' },
];
export const HIDDEN = [
  { p: 'play', model: 'compass', label: 'Play', where: 'riddles and listening are above; the rest are in the world' },
  { p: 'culture', model: 'masks', label: 'Culture', where: 'the poster column in the city centre' },
  { p: 'atlas', model: 'globe', label: 'Atlas', where: 'the globe at the school' },
  { p: 'explore', model: 'planet', label: 'Explore', where: 'the telescope on the hill' },
  { p: 'map', model: 'map', label: 'Curriculum', where: 'the noticeboards' },
  { p: 'travel', model: 'building', label: 'Train to Milano Centrale', where: 'the train at the station' },
];
const HELLO = { it: 'Ciao!', en: 'Hello!', fr: 'Bonjour !', de: 'Hallo!' };
const still = matchMedia('(prefers-reduced-motion: reduce)');

let root, card, canvas, R = null, scene, cam, tiles = [], raf = 0, isOpen = false, t0 = 0, last = 0, opts, opener = null;

export function init(o) {
  opts = o;
  document.querySelector('#top').insertAdjacentHTML('beforeend',
    '<button id="menubtn" aria-haspopup="dialog" aria-expanded="false" title="Menu (M)"><i data-ic="menu"></i><span>Menu</span><kbd>M</kbd></button>');
  document.querySelector('#menubtn').onclick = () => toggle();
  document.body.insertAdjacentHTML('beforeend', `<div id="menu" hidden>
    <div class="mbg"></div>
    <section class="mcard" role="dialog" aria-modal="true" aria-labelledby="menu-h">
      <canvas aria-hidden="true"></canvas>
      <header><h2 id="menu-h"><span class="hello"></span> <small>Where would you like to go?</small></h2>
        <button class="x" data-close aria-label="Close the menu"><i data-ic="close"></i></button></header>
      <div class="mgrid">${ITEMS.map((it, i) => `<button class="mi" data-go="${it.p}" style="--mc:${it.col}">
        <span class="slot" aria-hidden="true"></span><b>${it.label}</b><small>${it.hint}</small><kbd aria-hidden="true">${i + 1}</kbd></button>`).join('')}</div>

      <p class="mfoot"><kbd>M</kbd> opens and closes this menu · <kbd>1</kbd>–<kbd>${ITEMS.length}</kbd> jump straight there · <kbd>Esc</kbd> closes</p>
    </section></div>`);
  root = document.querySelector('#menu'); card = root.querySelector('.mcard'); canvas = card.querySelector('canvas');
  root.addEventListener('click', e => {
    if (e.target.closest('[data-close]') || e.target.classList.contains('mbg') || e.target.closest('[data-milan]')) close();
    const b = e.target.closest('[data-go]'); if (b) go(b.dataset.go);
  });
  root.querySelectorAll('.mi').forEach((b, i) => {
    const on = v => () => { tiles[i] && (tiles[i].hot = v); };
    b.addEventListener('pointerenter', on(true)); b.addEventListener('pointerleave', () => { if (document.activeElement !== b) tiles[i] && (tiles[i].hot = false); });
    b.addEventListener('focus', on(true)); b.addEventListener('blur', on(false));
  });
  addEventListener('keydown', onKey, true);
  addEventListener('resize', () => isOpen && size());
}

const typing = e => e.target.closest?.('input, textarea, select, [contenteditable]');
function onKey(e) {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.code === 'KeyM' && !typing(e)) { e.preventDefault(); e.stopPropagation(); toggle(); return; }
  if (!isOpen) return;
  const items = [...root.querySelectorAll('.mi')], at = items.indexOf(document.activeElement);
  if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); return; }
  const n = parseInt(e.key, 10);
  if (n >= 1 && n <= ITEMS.length) { e.preventDefault(); e.stopPropagation(); go(ITEMS[n - 1].p); return; }
  const mv = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 3, ArrowUp: -3 }[e.key];
  if (mv) { e.preventDefault(); e.stopPropagation(); items[Math.max(0, Math.min(items.length - 1, (at < 0 ? 0 : at + mv)))].focus(); return; }
  if (e.key === 'Tab') {      // keep focus inside the menu
    const f = [...card.querySelectorAll('button')], i = f.indexOf(document.activeElement);
    if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
  }
  e.stopPropagation();       // the explorer doesn't walk while the menu is open
}

export const toggle = () => (isOpen ? close() : open());

export function open() {
  if (isOpen) return;
  isOpen = true; opener = document.activeElement;
  root.querySelector('.hello').textContent = HELLO[S.lang] || HELLO.en;
  root.hidden = false; document.body.classList.add('menu-open');
  document.querySelector('#menubtn')?.setAttribute('aria-expanded', 'true');
  requestAnimationFrame(() => root.classList.add('on'));
  if (!R) build();
  size();
  t0 = last = performance.now();
  tiles.forEach((t, i) => { t.s = 0; t.sv = 0; t.target = 1; t.delay = 70 + i * 55; t.hot = false; t.spin = 0; });
  cancelAnimationFrame(raf); raf = requestAnimationFrame(loop);
  setTimeout(() => root.querySelector('.mi')?.focus({ preventScroll: true }), 40);
}

export function close(after) {
  if (!isOpen) return;
  isOpen = false;
  root.classList.remove('on'); document.body.classList.remove('menu-open');
  document.querySelector('#menubtn')?.setAttribute('aria-expanded', 'false');
  tiles.forEach((t, i) => { t.target = 0; t.delay = (tiles.length - 1 - i) * 18; });
  t0 = performance.now();
  setTimeout(() => { if (!isOpen) { root.hidden = true; cancelAnimationFrame(raf); } after?.(); }, still.matches ? 0 : 230);
  if (!after && opener?.isConnected) opener.focus({ preventScroll: true });
}

function go(p) { close(() => opts.go(p)); }

// ------------------------------------------------------------------------------------- 3D scene
function build() {
  R = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  R.setPixelRatio(Math.min(devicePixelRatio, 2));
  scene = new THREE.Scene();
  cam = new THREE.OrthographicCamera(0, 1, 0, -1, -500, 500);
  scene.add(new THREE.HemisphereLight('#ffffff', '#c9bfae', 2.1));
  const key = new THREE.DirectionalLight('#ffffff', 1.6); key.position.set(-0.4, 0.8, 1); scene.add(key);
  const ped = new THREE.CylinderGeometry(1.25, 1.35, 0.32, 48);
  tiles = ITEMS.map(it => {
    const g = new THREE.Group();
    const base = new THREE.Mesh(ped, new THREE.MeshLambertMaterial({ color: it.col }));
    base.position.y = -1.15;
    const icon = makeIcon(it.model);
    const box = new THREE.Box3().setFromObject(icon), c = box.getCenter(new THREE.Vector3()), sz = box.getSize(new THREE.Vector3());
    icon.position.sub(c); const holder = new THREE.Group(); holder.add(icon); holder.scale.setScalar(1.7 / Math.max(sz.x, sz.y, sz.z));
    g.add(base, holder); g.rotation.x = 0.28;
    scene.add(g);
    return { g, holder, s: 0, sv: 0, target: 0, delay: 0, lift: 0, lv: 0, yaw: 0, yv: 0, hot: false };
  });
}

function size() {
  const r = card.getBoundingClientRect();
  R.setSize(r.width, r.height, false);
  Object.assign(cam, { left: 0, right: r.width, top: 0, bottom: -r.height }); cam.updateProjectionMatrix();
}

// a damped spring: underdamped (a little overshoot) for the pop, critically damped for hover
function spring(t, key, vkey, target, k, d, dt) {
  if (still.matches) { t[key] = target; t[vkey] = 0; return; }
  const a = k * (target - t[key]) - d * t[vkey];
  t[vkey] += a * dt; t[key] += t[vkey] * dt;
}

function loop(now) {
  raf = requestAnimationFrame(loop);
  const dt = Math.min(0.033, (now - last) / 1000); last = now;
  const cr = card.getBoundingClientRect(), T = (now - t0);
  const slots = root.querySelectorAll('.slot');
  let moving = false;
  tiles.forEach((t, i) => {
    const target = T >= t.delay ? t.target : t.s > 0.5 ? 1 : 0;
    spring(t, 's', 'sv', target * (t.hot ? 1.12 : 1), 260, 15, dt);
    spring(t, 'lift', 'lv', t.hot ? 10 : 0, 220, 26, dt);
    spring(t, 'yaw', 'yv', t.hot ? 0.55 : 0, 120, 14, dt);
    const r = slots[i].getBoundingClientRect();
    const bob = still.matches ? 0 : Math.sin(now / 650 + i * 0.9) * 2.2;
    const idle = still.matches ? 0 : Math.sin(now / 1300 + i) * 0.22;
    const px = Math.min(r.width, r.height) * 0.33;
    t.g.position.set(r.left - cr.left + r.width / 2, -(r.top - cr.top + r.height / 2) + t.lift + bob, 0);
    t.g.scale.setScalar(Math.max(0.0001, t.s) * px);
    t.holder.rotation.y = idle + t.yaw;
    if (Math.abs(t.sv) + Math.abs(t.lv) + Math.abs(t.yv) > 0.002) moving = true;
  });
  R.render(scene, cam);
  if (!isOpen && !moving && tiles.every(t => t.s < 0.01)) cancelAnimationFrame(raf);
}

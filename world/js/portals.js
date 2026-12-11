// Things in the world that open the bigger features, now that the menu keeps only the essentials:
//   the train at the station         → the trip to Milano Centrale (from the train's own card, main.js)
//   the recipe book at the market    → recipe quests
//   the lantern in the forest        → Lost! (find a place in the fog)
//   the easel in the art museum      → Sketch a model
//   the poster column in the centre  → the cultural challenges
// Each one is a small model with a floating sun-yellow marker; clicking it shows its name (in the
// language you are learning, with its sound) and a button that opens the feature.
import * as THREE from '../vendor/three.bundle.js';
import { S, langColor, speak, esc } from './state.js';
import { ico } from './ui.js';

let api;
const items = [];
const M = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.7, ...o });

const DEF = [
  // The globe (Atlas) and the telescope (Explore) were taken out of the world: those features stay
  // in the code, but nothing in the village opens them for now.
  // { id: 'atlas', zone: 'school', icon: 'globe', name: { en: 'the globe', it: 'il mappamondo', fr: 'le globe', de: 'der Globus' }, act: 'Open the Atlas', build: globe },
  // { id: 'explore', zone: 'hill', icon: 'telescope', name: { en: 'the telescope', it: 'il cannocchiale', fr: 'la longue-vue', de: 'das Fernrohr' }, act: 'Look at the planet and its cities', build: telescope },
  { id: 'recipes', zone: 'market', icon: 'pot', name: { en: 'the recipe book', it: 'il ricettario', fr: 'le livre de recettes', de: 'das Kochbuch' }, act: 'Choose a recipe', build: lectern },
  { id: 'lost', zone: 'forest', icon: 'cloud', name: { en: 'the lantern', it: 'la lanterna', fr: 'la lanterne', de: 'die Laterne' }, act: 'Play Lost! in the fog', build: lantern },
  { id: 'sketch', zone: 'museum', icon: 'pencil', name: { en: 'the easel', it: 'il cavalletto', fr: 'le chevalet', de: 'die Staffelei' }, act: 'Sketch a model', build: easel },
  { id: 'culture', zone: 'city', icon: 'culture', name: { en: 'the poster column', it: 'la colonna dei manifesti', fr: 'la colonne Morris', de: 'die Litfaßsäule' }, act: 'Cultural challenges', build: column },
];

function canvasTex(w, h, draw) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; draw(cv.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function globe() {
  const g = new THREE.Group();
  const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.55, 0.12, 24), M('#5b3d2a')); foot.position.y = 0.06;
  const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 1.1, 10), M('#5b3d2a')); leg.position.y = 0.6;
  const tex = canvasTex(256, 128, (c, w, h) => {
    c.fillStyle = '#3e8fc2'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#7fae5f';
    for (const [x, y, rx, ry] of [[50, 40, 28, 18], [70, 80, 14, 26], [130, 38, 30, 16], [140, 70, 16, 24], [200, 50, 34, 20], [215, 98, 18, 10]]) { c.beginPath(); c.ellipse(x, y, rx, ry, 0.3, 0, 7); c.fill(); }
  });
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.55, 32, 20), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5 }));
  const tilt = new THREE.Group(); tilt.position.y = 1.75; tilt.rotation.z = 0.41; tilt.add(ball);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.63, 0.03, 8, 40, Math.PI * 1.2), M('#c9a227', { metalness: 0.6, roughness: 0.3 })); ring.rotation.y = Math.PI / 2; ring.rotation.z = -0.6; tilt.add(ring);
  g.add(foot, leg, tilt); g.userData.spin = ball;
  return g;
}
function telescope() {
  const g = new THREE.Group(), wood = M('#6b4a2f');
  for (let i = 0; i < 3; i++) {
    const l = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 1.5, 8), wood);
    const a = i * Math.PI * 2 / 3; l.position.set(Math.cos(a) * 0.3, 0.7, Math.sin(a) * 0.3); l.rotation.set(Math.sin(a) * 0.22, 0, -Math.cos(a) * 0.22); g.add(l);
  }
  const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.18, 1.5, 18), M('#c9a227', { metalness: 0.7, roughness: 0.3 }));
  tube.position.set(0, 1.55, 0.15); tube.rotation.x = 1.15; g.add(tube);
  return g;
}
function lectern() {
  const g = new THREE.Group(), wood = M('#7a5131');
  const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.1, 0.18), wood); post.position.y = 0.55;
  const top = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.06, 0.6), wood); top.position.y = 1.15; top.rotation.x = -0.35;
  const pages = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.05, 0.48), M('#fbf4e2')); pages.position.set(0, 1.2, 0.01); pages.rotation.x = -0.35;
  const cover = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.02, 0.52), M('#a54e2e')); cover.position.set(0, 1.17, 0.01); cover.rotation.x = -0.35;
  g.add(post, top, cover, pages);
  return g;
}
function lantern() {
  const g = new THREE.Group(), iron = M('#2f3a44', { metalness: 0.5 });
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 2.2, 10), iron); post.position.y = 1.1;
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.5, 0.42), new THREE.MeshStandardMaterial({ color: '#ffe28a', emissive: '#ffc93c', emissiveIntensity: 1.2 }));
  box.position.y = 2.45;
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.3, 4), iron); cap.position.y = 2.85; cap.rotation.y = Math.PI / 4;
  g.add(post, box, cap);
  return g;
}
function easel() {
  const g = new THREE.Group(), wood = M('#9a6b3f');
  for (const x of [-0.35, 0.35]) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.9, 0.06), wood); l.position.set(x, 0.95, 0); l.rotation.z = x > 0 ? -0.08 : 0.08; g.add(l); }
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.8, 0.06), wood); back.position.set(0, 0.9, -0.35); back.rotation.x = -0.2; g.add(back);
  const tex = canvasTex(128, 96, (c, w, h) => { c.fillStyle = '#fbf4e2'; c.fillRect(0, 0, w, h); c.fillStyle = '#f2c94c'; c.beginPath(); c.arc(90, 28, 14, 0, 7); c.fill(); c.fillStyle = '#7fae5f'; c.fillRect(0, 62, w, 34); c.fillStyle = '#a54e2e'; c.fillRect(22, 40, 26, 26); });
  const canvas = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.72, 0.04), [wood, wood, wood, wood, new THREE.MeshStandardMaterial({ map: tex }), wood]);
  canvas.position.set(0, 1.35, 0.06); g.add(canvas);
  const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.05, 0.12), wood); shelf.position.set(0, 0.97, 0.06); g.add(shelf);
  return g;
}
function column() {
  const g = new THREE.Group();
  const tex = canvasTex(512, 256, (c, w, h) => {
    const cols = ['#f2c94c', '#a54e2e', '#3e8fc2', '#7fae5f', '#23303d', '#e98b6d'];
    for (let i = 0; i < 8; i++) { c.fillStyle = cols[i % cols.length]; c.fillRect(i * 64 + 4, 10 + (i % 2) * 20, 56, 200); c.fillStyle = '#fbf4e2'; c.fillRect(i * 64 + 12, 40 + (i % 2) * 20, 40, 8); c.fillRect(i * 64 + 12, 56 + (i % 2) * 20, 30, 6); }
  });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 2.6, 32), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8 })); body.position.y = 1.4;
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.9, 0.2, 32), M('#2f5d3a')); base.position.y = 0.1;
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.85, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2), M('#2f5d3a')); cap.position.y = 2.7;
  g.add(base, body, cap);
  return g;
}

function marker(icon) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 128;
  const c = cv.getContext('2d');
  c.fillStyle = '#f2c94c'; c.beginPath(); c.arc(64, 60, 50, 0, 7); c.fill();
  c.beginPath(); c.moveTo(48, 104); c.lineTo(64, 124); c.lineTo(80, 104); c.fill();
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const img = new Image();
  img.onload = () => { c.drawImage(img, 30, 26, 68, 68); tex.needsUpdate = true; };
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(ico(icon).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="68" height="68" ').replace(/currentColor/g, '#23303d'));
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: true }));
  sp.scale.set(0.9, 0.9, 1);
  return sp;
}

function spot(z, salt) {
  let h = 7; for (const ch of z.id + salt) h = (h * 33 + ch.charCodeAt(0)) >>> 0;
  for (let k = 0; k < 80; k++) {
    const a = ((h % 360) + k * 53) * Math.PI / 180, r = z.radius * (0.25 + ((h >> 4) % 25 + k * 9) % 45 / 100);
    const x = z.center[0] + Math.cos(a) * r, zz = z.center[1] + Math.sin(a) * r;
    if (!api.blocked(x, zz) && !api.blocked(x + 1.5, zz) && !api.blocked(x, zz + 1.5) && api.roadDist(x, zz) > 4.5) return [x, zz];
  }
  return [z.center[0] - 4, z.center[1] - 4];
}

export function init(a) {
  api = a;
  for (const d of DEF) {
    const z = api.world.zones.find(x => x.id === d.zone); if (!z) continue;
    const [x, zz] = spot(z, d.id);
    const g = d.build();
    g.position.set(x, api.groundAt(x, zz), zz);
    g.rotation.y = Math.atan2(z.center[0] - x, z.center[1] - zz);
    g.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
    const box = new THREE.Box3().setFromObject(g);
    const mk = marker(d.icon); mk.position.y = box.max.y - g.position.y + 0.8; g.add(mk);
    g.traverse(m => { m.userData.portal = d.id; });
    api.scene.add(g);
    api.collider(x, zz, 0.7);
    items.push({ d, g, mk, top: box.max.y });
  }
}
export const pickList = () => items.flatMap(i => { const l = []; i.g.traverse(m => (m.isMesh || m.isSprite) && l.push(m)); return l; });
export function setVisible(v) { items.forEach(i => (i.g.visible = v)); }
export function tick(t) {
  for (const i of items) {
    i.mk.position.y += Math.sin(t * 2.2 + i.g.position.x) * 0.004;
    if (i.g.userData.spin) i.g.userData.spin.rotation.y = t * 0.4;
  }
}
/** A portal was clicked: its name on a card, said aloud, with the button that opens the feature. */
export function open(id) {
  const it = items.find(i => i.d.id === id); if (!it) return;
  const n = it.d.name[S.lang] || it.d.name.en;
  speak(n);
  const el = api.label(new THREE.Vector3(it.g.position.x, it.top + 0.4, it.g.position.z), {
    html: `<div class="w"><b class="nm">${esc(n)}</b></div><button class="primary portal" data-go style="--c:${langColor(S.lang)}"><i data-ic="${it.d.icon}"></i> ${esc(it.d.act)}</button>`,
    say: () => speak(n),
  });
  el.classList.add('wc');
  el.querySelector('[data-go]').addEventListener('click', ev => { ev.stopPropagation(); el.remove(); api.portal(id); });
}
export const inZone = zid => { const it = items.find(i => i.d.zone === zid); return it ? { id: it.d.id, name: it.d.name } : null; };
export const where = id => { const it = items.find(i => i.d.id === id); return it && [it.g.position.x, it.g.position.z]; };

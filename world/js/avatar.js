// The explorer's character, built from parts that the learner can change in the clothes shop and the
// beauty salon (js/shop.js): skin, eyes, hair colour and style, top, bottom, shoes, hat and glasses.
// The scarf and the backpack keep the colour of the language being learnt. Front is +z.
import * as THREE from '../vendor/three.bundle.js';

export const DEFAULT_LOOK = {
  skin: 'fair', eyes: 'brown', hairColor: 'brown', hairStyle: 'short',
  top: { id: 'tshirt', c: 'white' }, bottom: { id: 'trousers', c: 'blue' }, shoes: { id: 'trainers', c: 'white' },
  head: null, face: null,
};
export const SKIN = { veryfair: '#f3d3bd', fair: '#e6b896', olive: '#c9a178', tanned: '#b07c55', dark: '#7d5236', verydark: '#563622' };
export const HAIR = { blond: '#e3c16f', brown: '#6b4428', black: '#1f1a17', red: '#b5482a', grey: '#a7a7a7', blue: '#3e7bd6', pink: '#e98bb6' };
export const EYES = { blue: '#3f86c9', green: '#4f9a52', brown: '#6b4126', grey: '#7f8c94', dark: '#2a1c14' };
export const COLORS = { red: '#d23b33', blue: '#2f63c4', green: '#3a9a52', yellow: '#f2c94c', black: '#22252b', white: '#f4f1ea', grey: '#8e949b', brown: '#7a4b2a', pink: '#ef8fb6', purple: '#7d4fc0' };

const lam = c => new THREE.MeshLambertMaterial({ color: c });
let scarfMat = lam('#2f6b46');
export function setScarf(c) { scarfMat.color.set(c); }

const cyl = (rt, rb, h, m, seg = 14) => new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m);
const sph = (r, m, ws = 16, hs = 12, ts = 0, tl = Math.PI) => new THREE.Mesh(new THREE.SphereGeometry(r, ws, hs, 0, Math.PI * 2, ts, tl), m);
const box = (w, h, d, m) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
const at = (m, x, y, z) => { m.position.set(x, y, z); return m; };

/** Build the character into `g` (cleared first). `withPack`: the backpack and scarf (off for previews of clothes only). */
export function build(g, look = DEFAULT_LOOK, { withPack = true } = {}) {
  while (g.children.length) g.remove(g.children[0]);
  const L = { ...DEFAULT_LOOK, ...look };
  const skin = lam(SKIN[L.skin] || SKIN.fair), hair = lam(HAIR[L.hairColor] || HAIR.brown);
  const col = it => lam(COLORS[it?.c] || '#cccccc');
  const top = L.top || DEFAULT_LOOK.top, dress = top.id === 'dress';
  const topM = col(top), botM = col(L.bottom), shoeM = col(L.shoes);

  // legs and what covers them
  const bot = dress ? null : (L.bottom || DEFAULT_LOOK.bottom);
  for (const s of [-1, 1]) {
    const longLeg = bot && ['trousers', 'jeans'].includes(bot.id);
    const leg = cyl(0.1, 0.09, 0.5, longLeg ? botM : skin); at(leg, s * 0.13, 0.35, 0); g.add(leg);
    if (bot && bot.id === 'shorts') { const sh = cyl(0.125, 0.12, 0.2, botM); at(sh, s * 0.13, 0.5, 0); g.add(sh); }
    // shoes
    const sid = L.shoes?.id || 'trainers';
    if (sid === 'boots') { const b = cyl(0.11, 0.11, 0.26, shoeM); at(b, s * 0.13, 0.13, 0.02); g.add(b); g.add(at(box(0.2, 0.08, 0.3, shoeM), s * 0.13, 0.04, 0.06)); }
    else if (sid === 'sandals') { g.add(at(box(0.18, 0.04, 0.3, shoeM), s * 0.13, 0.02, 0.05)); g.add(at(box(0.16, 0.06, 0.24, skin), s * 0.13, 0.07, 0.05)); }
    else { const sh = box(0.19, 0.11, 0.32, shoeM); at(sh, s * 0.13, 0.055, 0.05); g.add(sh); if (sid === 'trainers') g.add(at(box(0.2, 0.03, 0.33, lam('#f4f1ea')), s * 0.13, 0.015, 0.05)); }
  }
  // hips: trousers/jeans/shorts/skirt
  if (bot) {
    if (bot.id === 'skirt') g.add(at(cyl(0.3, 0.42, 0.34, botM), 0, 0.5, 0));
    else g.add(at(cyl(0.3, 0.3, 0.2, botM), 0, 0.62, 0));
    if (bot.id === 'jeans') g.add(at(box(0.62, 0.03, 0.62, lam('#3b2a1e')), 0, 0.71, 0));
  }
  // torso
  const torso = cyl(0.3, 0.33, 0.68, topM); at(torso, 0, 1.04, 0); g.add(torso);
  if (dress) g.add(at(cyl(0.32, 0.5, 0.55, topM), 0, 0.5, 0));
  if (top.id === 'shirt') { g.add(at(box(0.05, 0.6, 0.04, lam('#f4f1ea')), 0, 1.04, 0.31)); g.add(at(cyl(0.2, 0.26, 0.08, lam('#f4f1ea')), 0, 1.4, 0)); }
  if (top.id === 'jacket') { g.add(at(box(0.04, 0.62, 0.03, lam('#22252b')), 0, 1.04, 0.325)); for (const s of [-1, 1]) g.add(at(box(0.08, 0.5, 0.03, topM), s * 0.1, 1.12, 0.33)); }
  if (top.id === 'sweater') g.add(at(cyl(0.34, 0.34, 0.08, topM), 0, 0.71, 0));
  // arms
  const longSleeve = ['shirt', 'sweater', 'jacket'].includes(top.id);
  for (const s of [-1, 1]) {
    const arm = new THREE.Group(); arm.position.set(s * 0.4, 1.33, 0); arm.rotation.z = s * 0.14;
    const upper = cyl(0.085, 0.08, 0.3, top.id === 'dress' ? skin : topM); at(upper, 0, -0.15, 0);
    const lower = cyl(0.075, 0.07, 0.3, longSleeve ? topM : skin); at(lower, 0, -0.43, 0);
    const hand = sph(0.08, skin, 10, 8); at(hand, 0, -0.62, 0);
    arm.add(upper, lower, hand); g.add(arm);
  }
  // neck and head
  g.add(at(cyl(0.09, 0.1, 0.12, skin), 0, 1.43, 0));
  const headY = 1.68;
  g.add(at(sph(0.26, skin), 0, headY, 0));
  for (const s of [-1, 1]) {
    g.add(at(sph(0.052, lam('#ffffff'), 10, 8), s * 0.09, headY + 0.03, 0.225));
    g.add(at(sph(0.032, lam(EYES[L.eyes] || EYES.brown), 10, 8), s * 0.09, headY + 0.03, 0.262));
    g.add(at(sph(0.013, lam('#111111'), 6, 6), s * 0.09, headY + 0.03, 0.29));
    g.add(at(sph(0.05, skin, 8, 6), s * 0.255, headY, 0));     // ears
  }
  g.add(at(sph(0.035, skin, 8, 6), 0, headY - 0.03, 0.26));       // nose
  const mouth = box(0.09, 0.018, 0.02, lam('#a0473a')); at(mouth, 0, headY - 0.11, 0.235); g.add(mouth);
  // hair
  const hs = L.hairStyle;
  if (hs !== 'shaved') {
    g.add(at(sph(0.275, hair, 18, 10, 0, Math.PI * 0.5), 0, headY + 0.01, -0.01));                 // cap
    g.add(at(sph(0.272, hair, 18, 10, Math.PI * 0.45, Math.PI * 0.25), 0, headY + 0.01, -0.03));  // back of the head
  } else g.add(at(sph(0.265, lam(new THREE.Color(HAIR[L.hairColor] || HAIR.brown).lerp(new THREE.Color(SKIN[L.skin] || SKIN.fair), 0.55)), 18, 10, 0, Math.PI * 0.42), 0, headY + 0.005, 0));
  if (hs === 'long') { g.add(at(box(0.5, 0.5, 0.14, hair), 0, headY - 0.2, -0.17)); for (const s of [-1, 1]) g.add(at(box(0.08, 0.36, 0.2, hair), s * 0.25, headY - 0.12, -0.02)); }
  if (hs === 'curly') for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2; g.add(at(sph(0.09, hair, 8, 6), Math.cos(a) * 0.25, headY + 0.12 + Math.sin(i * 1.7) * 0.05, Math.sin(a) * 0.25 - 0.03)); }
  if (hs === 'ponytail') { g.add(at(sph(0.06, hair, 8, 6), 0, headY + 0.08, -0.27)); const t = cyl(0.07, 0.03, 0.36, hair, 10); at(t, 0, headY - 0.1, -0.32); t.rotation.x = 0.25; g.add(t); }
  if (hs === 'bun') g.add(at(sph(0.12, hair, 12, 10), 0, headY + 0.29, -0.06));
  // hat
  const hd = L.head;
  if (hd) {
    const hm = col(hd);
    if (hd.id === 'cap') { g.add(at(sph(0.285, hm, 18, 10, 0, Math.PI * 0.5), 0, headY + 0.03, 0)); const v = cyl(0.2, 0.2, 0.025, hm, 18); v.scale.z = 0.7; at(v, 0, headY + 0.06, 0.24); g.add(v); }
    if (hd.id === 'hat') { g.add(at(cyl(0.48, 0.48, 0.03, hm, 24), 0, headY + 0.12, 0)); g.add(at(cyl(0.22, 0.27, 0.24, hm, 18), 0, headY + 0.25, 0)); g.add(at(cyl(0.272, 0.272, 0.05, lam('#22252b'), 18), 0, headY + 0.15, 0)); }
    if (hd.id === 'beanie') { g.add(at(sph(0.29, hm, 18, 10, 0, Math.PI * 0.55), 0, headY + 0.02, 0)); g.add(at(sph(0.07, hm, 8, 6), 0, headY + 0.32, 0)); }
  }
  // glasses
  const fc = L.face;
  if (fc) {
    const fm = col(fc), lensM = fc.id === 'sunglasses' ? new THREE.MeshLambertMaterial({ color: '#1d2127' }) : new THREE.MeshLambertMaterial({ color: '#cfe8f5', transparent: true, opacity: 0.35 });
    for (const s of [-1, 1]) {
      const r = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.012, 6, 16), fm); at(r, s * 0.09, headY + 0.03, 0.29); g.add(r);
      const l = cyl(0.055, 0.055, 0.01, lensM, 14); l.rotation.x = Math.PI / 2; at(l, s * 0.09, headY + 0.03, 0.288); g.add(l);
      const arm = box(0.012, 0.012, 0.26, fm); at(arm, s * 0.17, headY + 0.04, 0.16); g.add(arm);
    }
    g.add(at(box(0.06, 0.012, 0.012, fm), 0, headY + 0.04, 0.29));
  }
  if (withPack) {
    const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.07, 8, 16), scarfMat); scarf.rotation.x = Math.PI / 2; scarf.position.y = 1.4; g.add(scarf);
    g.add(at(box(0.42, 0.5, 0.2, scarfMat), 0, 1.05, -0.4));
  }
  g.traverse(m => { if (m.isMesh) m.castShadow = true; });
  return g;
}

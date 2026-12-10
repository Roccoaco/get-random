// Milan: an exploration zone laid out as the real city. One unit is one metre, x points east and
// -z north, the origin is the Duomo; every landmark (the Blender models from the Painted Front
// Milan map, data built by tools/milan.py) stands at its real latitude and longitude, at its real
// size and bearing. Reach it by train from the village station, from the menu or from the Atlas;
// find your way with the guide (where you are, where things are, in the language you are learning),
// the compass arrow, the minimap and the metro.
import * as THREE from '../vendor/three.bundle.js';
import { S, W, save, speak, toast, esc, announce, langColor } from './state.js';

let api, D = null, built = false, groups = [], on = false, root = null, ground = null, gcan = null, pickables = [], sprites = [], anims = [];
const hash = new Map(), CELL = 24;
const $ = s => document.querySelector(s);

// ------------------------------------------------------------------------------------- materials
// (colours and roughness from the Painted Front Milan materials, src/milan.js)
const MAT = { marble: [0xf2ece6, .45], stone: [0xb0aca2, .85], stucco: [0xe6d6b4, .8], ochre: [0xd8a85a, .85], rose: [0xc88a72, .85], redbrick: [0x9c4a30, .9],
  brick: [0x9c5a3e, .9], terracotta: [0xb0603c, .85], dark: [0x15130f, .9], win: [0x1a2028, .15, .6], glassb: [0x4a8090, .08, .85], steel: [0x3a4048, .4, .7],
  gold: [0xe0b040, .25, .9], bronze: [0x4a5a3a, .45, .6], lead: [0x6a7480, .45, .5], trim: [0xf2eee4, .6], rustic: [0xb0a088, .9], shutter: [0x3a6a44, .7],
  stonel: [0xe0dcd2, .75], stonec: [0xe2ddd2, .7], copper: [0x6a9a88, .5, .4], yellow: [0xf0c020, .6], board: [0x101014, .4], silver: [0xd0d4d8, .3, .6],
  white: [0xf4f4f4, .6], green: [0x2a8a3a, .7], red: [0xc8201a, .45], graphite: [0x3a3a3c, .8], concrete: [0xd8d8d4, .8], leaf: [0x4a7a34, .9],
  grass: [0x3a8a3a, .9], stoneint: [0x9a948a, .7], vaultp: [0xd8ccb0, .8], rib: [0x6a5e50, .6], statue: [0xe8e2d8, .6], floorw: [0xece8e0, .25], floorr: [0x9a3a2e, .3], floorb: [0x242426, .3],
  damask: [0x9a0c18, .55, .1], stucco2: [0xf2e6c8, .5], redv: [0xa8101c, .92], parquet: [0xa8723c, .35], ceil: [0xf4e6c4, .5], stage: [0x3a2a1a, .7], plasterw: [0xf0ece0, .8], redd: [0x6a1010, .8], floorm: [0xd8d0c4, .35], grass2: [0x4a9a44, .9], seatr: [0xb81a1a, .7], seatb: [0x1a3aa0, .7], roofw: [0xe8e8e4, .6], wood: [0x7a5030, .8],
  lawn: [0x4f9a3a, .95], hedge: [0x4a8a3c, .95], gravel: [0xcdbfa4, .95], brickd: [0x7a3a26, .9], granite: [0x8e8a84, .7], marblel: [0xeee8de, .45], marbled: [0xb8b2a6, .55], plaque: [0xd8d2c4, .5], relief: [0xd2ccbe, .55], letters: [0x3a3630, .6] };
const GLOW = { crystal: 0xfff2d8, stainp: 0x8a3ad0, stainy: 0xf0b030, stainr: 0xd84a30, stainb: 0x3a5ae0, staing: 0x3ab060, glow: 0xe0b878, glowc: 0x9fe8ff, glowa: 0xffa020 };
const mats = {};
function matFor(part) {
  if (mats[part]) return mats[part];
  if (GLOW[part] !== undefined) return (mats[part] = new THREE.MeshBasicMaterial({ color: GLOW[part] }));
  if (part === 'glassv') return (mats[part] = new THREE.MeshStandardMaterial({ color: 0xcfe8f0, roughness: 0.05, metalness: 0.3, transparent: true, opacity: 0.32, depthWrite: false, side: THREE.DoubleSide }));
  const d = MAT[part] || [0x999999, 0.8];
  return (mats[part] = new THREE.MeshStandardMaterial({ color: d[0], roughness: d[1], metalness: d[2] || 0, vertexColors: !['lawn', 'gravel'].includes(part), side: THREE.DoubleSide }));
}

// ------------------------------------------------------------------------------------ geography
const lat = z => D.origin.lat - z / D.origin.kz, lon = x => D.origin.lon + x / D.origin.kx;
export const toXZ = (la, lo) => [(lo - D.origin.lon) * D.origin.kx, -(la - D.origin.lat) * D.origin.kz];
export const fmtLL = (x, z) => `${Math.abs(lat(z)).toFixed(5)}° ${lat(z) >= 0 ? 'N' : 'S'}, ${Math.abs(lon(x)).toFixed(5)}° ${lon(x) >= 0 ? 'E' : 'W'}`;
export const inside = (la, lo) => !!D && (([x, z]) => x > D.bounds[0] && x < D.bounds[2] && z > D.bounds[1] && z < D.bounds[3])(toXZ(la, lo));
const segD = (px, pz, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], L = dx * dx + dz * dz, t = L ? Math.max(0, Math.min(1, ((px - a[0]) * dx + (pz - a[1]) * dz) / L)) : 0; return Math.hypot(px - a[0] - t * dx, pz - a[1] - t * dz); };
const lineD = (x, z, pts) => { let d = 1e9; for (let i = 0; i < pts.length - 1; i++) d = Math.min(d, segD(x, z, pts[i], pts[i + 1])); return d; };
const pip = (x, z, pts) => { let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [xi, zi] = pts[i], [xj, zj] = pts[j]; if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c; } return c; };
const inWater = (x, z) => D.water.some(w => (w.w ? lineD(x, z, w.pts) < w.w / 2 : pip(x, z, w.pts)));
const inPark = (x, z) => D.parks.find(p => pip(x, z, p.pts));
const onStreet = (x, z, pad = 0) => D.streets.find(s => lineD(x, z, s.pts) < s.w / 2 + pad);
const noun = (k, l = S.lang) => D.nouns[k]?.[l] || D.nouns[k]?.en || k;
const phrase = (k, l = S.lang) => D.phrases[k]?.[l] || D.phrases[k]?.en || '';
const allSpots = () => [...D.places.filter(p => p.label !== false), ...D.sites];

// --------------------------------------------------------------------------------------- set-up
export async function init(a) {
  api = a;
  try { const r = await fetch(`${W.base}data/milan.json`); if (!r.ok) return; D = await r.json(); } catch { return; }
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-milan]'); if (!b) return;
    const v = b.dataset.milan;
    if (v === 'go') enter(); else if (v === 'home') leave();
  });
  if (S.region === 'milan' && S.milanAt) enter({ x: S.milanAt[0], z: S.milanAt[1] }, true);
}
export const available = () => !!D;
export const isOn = () => on;
/** The button the village station, the menu and the Atlas offer. */
export const trainButton = cls => (D ? `<button class="${cls || 'chip go'}" data-milan="${on ? 'home' : 'go'}"><i data-ic="${on ? 'compass' : 'pin'}"></i> ${on ? 'Train back to the village' : 'Train to Milano Centrale'}</button>` : '');

// the geometry: assets/milan.bin, or the same bytes inside a one-entry zip (how the published artifact keeps it)
async function geometry(url) {
  const zip = await (await fetch(url)).arrayBuffer(), dv = new DataView(zip);
  if (dv.getUint32(0, true) !== 0x04034b50) return zip;
  const size = dv.getUint32(18, true), at = 30 + dv.getUint16(26, true) + dv.getUint16(28, true), raw = new Uint8Array(zip, at, size);
  if (dv.getUint16(8, true) === 0) return raw.slice().buffer;
  return new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer();
}
async function build() {
  const t0 = performance.now();
  const buf = await geometry(/^(\/|https:)/.test(D.bin.path) ? D.bin.path : `${W.base}${D.bin.path}`);
  root = new THREE.Group(); root.name = 'milan'; root.visible = false; api.scene.add(root);
  // landmarks
  const geos = {};
  const geoOf = (id, part, m) => {
    const k = id + '.' + part; if (geos[k]) return geos[k];
    const q = new Int16Array(buf, m.p, m.v * 3), p = new Float32Array(m.v * 3);
    for (let i = 0; i < p.length; i++) p[i] = (q[i] + 32768) / 65535 * m.sp[i % 3] + m.lo[i % 3];
    const ao = new Uint8Array(buf, m.a, m.v), c = new Uint8Array(m.v * 3);
    for (let i = 0; i < m.v; i++) c[i * 3] = c[i * 3 + 1] = c[i * 3 + 2] = 90 + ao[i] * 0.65;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(buf, m.n, m.v * 3), 3, true));
    g.setAttribute('color', new THREE.BufferAttribute(c, 3, true));
    g.setIndex(new THREE.BufferAttribute(m.i32 ? new Uint32Array(buf, m.i, m.ic) : new Uint16Array(buf, m.i, m.ic), 1));
    g.computeBoundingSphere();
    return (geos[k] = g);
  };
  for (const pl of D.places) {
    const parts = D.meshes[pl.id] || {};
    for (const [dx, dz] of pl.copies || [[0, 0]]) {
      const g = new THREE.Group();
      for (const [part, m] of Object.entries(parts)) {
        const mesh = new THREE.Mesh(geoOf(pl.id, part, m), matFor(part));
        if (GLOW[part] === undefined && part !== 'glassv') { mesh.castShadow = true; mesh.receiveShadow = true; }
        mesh.userData.milan = pl; g.add(mesh); pickables.push(mesh);
      }
      const c = Math.cos(pl.ry), s = Math.sin(pl.ry);
      g.position.set(pl.p[0] + (dx * c + dz * s) * pl.s, 0, pl.p[1] + (-dx * s + dz * c) * pl.s);
      g.rotation.y = pl.ry; g.scale.set(pl.s, pl.sy, pl.s);
      root.add(g); groups.push(g);
      if (pl.solid !== false) for (const b of D.colliders[pl.id] || []) addBox(g.position.x, g.position.z, pl.ry, ((b[0] + b[1]) / 2) * pl.s, ((b[4] + b[5]) / 2) * pl.s, ((b[1] - b[0]) / 2) * pl.s, ((b[5] - b[4]) / 2) * pl.s);
      if (pl.id === 'grazie') mural(g, 8.6, 3.9, 14, 5.0, -13.38, 0, paintLastSupper);
      if (pl.id === 'castello') mural(g, 1.45, 1.6, 0, 20.2, 19.95, 0, paintBiscione);
      if (pl.id === 'gae') fountains(g);
      pl.top = new THREE.Box3().setFromObject(g).max.y;
    }
  }
  paintGround(); city(); trees(); signs(); labels();
  built = true;
  console.info(`Milan built in ${Math.round(performance.now() - t0)} ms`);
}
function addBox(ox, oz, ry, lx, lz, hx, hz) {
  const c = Math.cos(ry), s = Math.sin(ry), cx = ox + lx * c + lz * s, cz = oz - lx * s + lz * c;
  const b = { cx, cz, hx, hz, c, s }, r = Math.hypot(hx, hz);
  for (let i = Math.floor((cx - r) / CELL); i <= Math.floor((cx + r) / CELL); i++) for (let j = Math.floor((cz - r) / CELL); j <= Math.floor((cz + r) / CELL); j++) {
    const k = i * 100003 + j; let a = hash.get(k); if (!a) hash.set(k, (a = [])); a.push(b);
  }
}
function mural(g, w, h, lx, ly, lz, ry, draw) {
  const cv = document.createElement('canvas'); cv.width = Math.round(w * 64); cv.height = Math.round(h * 64); draw(cv.getContext('2d'), cv.width, cv.height);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, roughness: 0.9 }));
  m.position.set(lx, ly, lz); m.rotation.y = ry; g.add(m);
}
function fountains(g) {
  const jets = [];
  for (let k = 0; k < 12; k++) { const a = k / 12 * 6.283, j = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.12, 2, 6), new THREE.MeshBasicMaterial({ color: 0xd8f0ff, transparent: true, opacity: 0.7 })); j.position.set(Math.cos(a) * 9.4, 1.5, Math.sin(a) * 9.4); g.add(j); jets.push(j); }
  anims.push(t => jets.forEach((j, i) => { j.scale.y = 0.6 + 0.5 * Math.abs(Math.sin(t * 1.2 + i)); }));
}

// The ground: one painted map of the real street plan (streets, squares, parks, canals) at about 2 m a pixel
function paintGround() {
  const [x0, z0, x1, z1] = D.bounds, Wm = x1 - x0, Hm = z1 - z0, cw = 4096, ch = Math.round(cw * Hm / Wm);
  gcan = document.createElement('canvas'); gcan.width = cw; gcan.height = ch;
  const g = gcan.getContext('2d'), k = cw / Wm, X = x => (x - x0) * k, Z = z => (z - z0) * k;
  gcan.k = k; gcan.X = X; gcan.Z = Z;
  g.fillStyle = '#a39e94'; g.fillRect(0, 0, cw, ch);                    // asphalt between the blocks
  for (let i = 0; i < 26000; i++) { g.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.05)'; g.fillRect(Math.random() * cw, Math.random() * ch, 3, 3); }
  const path = pts => { g.beginPath(); pts.forEach(([x, z], i) => (i ? g.lineTo(X(x), Z(z)) : g.moveTo(X(x), Z(z)))); };
  for (const p of D.parks) { path(p.pts); g.closePath(); g.fillStyle = '#7fae5f'; g.fill(); }
  g.lineCap = g.lineJoin = 'round';
  for (const s of D.streets) { path(s.pts); g.strokeStyle = '#d9d2c4'; g.lineWidth = (s.w + 8) * k; g.stroke(); }
  for (const s of D.streets) { path(s.pts); g.strokeStyle = '#5f5c57'; g.lineWidth = s.w * k; g.stroke(); }
  for (const s of D.streets) { path(s.pts); g.setLineDash([6 * k, 8 * k]); g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 0.6 * k; g.stroke(); g.setLineDash([]); }
  for (const [x, z, r] of D.plazas) { g.fillStyle = '#ddd4c3'; g.beginPath(); g.arc(X(x), Z(z), r * k, 0, 7); g.fill(); }
  for (const w of D.water) {
    path(w.pts); g.fillStyle = g.strokeStyle = '#d9d2c4';
    if (w.w) { g.lineWidth = (w.w + 6) * k; g.stroke(); path(w.pts); g.strokeStyle = '#3f8fb5'; g.lineWidth = w.w * k; g.stroke(); }
    else { g.closePath(); g.lineWidth = 6 * k; g.stroke(); g.fillStyle = '#3f8fb5'; g.fill(); }
  }
  const t = new THREE.CanvasTexture(gcan); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const geo = new THREE.PlaneGeometry(Wm, Hm); geo.rotateX(-Math.PI / 2);
  ground = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map: t }));
  ground.position.set((x0 + x1) / 2, 0, (z0 + z1) / 2); ground.receiveShadow = true; ground.userData.milan = 'ground';
  root.add(ground); pickables.push(ground);
  // water surfaces that catch the light
  const wm = new THREE.MeshPhongMaterial({ color: '#3a86ad', shininess: 90, specular: '#cfefff', transparent: true, opacity: 0.9 });
  for (const w of D.water) {
    let geo2;
    if (!w.w) { const sh = new THREE.Shape(w.pts.map(([x, z]) => new THREE.Vector2(x, -z))); geo2 = new THREE.ShapeGeometry(sh); geo2.rotateX(-Math.PI / 2); }
    else {
      const v = [];
      for (let i = 0; i < w.pts.length - 1; i++) {
        const [ax, az] = w.pts[i], [bx, bz] = w.pts[i + 1], L = Math.hypot(bx - ax, bz - az), nx = -(bz - az) / L * w.w / 2, nz = (bx - ax) / L * w.w / 2;
        v.push(ax + nx, 0, az + nz, bx + nx, 0, bz + nz, bx - nx, 0, bz - nz, ax + nx, 0, az + nz, bx - nx, 0, bz - nz, ax - nx, 0, az - nz);
      }
      geo2 = new THREE.BufferGeometry(); geo2.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); geo2.computeVertexNormals();
    }
    const m = new THREE.Mesh(geo2, wm); m.position.y = 0.06; m.material.side = THREE.DoubleSide; m.userData.milan = 'ground'; root.add(m);
    anims.push(t2 => { m.position.y = 0.06 + Math.sin(t2 * 0.8) * 0.02; });
  }
}

// The rest of the city: blocks of palazzi in Milan yellow, ochre and rose, turned to the nearest street
function city() {
  const [x0, z0, x1, z1] = D.bounds, STEP = 64, spots = [];
  const near = D.places.map(p => [p.p[0], p.p[1], p.r || 0]);
  const gae = D.places.find(p => p.id === 'gae')?.p || [0, -2167];
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let x = x0 + 40; x < x1 - 40; x += STEP) for (let z = z0 + 40; z < z1 - 40; z += STEP) {
    const px = x + (rnd() - 0.5) * 14, pz = z + (rnd() - 0.5) * 14;
    if (inPark(px, pz) || inWater(px, pz) || onStreet(px, pz, 30)) continue;
    if (D.water.some(w => (w.w ? lineD(px, pz, w.pts) < w.w / 2 + 34 : false))) continue;
    if (D.plazas.some(([a, b, r]) => Math.hypot(px - a, pz - b) < r + 30)) continue;
    if (near.some(([a, b, r]) => Math.hypot(px - a, pz - b) < r + 20)) continue;
    let ang = Math.atan2(pz, px), bd = 160;     // radial plan by default; the nearest street's direction when close
    for (const s of D.streets) for (let i = 0; i < s.pts.length - 1; i++) { const d = segD(px, pz, s.pts[i], s.pts[i + 1]); if (d < bd) { bd = d; ang = Math.atan2(s.pts[i + 1][1] - s.pts[i][1], s.pts[i + 1][0] - s.pts[i][0]); } }
    const dg = Math.hypot(px - gae[0], pz - gae[1]), far = Math.hypot(px, pz);
    const h = dg < 600 ? 28 + rnd() * 70 : far > 2600 ? 14 + rnd() * 26 : 17 + rnd() * 10;
    spots.push([px, pz, -ang, 36 + rnd() * 16, 36 + rnd() * 16, h, Math.floor(rnd() * 6)]);
  }
  const fac = document.createElement('canvas'); fac.width = 256; fac.height = 256;
  const g = fac.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 256, 256);
  for (let r = 0; r < 6; r++) for (let c = 0; c < 8; c++) { g.fillStyle = '#3c4148'; g.fillRect(c * 32 + 10, r * 42 + 12, 12, 22); g.fillStyle = '#5e8a64'; g.fillRect(c * 32 + 5, r * 42 + 12, 4, 22); g.fillRect(c * 32 + 23, r * 42 + 12, 4, 22); }
  g.fillStyle = '#d9cfbd'; g.fillRect(0, 250, 256, 6);
  const ft = new THREE.CanvasTexture(fac); ft.colorSpace = THREE.SRGBColorSpace;
  const wall = new THREE.MeshLambertMaterial({ map: ft }), roof = new THREE.MeshLambertMaterial({ color: '#c58a6a' });
  const geo = new THREE.BoxGeometry(1, 1, 1); geo.translate(0, 0.5, 0);
  const im = new THREE.InstancedMesh(geo, [wall, wall, roof, roof, wall, wall], spots.length);
  const PAL = ['#e6c98e', '#e9d6ad', '#d9a27f', '#efe2c4', '#e3be8a', '#cfc7b8'].map(c => new THREE.Color(c));
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0);
  spots.forEach(([x, z, a, w, d, h, ci], i) => {
    m4.compose(new THREE.Vector3(x, 0, z), q.setFromAxisAngle(Y, a), new THREE.Vector3(w, h, d)); im.setMatrixAt(i, m4); im.setColorAt(i, PAL[ci]);
    addBox(x, z, a, 0, 0, w / 2, d / 2);
  });
  im.receiveShadow = true; im.userData.milan = 'block'; root.add(im); pickables.push(im);
}
function trees() {
  const pts = []; let seed = 3; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (const p of D.parks) {
    const xs = p.pts.map(q => q[0]), zs = p.pts.map(q => q[1]);
    for (let i = 0; i < 900 && pts.length < 1400; i++) { const x = Math.min(...xs) + rnd() * (Math.max(...xs) - Math.min(...xs)), z = Math.min(...zs) + rnd() * (Math.max(...zs) - Math.min(...zs)); if (pip(x, z, p.pts) && rnd() < 0.5 && !D.places.some(pl => Math.hypot(x - pl.p[0], z - pl.p[1]) < (pl.r || 0) * 0.7)) pts.push([x, z, 0.8 + rnd() * 0.6]); }
  }
  for (const s of D.streets) if (s.w >= 26) for (let i = 0; i < s.pts.length - 1; i++) {   // the tree-lined avenues of the old walls
    const [ax, az] = s.pts[i], [bx, bz] = s.pts[i + 1], L = Math.hypot(bx - ax, bz - az), nx = -(bz - az) / L, nz = (bx - ax) / L;
    for (let t = 0; t < L; t += 22) for (const side of [-1, 1]) pts.push([ax + (bx - ax) * t / L + nx * side * (s.w / 2 + 3), az + (bz - az) * t / L + nz * side * (s.w / 2 + 3), 0.75]);
  }
  const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.25, 0.35, 3, 6).translate(0, 1.5, 0), new THREE.MeshLambertMaterial({ color: '#6b4f36' }), pts.length);
  const crown = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(3.2, 0).translate(0, 5.6, 0), new THREE.MeshLambertMaterial({ color: '#4d8a3c', flatShading: true }), pts.length);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color();
  pts.forEach(([x, z, s], i) => { m4.compose(new THREE.Vector3(x, 0, z), q, new THREE.Vector3(s, s, s)); trunk.setMatrixAt(i, m4); crown.setMatrixAt(i, m4); crown.setColorAt(i, c.setHSL(0.27 + Math.random() * 0.06, 0.45, 0.32 + Math.random() * 0.1)); });
  root.add(trunk, crown);
}
// Red "M" signs at the metro entrances
function signs() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 128; const g = cv.getContext('2d');
  g.fillStyle = '#d3242b'; g.beginPath(); g.roundRect(4, 4, 120, 120, 18); g.fill(); g.fillStyle = '#fff'; g.font = '900 92px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('M', 64, 70);
  const mt = new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv) }), pole = new THREE.MeshLambertMaterial({ color: '#2b2b2b' });
  for (const m of D.metro) {
    const s = new THREE.Sprite(mt); s.scale.set(2.4, 2.4, 1); s.position.set(m.p[0], 4.6, m.p[1]); s.userData.milan = { metro: m }; root.add(s); pickables.push(s);
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 3.4), pole); p.position.set(m.p[0], 1.7, m.p[1]); root.add(p);
  }
}
// Names that float over the landmarks, always the same size on screen, so they can be seen from afar
function labels() {
  for (const p of allSpots()) {
    const cv = document.createElement('canvas'), g = cv.getContext('2d'), f = '700 34px "Barlow Condensed", "Arial Narrow", system-ui, sans-serif';
    g.font = f; const w = Math.ceil(g.measureText(p.name).width) + 40; cv.width = w; cv.height = 56;
    g.fillStyle = 'rgba(255,252,245,.94)'; g.beginPath(); g.roundRect(2, 2, w - 4, 52, 26); g.fill(); g.strokeStyle = '#c9b48a'; g.lineWidth = 3; g.stroke();
    g.font = f; g.fillStyle = '#2a2622'; g.textBaseline = 'middle'; g.fillText(p.name, 20, 30);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), sizeAttenuation: false, depthTest: false, fog: false, transparent: true }));
    s.userData.h = 0.034; s.userData.aspect = w / 56; s.renderOrder = 10;
    s.position.set(p.p[0], (p.top || 12) + 10, p.p[1]); s.userData.milan = p; s.userData.label = true;
    root.add(s); sprites.push(s); pickables.push(s);
  }
}

// ----------------------------------------------------------------------------- enter and leave
let entering = false;
/** Travel to Milan: by default to Milano Centrale; or to { lat, lon } or { x, z } in the zone. */
export async function enter(at, quiet) {
  if (!D || entering) return;
  entering = true;
  try {
    if (!quiet) wipe('MILANO', 'Centrale', fmtLL(...D.spawn));
    if (!built) { toast('Building Milan… 8 MB of landmarks', 2400); await build(); }
    let [x, z] = D.spawn;
    if (at?.lat !== undefined) [x, z] = toXZ(at.lat, at.lon);
    else if (at?.x !== undefined) [x, z] = [at.x, at.z];
    if (blocked(x, z)) [x, z] = freeNear(x, z);
    api.closeOverlays?.();
    on = true; root.visible = true; api.setRegion('milan');
    api.teleport(x, z, true);
    const duomo = D.places.find(p => p.id === 'duomo').p;
    api.P.camYaw = Math.atan2(x - duomo[0], z - duomo[1]);
    api.setTarget(at ? null : duomo, true);
    S.region = 'milan'; S.milanAt = [x, z]; save();
    seen.clear(); place = undefined; panelKey = '';
    if (!quiet) { speak(phrase('arrive')); announce(`${phrase('arrive')} ${fmtLL(x, z)}`); }
  } finally { entering = false; }
}
export function leave() {
  if (!on) return;
  wipe('VILLAGE', 'Train from Milano Centrale', '');
  on = false; root.visible = false; api.setRegion('village');
  const st = api.world.zones.find(z => z.id === 'station');
  api.teleport(st ? st.center[0] - 6 : 0, st ? st.center[1] - 10 : 0); api.setTarget(null);
  S.region = null; save();
}
function wipe(big, mid, small) {
  const w = $('#wipe'); if (!w) return;
  w.style.setProperty('--c', '#b0603c');
  w.innerHTML = `<div><b>${esc(big)}</b><span>${esc(mid)}</span><small>${esc(small)}</small></div>`;
  w.classList.remove('go'); void w.offsetWidth; w.classList.add('go');
}
function freeNear(x, z) {
  for (let r = 4; r < 400; r += 4) for (let a = 0; a < 6.28; a += 0.4) { const nx = x + Math.cos(a) * r, nz = z + Math.sin(a) * r; if (!blocked(nx, nz)) return [nx, nz]; }
  return D.spawn;
}

// ------------------------------------------------------------------------------ walking hooks
export const groundAt = () => 0;
export function blocked(x, z) {
  const B = D.bounds; if (x < B[0] + 20 || x > B[2] - 20 || z < B[1] + 20 || z > B[3] - 20) return true;
  if (inWater(x, z) && !onStreet(x, z, 2) && !D.places.some(p => p.id === 'footbridge' && Math.hypot(x - p.p[0], z - p.p[1]) < 14)) return true;
  const a = hash.get(Math.floor(x / CELL) * 100003 + Math.floor(z / CELL)); if (!a) return false;
  for (const b of a) {
    const dx = x - b.cx, dz = z - b.cz, lx = dx * b.c - dz * b.s, lz = dx * b.s + dz * b.c;
    if (Math.abs(lx) < b.hx + 0.35 && Math.abs(lz) < b.hz + 0.35) return true;
  }
  return false;
}
export const pickList = () => pickables;

// ------------------------------------------------------------------------- what you click on
export function learn(hit) {
  const u = hit.object.userData.milan, P = hit.point;
  let title, name = '', sub = '', say = [];
  if (u?.metro) return metroCard(u.metro, P);
  if (u === 'ground' || u === 'block') {
    const x = P.x, z = P.z, w = D.water.find(q => (q.w ? lineD(x, z, q.pts) < q.w / 2 + 1 : pip(x, z, q.pts))), pk = inPark(x, z), st = onStreet(x, z, 3);
    const pz = D.plazas.find(([a, b, r]) => Math.hypot(x - a, z - b) < r);
    const k = u === 'block' ? 'house' : w ? 'canal' : pk ? 'park' : pz ? 'square' : 'street';
    title = noun(k); name = u === 'block' ? 'Palazzo' : w ? w.name : pk ? pk.name : st ? st.name : pz ? 'Piazza' : '';
    sub = fmtLL(x, z);
  } else {
    title = noun(u.noun); name = u.name; sub = u.sub;
  }
  say = [[title, S.lang], [name, 'it']];
  speak(title);
  api.label(new THREE.Vector3(P.x, P.y + 1.2, P.z), {
    html: `<div class="w"><span class="lg">${S.lang.toUpperCase()}</span>${esc(title)}</div><div class="row"><span class="gloss">${esc(name)}</span></div>${sub ? `<div class="row small">${esc(sub)}</div>` : ''}`,
    say: () => say.forEach(([t, l]) => t && speak(t, l)),
  });
  if (u && u !== 'ground' && u !== 'block' && !u.metro) discover(u);
}
function metroCard(m, P) {
  const d = Math.hypot(api.P.x - m.p[0], api.P.z - m.p[1]);
  speak(noun('metro'));
  api.label(new THREE.Vector3(P.x, P.y + 1, P.z), {
    html: `<div class="w"><span class="lg">${S.lang.toUpperCase()}</span>${esc(noun('metro'))}</div><div class="row"><span class="gloss">${esc(m.name)} · ${esc(m.lines)}</span></div>
      <div class="row small">${d < 60 ? 'Pick a station in the guide to ride.' : `Walk to the entrance (${Math.round(d)} m) to ride.`}</div>`,
    say: () => { speak(noun('metro')); speak(m.name, 'it'); },
  });
  if (d < 60) { panel(); $('#zone [data-ride]')?.focus(); }
}

// ------------------------------------------------------------------------------ the guide panel
const seen = new Set(); let place, panelKey = '';
function discover(p) {
  S.milanSeen ||= [];
  if (!S.milanSeen.includes(p.id)) { S.milanSeen.push(p.id); save(); toast(`Discovered: ${p.name} (${S.milanSeen.length} of ${allSpots().length})`); }
}
const dist = (p, P) => Math.hypot(p.p[0] - P.x, p.p[1] - P.z);
const fmtD = d => (d >= 1000 ? (d / 1000).toFixed(1) + ' km' : Math.round(d) + ' m');
function compass(dx, dz) {
  const a = (Math.atan2(dx, -dz) / Math.PI * 180 + 360) % 360;   // bearing: 0 north, 90 east
  return phrase(['n', 'e', 's', 'w'][Math.round(a / 90) % 4]);
}
function relative(dx, dz, P) {
  const fx = -Math.sin(P.camYaw), fz = -Math.cos(P.camYaw), L = Math.hypot(dx, dz) || 1;
  const dot = (dx * fx + dz * fz) / L, cr = (fx * dz - fz * dx) / L;
  return dot > 0.8 ? phrase('ahead') : dot < -0.6 ? phrase('behind') : cr > 0 ? phrase('right') : phrase('left');
}
let goal = null;
function nearestMetro(P) { let b = null, bd = 1e9; for (const m of D.metro) { const d = dist(m, P); if (d < bd) { bd = d; b = m; } } return [b, bd]; }
/** Rebuild the guide (when the place changes or something is chosen). */
function panel() {
  const el = $('#zone'), P = api.P, here = place;
  const [m, md] = nearestMetro(P);
  const spots = allSpots().slice().sort((a, b) => dist(a, P) - dist(b, P));
  el.style.setProperty('--c', '#b0603c');
  el.innerHTML = `<div class="zn">${here ? esc(here.name) : 'Milano'}<button data-msay title="Say it"><i data-ic="speaker"></i></button></div>
    <div class="ph">${here ? `<b>${esc(noun(here.noun))}</b> · ${esc(here.sub)}` : esc(phrase('here'))}</div>
    <div class="ph gl"><span class="mono" data-mll>${fmtLL(P.x, P.z)}</span></div>
    <div class="mgoal" data-mgoal></div>
    <div class="chips">
      <label class="chip sel"><i data-ic="compass"></i><select data-mgo aria-label="Find your way to"><option value="">Find your way to…</option>${spots.map(p => `<option value="${p.id}" ${goal?.id === p.id ? 'selected' : ''}>${esc(p.name)} · ${fmtD(dist(p, P))}</option>`).join('')}</select></label>
      ${md < 60 ? `<label class="chip sel"><i data-ic="play"></i><select data-ride aria-label="Ride the metro from ${esc(m.name)}"><option value="">Metro from ${esc(m.name)}…</option>${D.metro.filter(x => x !== m).map(x => `<option value="${esc(x.name)}">${esc(x.name)} · ${x.lines}</option>`).join('')}</select></label>`
        : `<button class="chip go" data-mnear><i data-ic="pin"></i> Metro ${esc(m.name)} · ${fmtD(md)}</button>`}
      <button class="chip" data-mcopy><i data-ic="copy"></i> Copy coordinates</button>
      ${here?.id === 'centrale' ? trainButton() : ''}
    </div>
    <div class="note">${(S.milanSeen || []).length} of ${allSpots().length} places discovered · real distances, north is up on the map</div>`;
  el.classList.add('show');
  goalLine();
}
function goalLine() {
  const g = $('#zone [data-mgoal]'); if (!g) return;
  if (!goal) { g.textContent = ''; return; }
  const P = api.P, dx = goal.p[0] - P.x, dz = goal.p[1] - P.z, d = Math.hypot(dx, dz);
  g.innerHTML = d < (goal.r || 40) * 0.8 ? `<span><b>${esc(goal.name)}</b>: ${esc(phrase('here'))}</span>` : `<span><b>${esc(goal.name)}</b>: ${fmtD(d)}, ${esc(compass(dx, dz))} · ${esc(relative(dx, dz, P))}</span> <button class="ib soft sm" data-mwhere title="Ask the way"><i data-ic="speaker"></i></button>`;
}
export function onZoneClick(e) {
  const t = e.target;
  if (t.closest('[data-msay]')) { if (place) { speak(noun(place.noun)); speak(place.name, 'it'); } else speak('Milano', 'it'); }
  if (t.closest('[data-mcopy]')) copy(`${lat(api.P.z).toFixed(5)}, ${lon(api.P.x).toFixed(5)}`);
  if (t.closest('[data-mnear]')) { const [m] = nearestMetro(api.P); goal = { id: 'metro', name: `Metro ${m.name}`, p: m.p, r: 50 }; api.setTarget(m.p, true); panel(); }
  if (t.closest('[data-mwhere]') && goal) { speak(phrase('where').replace('{p}', goal.name)); const P = api.P; speak(relative(goal.p[0] - P.x, goal.p[1] - P.z, P)); }
}
export function onZoneChange(e) {
  const t = e.target;
  if (t.matches('[data-mgo]')) {
    const p = allSpots().find(q => q.id === t.value); goal = p || null; api.setTarget(p ? p.p : null, true);
    if (p) { speak(phrase('where').replace('{p}', p.name)); announce(`${p.name}: ${fmtD(dist(p, api.P))}`); }
    goalLine();
  }
  if (t.matches('[data-ride]') && t.value) {
    const m = D.metro.find(q => q.name === t.value); if (!m) return;
    wipe('M', `${m.name} · ${m.lines}`, fmtLL(...m.p));
    const [x, z] = freeNear(m.p[0] + 6, m.p[1] + 6); api.teleport(x, z, true); place = undefined; panelKey = ''; setTimeout(() => banner(true), 50);
    speak(m.name, 'it');
  }
}
async function copy(text) {
  let ok = false;
  try { await navigator.clipboard.writeText(text); ok = true; } catch {
    const ta = document.createElement('textarea'); ta.value = text; ta.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(ta); ta.select();
    try { ok = document.execCommand('copy'); } catch { /* blocked */ } ta.remove();
  }
  toast(ok ? `Copied: ${text}` : `Copy this: ${text}`, 3000);
}
/** Called every few frames by the main loop instead of the village zone banner. */
export function banner(force) {
  const P = api.P; let best = null, bd = 1e9;
  for (const p of allSpots()) { const d = dist(p, P) / (p.r || 50); if (d < 1 && d < bd) { bd = d; best = p; } }
  const [m, md] = nearestMetro(P), key = `${best?.id}|${m.name}|${md < 60}`;
  if (key !== panelKey || force) {
    panelKey = key;
    place = best;
    if (best && !seen.has(best.id)) { seen.add(best.id); discover(best); speak(noun(best.noun)); }
    panel();
  } else {
    const ll = $('#zone [data-mll]'); if (ll) ll.textContent = fmtLL(P.x, P.z);
    goalLine();
  }
  S.milanAt = [P.x, P.z];
}
export function tick(t, camera) {
  for (const f of anims) f(t);
  for (const g of groups) {    // beyond the haze a landmark is not drawn; the skyline towers stay
    const d = Math.hypot(g.position.x - camera.position.x, g.position.z - camera.position.z);
    g.visible = d < (g.userData.far ||= Math.max(1500, (g.scale.y * 40) * 14));
  }
  const h = innerHeight, cpos = camera.position;
  for (const s of sprites) {
    const d = Math.hypot(s.position.x - cpos.x, s.position.z - cpos.z), isGoal = goal && s.userData.milan.id === goal.id;
    s.material.opacity = isGoal ? 1 : Math.max(0, Math.min(1, (1800 - d) / 600)) * (d < 40 ? d / 40 : 1);
    s.visible = s.material.opacity > 0.02;
    const k = s.userData.h * (h < 600 ? 1.3 : 1); s.scale.set(k * s.userData.aspect * h / innerWidth, k, 1);
  }
}
export function minimap(g, size, P, target, big) {
  const span = big ? Math.max(D.bounds[2] - D.bounds[0], D.bounds[3] - D.bounds[1]) : 1400;
  const cx = big ? (D.bounds[0] + D.bounds[2]) / 2 : P.x, cz = big ? (D.bounds[1] + D.bounds[3]) / 2 : P.z, sc = size / span;
  const X = x => (x - cx) * sc + size / 2, Z = z => (z - cz) * sc + size / 2;
  g.fillStyle = '#a39e94'; g.fillRect(0, 0, size, size);
  if (gcan) g.drawImage(gcan, gcan.X(cx - span / 2), gcan.Z(cz - span / 2), span * gcan.k, span * gcan.k, 0, 0, size, size);
  g.font = `600 ${big ? 12 : 10}px system-ui`; g.textAlign = 'center';
  for (const m of D.metro) { const x = X(m.p[0]), z = Z(m.p[1]); if (x < -5 || z < -5 || x > size + 5 || z > size + 5) continue; g.fillStyle = '#d3242b'; g.fillRect(x - 4, z - 4, 8, 8); g.fillStyle = '#fff'; g.font = '800 7px system-ui'; g.fillText('M', x, z + 3); }
  g.font = `600 ${big ? 12 : 10}px system-ui`;
  for (const p of allSpots()) {
    const x = X(p.p[0]), z = Z(p.p[1]); if (x < -20 || z < -20 || x > size + 20 || z > size + 20) continue;
    const known = (S.milanSeen || []).includes(p.id);
    g.fillStyle = known ? '#b0603c' : '#fff'; g.strokeStyle = '#3a2a1a'; g.lineWidth = 1.5; g.beginPath(); g.arc(x, z, 4, 0, 7); g.fill(); g.stroke();
    if (big || p === place) { g.fillStyle = '#1d1b19'; g.fillText(p.name.replace(/^(Teatro alla|Pinacoteca di|Monumento a) /, ''), x, z - 7); }
  }
  if (target) { g.strokeStyle = '#e53935'; g.lineWidth = 2; g.beginPath(); g.arc(X(target[0]), Z(target[1]), 7, 0, 7); g.stroke(); }
  g.save(); g.translate(X(P.x), Z(P.z)); g.rotate(-P.camYaw);
  g.fillStyle = langColor(S.lang); g.beginPath(); g.moveTo(0, -7); g.lineTo(5, 5); g.lineTo(-5, 5); g.fill(); g.restore();
  g.fillStyle = '#1d1b19'; g.font = '700 11px system-ui'; g.textAlign = 'left'; g.fillText('N ↑', 6, 14);
  const bar = big ? 1000 : 200; g.fillRect(size - 8 - bar * sc, size - 10, bar * sc, 3); g.textAlign = 'right'; g.font = '600 10px system-ui'; g.fillText(fmtD(bar), size - 8, size - 14);
}

// ------------------------------------------------- painted panels (from the Painted Front Milan map)
const R = (a, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
function paintLastSupper(c, w, h) {
  const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#4a3a2a'); g.addColorStop(1, '#2a2018'); c.fillStyle = g; c.fillRect(0, 0, w, h);
  c.fillStyle = '#3a2c20'; c.beginPath(); c.moveTo(0, 0); c.lineTo(w * .3, h * .18); c.lineTo(w * .3, h * .62); c.lineTo(0, h * .8); c.fill(); c.beginPath(); c.moveTo(w, 0); c.lineTo(w * .7, h * .18); c.lineTo(w * .7, h * .62); c.lineTo(w, h * .8); c.fill();
  for (let i = 0; i < 4; i++) { c.fillStyle = '#5a4630'; c.fillRect(w * (.04 + i * .065), h * (.2 + i * .02), w * .04, h * .38); c.fillRect(w * (.92 - i * .065), h * (.2 + i * .02), w * .04, h * .38); }
  c.fillStyle = '#c8b890'; c.fillRect(w * .3, h * .18, w * .4, h * .44);
  for (const x of [.37, .47, .57]) { const s = c.createLinearGradient(0, h * .22, 0, h * .5); s.addColorStop(0, '#bcd8e4'); s.addColorStop(1, '#e8eef0'); c.fillStyle = s; c.fillRect(w * x, h * .24, w * .06, h * .3); }
  c.fillStyle = '#e8e2d2'; c.fillRect(w * .06, h * .62, w * .88, h * .1); c.fillStyle = '#b8b0a0'; c.fillRect(w * .06, h * .72, w * .88, h * .2);
  const cols = ['#8a3a2a', '#3a5a7a', '#a87a3a', '#5a6a3a', '#7a3a5a', '#3a4a6a', '#c04020', '#3a6a8a', '#8a6a3a', '#4a5a3a', '#7a4a3a', '#5a3a6a', '#a05a30'];
  for (let i = 0; i < 13; i++) {
    const x = w * (.1 + i * .066 + (i > 6 ? .01 : 0) - (i < 6 ? .01 : 0)), cx = i === 6, y = h * (cx ? .4 : .42 + (i % 3) * .015), lean = (i % 3 - 1) * w * .01;
    c.fillStyle = cols[i]; c.beginPath(); c.moveTo(x - w * .03, h * .64); c.lineTo(x + lean - w * .018, y + h * .06); c.lineTo(x + lean + w * .018, y + h * .06); c.lineTo(x + w * .03, h * .64); c.fill();
    if (cx) { c.fillStyle = '#2a4a8a'; c.fillRect(x - w * .03, h * .5, w * .025, h * .14); c.fillStyle = '#b02a1a'; c.fillRect(x + w * .005, h * .5, w * .025, h * .14); }
    c.fillStyle = '#c89a78'; c.beginPath(); c.arc(x + lean, y + h * .03, w * .012, 0, 6.283); c.fill();
  }
  c.fillStyle = 'rgba(80,70,60,.35)'; for (let i = 0; i < 900; i++) c.fillRect(R(w), R(h), R(1, 4), R(1, 3));
}
function paintBiscione(c, w, h) {
  c.fillStyle = '#c9a038'; c.fillRect(0, 0, w, h);
  c.fillStyle = '#f4f2ec'; c.beginPath(); c.moveTo(w * .1, h * .08); c.lineTo(w * .9, h * .08); c.lineTo(w * .9, h * .55); c.quadraticCurveTo(w * .9, h * .88, w * .5, h * .95); c.quadraticCurveTo(w * .1, h * .88, w * .1, h * .55); c.closePath(); c.fill();
  c.strokeStyle = '#1f4fa8'; c.lineWidth = w * .085; c.lineCap = 'round'; c.beginPath(); c.moveTo(w * .5, h * .86);
  for (let k = 0; k < 6; k++) c.quadraticCurveTo(w * (k % 2 ? .22 : .78), h * (.8 - k * .1), w * .5, h * (.75 - k * .1));
  c.stroke();
  c.fillStyle = '#1f4fa8'; c.beginPath(); c.ellipse(w * .5, h * .2, w * .09, h * .06, 0, 0, 7); c.fill();
  c.fillStyle = '#c42018'; c.beginPath(); c.ellipse(w * .63, h * .23, w * .05, h * .025, -.5, 0, 7); c.fill();
}

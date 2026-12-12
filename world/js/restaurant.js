// The trattoria: a real building you walk into, with a waiter who takes your order.
//
// Outside: walls, windows, a sign over the door, a pitched tiled roof. Inside: a terracotta floor, a bar with
// bottles, four laid tables with chairs, a chalkboard menu written in the language you are learning,
// warm lamps, and Sara, the waiter. When you are inside, the roof lifts off and the walls between you
// and the camera turn see-through, so you can always see where you are going.
//
// Ordering is a practice conversation (data/restaurant.json): Sara speaks, you answer by choosing what
// to say or by choosing dishes from the menu (your sentence is built from them), and, where the
// browser can listen, you can say your line aloud and see what it heard. At the end the dishes arrive
// on your table and Sara tells you the bill, which you have to understand by ear.
import { dishPic } from './dishes.js';
import * as THREE from '../vendor/three.bundle.js';
import { S, W, save, langColor, speak, toast, esc, announce, close as near } from './state.js';
import { buildKit } from './kits.js';
import { openPanel, closePanels } from './activities.js';

let api, R = null;                                  // R: data/restaurant.json
const $ = s => document.querySelector(s);
// footprint of the building (world coordinates): the restaurant zone is centred at (-15, 80)
const B = { cx: -15, cz: 82, hw: 9, hd: 8, h: 4.2, door: 1.25, t: 0.3 };
const inside = (x, z, m = 0) => Math.abs(x - B.cx) < B.hw - m && Math.abs(z - B.cz) < B.hd - m;
let signTex, floorY = 0, roof, walls = {}, group, board, boardTex, tables = [], served = [], light;

/** Called before the world is built: the restaurant's tables, plates and waiter move indoors (built
 *  here), and the noticeboard that stood where the building now stands moves outside the door. */
export function prepare(world, heightAt) {
  const claimed = new Set(['table', 'plate', 'glass', 'menu', 'pizza', 'person', 'chair']);
  world.objects = world.objects.filter(o => !(o.zone === 'restaurant' && claimed.has(o.k)));
  for (const o of world.objects) if (o.zone === 'restaurant' && o.v === 'noticeboard') { o.p = [B.cx + B.hw + 3, heightAt(B.cx + B.hw + 3, B.cz - 5), B.cz - 5]; o.yaw = Math.PI / 2; }
  const zr = world.zones.find(z => z.id === 'restaurant'); if (zr) zr.signShift = 4.5;
  let top = -1e9;
  for (let x = -B.hw; x <= B.hw; x += 1) for (let z = -B.hd; z <= B.hd; z += 1) top = Math.max(top, heightAt(B.cx + x, B.cz + z));
  floorY = top + 0.06;
}
export const floorAt = (x, z) => (inside(x, z, -0.2) ? floorY : null);
export const isInside = (x, z) => inside(x, z, 0.1);

function tex(w, h, draw, rep) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; draw(cv.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...rep); }
  return t;
}
const mat = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.85, ...o });

function build() {
  group = new THREE.Group(); group.position.set(B.cx, floorY, B.cz);
  const { hw, hd, h, t, door } = B;
  // floor: terracotta tiles
  const tiles = tex(256, 256, (c, w) => {
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { c.fillStyle = (i + j) % 2 ? '#c56b45' : '#b85f3c'; c.fillRect(i * 64, j * 64, 64, 64); }
    c.strokeStyle = '#e8d3b8'; c.lineWidth = 3; for (let k = 0; k <= 4; k++) { c.beginPath(); c.moveTo(k * 64, 0); c.lineTo(k * 64, w); c.stroke(); c.beginPath(); c.moveTo(0, k * 64); c.lineTo(w, k * 64); c.stroke(); }
  }, [hw / 2, hd / 2]);
  const floor = new THREE.Mesh(new THREE.BoxGeometry(hw * 2, 0.12, hd * 2), new THREE.MeshStandardMaterial({ map: tiles, roughness: 0.9 }));
  floor.position.y = -0.06; floor.receiveShadow = true; group.add(floor);
  // a step up to the door
  const step = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.3, door * 2 + 0.6), mat('#cfc6b4')); step.position.set(hw + 0.6, -0.12, 0); group.add(step);
  // walls: plaster outside, warm cream inside (one material each, so they can fade separately)
  const plaster = () => mat('#efe2c8');
  const wallBox = (w, d, x, z, name, parent = group) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), plaster()); m.position.set(x, h / 2, z); m.castShadow = m.receiveShadow = true;
    m.userData.wall = name; parent.add(m); (walls[name] ||= []).push(m); return m;
  };
  wallBox(hw * 2 + t, t, 0, -hd, 'n'); wallBox(hw * 2 + t, t, 0, hd, 's'); wallBox(t, hd * 2, -hw, 0, 'w');
  const side = hd - door; wallBox(t, side, hw, -door - side / 2, 'e'); wallBox(t, side, hw, door + side / 2, 'e');
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(t, h - 2.6, door * 2), plaster()); lintel.position.set(hw, 2.6 + (h - 2.6) / 2, 0); lintel.userData.wall = 'e'; walls.e.push(lintel); group.add(lintel);
  // windows (light panes with green shutters) on the long walls and the front
  const pane = new THREE.MeshStandardMaterial({ color: '#bfe1f2', emissive: '#8fc3dc', emissiveIntensity: 0.25, roughness: 0.2 });
  const shutter = mat('#2f6b46');
  const win = (x, z, rotY, name) => {
    const g = new THREE.Group(); g.position.set(x, 2, z); g.rotation.y = rotY;
    const p = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.4, t + 0.06), pane); g.add(p);
    for (const s of [-1, 1]) { const sh = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.5, 0.06), shutter); sh.position.set(s * 1.1, 0, t / 2 + 0.05); g.add(sh); }
    g.traverse(m => { if (m.isMesh) { m.userData.wall = name; (walls[name] ||= []).push(m); } });
    group.add(g);
  };
  for (const x of [-5, 0, 5]) { win(x, -hd, Math.PI, 'n'); win(x, hd, 0, 's'); }
  win(hw, -5, Math.PI / 2, 'e'); win(hw, 5, Math.PI / 2, 'e');
  // roof: a pitched roof of terracotta tiles (coppi), the ridge running along the street front, with
  // plaster gables, eaves, a ridge cap and a chimney. It lifts off while you are inside.
  roof = new THREE.Group();
  const tilesTex = tex(256, 256, (c, w, hh) => {
    c.fillStyle = '#8f3d22'; c.fillRect(0, 0, w, hh);
    for (let r = 0; r < 8; r++) for (let k = 0; k < 8; k++) {
      const x = k * 32 + (r % 2 ? 16 : 0), y = r * 32;
      const g = c.createLinearGradient(x, 0, x + 32, 0);
      const tone = ['#c4623a', '#b8572f', '#cc6c40', '#b25230'][(r * 3 + k) % 4];
      g.addColorStop(0, '#7e3119'); g.addColorStop(0.35, tone); g.addColorStop(0.7, tone); g.addColorStop(1, '#7e3119');
      c.fillStyle = g; c.beginPath(); c.roundRect(x + 1, y, 30, 34, [0, 0, 14, 14]); c.fill();
    }
  });
  const run = hd + 0.8, rise = 2.9, len = Math.hypot(run, rise), ang = Math.atan2(rise, run), over = hw * 2 + 1.4;
  const tileTex = (rx, ry) => { const t2 = tilesTex.clone(); t2.wrapS = t2.wrapT = THREE.RepeatWrapping; t2.repeat.set(rx, ry); t2.needsUpdate = true; return t2; };
  const tileMat = new THREE.MeshStandardMaterial({ map: tileTex(over / 1.1, len / 1.1), roughness: 0.8 });
  const under = mat('#6b4a33');
  for (const sgn of [-1, 1]) {      // north (-z) and south (+z) slopes
    const slope = new THREE.Mesh(new THREE.BoxGeometry(over, 0.16, len), [under, under, tileMat, under, under, under]);
    slope.position.set(0, h + 0.3 + rise / 2, sgn * run / 2); slope.rotation.x = sgn * ang;
    slope.castShadow = slope.receiveShadow = true; roof.add(slope);
    // gutter along the eaves
    const gut = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, over, 10), mat('#7a5a3a', { metalness: 0.4 }));
    gut.rotation.z = Math.PI / 2; gut.position.set(0, h + 0.22, sgn * (run + 0.05)); roof.add(gut);
  }
  // ridge cap of round tiles
  const ridge = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, over + 0.1, 12), mat('#a94a28'));
  ridge.rotation.z = Math.PI / 2; ridge.position.set(0, h + 0.36 + rise, 0); ridge.castShadow = true; roof.add(ridge);
  // plaster gables on the street front (+x) and the back (-x), with a round vent window
  const ge = hd + t / 2, gy = 0.3 + rise * (run - ge) / run;     // the gable meets the underside of the tiles
  const gShape = new THREE.Shape([new THREE.Vector2(-ge, 0), new THREE.Vector2(ge, 0), new THREE.Vector2(ge, gy), new THREE.Vector2(0, 0.3 + rise), new THREE.Vector2(-ge, gy)]);
  const gGeo = new THREE.ExtrudeGeometry(gShape, { depth: t, bevelEnabled: false });
  for (const sx of [-1, 1]) {
    const gab = new THREE.Mesh(gGeo, plaster()); gab.rotation.y = Math.PI / 2;
    gab.position.set(sx * hw - t / 2, h, 0); gab.castShadow = true; roof.add(gab);
    const vent = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, t + 0.06, 20), mat('#3a2a20'));
    vent.rotation.z = Math.PI / 2; vent.position.set(sx * hw, h + 1.0, 0); roof.add(vent);
  }
  // cornice under the eaves, all round
  const corn = new THREE.Mesh(new THREE.BoxGeometry(hw * 2 + 0.5, 0.22, hd * 2 + 0.5), mat('#e8d9bd')); corn.position.y = h + 0.05;
  roof.add(corn);
  // chimney on the north slope, behind the kitchen
  const chim = new THREE.Group(); chim.position.set(-hw + 3, 0, -run * 0.45);
  const stack = new THREE.Mesh(new THREE.BoxGeometry(0.9, 2.2, 0.9), plaster()); stack.position.y = h + rise * 0.55 + 1.0; stack.castShadow = true;
  const cap = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.16, 1.15), mat('#a94a28')); cap.position.y = stack.position.y + 1.15;
  const cap2 = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.25, 0.7), mat('#8f3d22')); cap2.position.y = cap.position.y + 0.25;
  chim.add(stack, cap, cap2); roof.add(chim);
  group.add(roof);
  // sign over the door
  signTex = tex(1024, 256, () => {}); paintSign();
  // a board facing the street (+x): BoxGeometry face 0 is +x
  const green = mat('#2f6b46'), sm = new THREE.MeshStandardMaterial({ map: signTex });
  const sg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.9, 3.6), [sm, green, green, green, green, green]);
  sg.position.set(hw + 0.25, 3.35, 0); group.add(sg);
  const awning = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.08, door * 2 + 1), mat('#a54e2e')); awning.position.set(hw + 0.7, 2.85, 0); awning.rotation.z = -0.25; group.add(awning);
  // the bar along the back wall, with bottles and a coffee machine
  const bar = new THREE.Mesh(new THREE.BoxGeometry(1, 1.1, 8), mat('#6b4226')); bar.position.set(-hw + 2.4, 0.55, 0.5); bar.castShadow = true; group.add(bar);
  const top = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.08, 8.2), mat('#3b2a1e', { roughness: 0.4 })); top.position.set(-hw + 2.4, 1.14, 0.5); group.add(top);
  const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.06, 7), mat('#6b4226')); shelf.position.set(-hw + 0.35, 2.1, 0.5); group.add(shelf);
  const cols = ['#2f6b46', '#a54e2e', '#f2c94c', '#3e8fc2', '#7a1f2b', '#d9d2c3'];
  for (let i = 0; i < 16; i++) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.42, 10), mat(cols[i % cols.length], { roughness: 0.3 })); b.position.set(-hw + 0.35, 2.34, -2.8 + i * 0.44); group.add(b); }
  const coffee = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.5, 0.7), mat('#b8b8b8', { metalness: 0.7, roughness: 0.3 })); coffee.position.set(-hw + 2.4, 1.43, -2.4); group.add(coffee);
  const kdoor = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.4, 1.3), mat('#5a3a22')); kdoor.position.set(-hw + 0.2, 1.2, -5.5); group.add(kdoor);
  // chalkboard menu on the north wall (redrawn when the language changes)
  boardTex = tex(1024, 720, () => {}); boardTex.anisotropy = 8;
  board = new THREE.Mesh(new THREE.BoxGeometry(4.2, 2.95, 0.08), [mat('#5a3a22'), mat('#5a3a22'), mat('#5a3a22'), mat('#5a3a22'), new THREE.MeshStandardMaterial({ map: boardTex, roughness: 0.95 }), mat('#5a3a22')]);
  board.position.set(-3.2, 2.25, -hd + 0.22); group.add(board);
  paintBoard();
  // lamps
  for (const [x, z] of [[-2, -3.5], [3, -3.5], [-2, 3.5], [3, 3.5]]) {
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1, 6), mat('#222')); cord.position.set(x, h - 0.5, z);
    const shade = new THREE.Mesh(new THREE.ConeGeometry(0.35, 0.3, 18, 1, true), new THREE.MeshStandardMaterial({ color: '#f2c94c', emissive: '#f2c94c', emissiveIntensity: 0.35, side: THREE.DoubleSide }));
    shade.position.set(x, h - 1.1, z);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), new THREE.MeshStandardMaterial({ color: '#fff4cc', emissive: '#ffe9a8', emissiveIntensity: 2 })); bulb.position.set(x, h - 1.2, z);
    group.add(cord, shade, bulb);
  }
  light = new THREE.PointLight('#ffd9a0', 18, 16, 1.6); light.position.set(0, h - 1.2, 0); group.add(light);
  // plants by the door, a painting
  for (const z of [-door - 0.7, door + 0.7]) { const p = buildKit(W.kits, 'potplant'); p.position.set(hw - 0.7, 0, z); group.add(p); }
  const art = buildKit(W.kits, 'painting'); art.position.set(4, 2.2, -hd + 0.3); group.add(art);
  api.scene.add(group);
  group.updateMatrixWorld(true);
  // colliders: walls (a row of small circles, with the door left open), the bar
  const C = (x, z, r) => api.collider(B.cx + x, B.cz + z, r);
  for (let x = -hw; x <= hw; x += 0.8) { C(x, -hd, 0.42); C(x, hd, 0.42); }
  for (let z = -hd; z <= hd; z += 0.8) { C(-hw, z, 0.42); if (Math.abs(z) > door + 0.5) C(hw, z, 0.42); }
  for (let z = -3.5; z <= 4.5; z += 0.8) C(-hw + 2.4, z, 0.6);
  // tables with chairs, plates and glasses: real vocabulary objects (click them to learn them)
  const spots = [[-2.2, -3.4], [3.6, -3.4], [-2.2, 3.4], [3.6, 3.4]];
  spots.forEach(([x, z], i) => {
    const wx = B.cx + x, wz = B.cz + z;
    put('table', 'table', wx, wz, 0); C(x, z, 0.85);
    put('chair', 'chair', wx - 1.1, wz, Math.PI / 2); put('chair', 'chair', wx + 1.1, wz, -Math.PI / 2);
    put('plate', 'plate', wx - 0.4, wz, 0, 0.8); put('glass', 'glass', wx - 0.4, wz + 0.4, 0, 0.8);
    if (i === 0) put('menu', 'menu', wx + 0.35, wz - 0.1, 0.3, 0.8);
    tables.push([wx, wz]);
  });
}
function put(vid, kind, x, z, yaw, lift = 0) {
  const g = buildKit(W.kits, kind);
  g.position.set(x, floorY + lift, z); g.rotation.y = yaw;
  g.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
  api.scene.add(g); api.register(g, vid, [x, floorY + lift, z]);
  return g;
}
const fit = (c, text, max, size, font) => { let z = size; do { c.font = font.replace('{z}', z); z -= 2; } while (c.measureText(text).width > max && z > 12); };
/** The sign over the door: the restaurant's name in the language you are learning. */
function paintSign() {
  if (!R || !signTex) return;
  const c = signTex.image.getContext('2d'), w = 1024, hh = 256, name = R.name[S.lang] || R.name.it;
  c.fillStyle = '#2f6b46'; c.fillRect(0, 0, w, hh);
  c.strokeStyle = '#f2c94c'; c.lineWidth = 12; c.strokeRect(14, 14, w - 28, hh - 28);
  c.lineWidth = 3; c.strokeRect(32, 32, w - 64, hh - 64);
  c.fillStyle = '#fbf4e2'; c.textAlign = 'center'; c.textBaseline = 'middle';
  fit(c, name, w - 120, 120, '700 {z}px "Barlow Condensed", "Arial Narrow", sans-serif'); c.fillText(name, w / 2, hh / 2 - 18);
  c.fillStyle = '#f2c94c'; c.font = 'italic 600 46px Georgia, "Times New Roman", serif'; c.fillText(R.tagline?.[S.lang] || '', w / 2, hh - 52);
  signTex.needsUpdate = true;
}
/** The chalkboard on the wall: the whole menu in chalk, in two columns, with dotted leaders to the prices. */
function paintBoard() {
  if (!R || !boardTex) return;
  const c = boardTex.image.getContext('2d'), w = 1024, h = 720, L = S.lang;
  // slate with chalk dust, inside a wooden frame
  c.fillStyle = '#5a3a22'; c.fillRect(0, 0, w, h);
  c.fillStyle = '#7a5232'; c.fillRect(6, 6, w - 12, h - 12);
  const g = c.createRadialGradient(w / 2, h / 2, 80, w / 2, h / 2, w * 0.7); g.addColorStop(0, '#2f3d34'); g.addColorStop(1, '#1f2a23');
  c.fillStyle = g; c.fillRect(28, 28, w - 56, h - 56);
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 900; i++) { c.fillStyle = `rgba(245,240,225,${0.02 + rnd() * 0.05})`; c.fillRect(28 + rnd() * (w - 56), 28 + rnd() * (h - 56), 1 + rnd() * 3, 1 + rnd() * 2); }
  for (let i = 0; i < 6; i++) { c.fillStyle = 'rgba(245,240,225,0.035)'; c.beginPath(); c.ellipse(80 + rnd() * (w - 160), 80 + rnd() * (h - 160), 60 + rnd() * 90, 18 + rnd() * 20, rnd() * 3, 0, 7); c.fill(); }
  const chalk = '#f5f0e1', sun = '#f2c94c', pink = '#f0a28a';
  c.textBaseline = 'alphabetic'; c.textAlign = 'center';
  c.fillStyle = sun; c.font = '600 26px "Barlow Condensed", "Arial Narrow", sans-serif'; c.fillText((R.name[L] || '').toUpperCase(), w / 2, 76);
  c.fillStyle = chalk; c.font = 'italic 700 64px Georgia, "Times New Roman", serif'; c.fillText(R.menuTitle[L], w / 2, 140);
  c.strokeStyle = chalk; c.lineWidth = 3; c.beginPath(); c.moveTo(w / 2 - 150, 160); c.bezierCurveTo(w / 2 - 50, 172, w / 2 + 50, 148, w / 2 + 150, 160); c.stroke();
  const cols = [R.menu.slice(0, 2), R.menu.slice(2)], cx = [64, w / 2 + 28], cw = w / 2 - 92;
  cols.forEach((cats, k) => {
    let y = 222;
    for (const cat of cats) {
      c.textAlign = 'left'; c.fillStyle = k ? pink : sun; c.font = '700 30px "Barlow Condensed", "Arial Narrow", sans-serif';
      c.fillText(cat.title[L].toUpperCase(), cx[k], y);
      c.strokeStyle = c.fillStyle; c.lineWidth = 2; c.beginPath(); c.moveTo(cx[k], y + 8); c.lineTo(cx[k] + c.measureText(cat.title[L].toUpperCase()).width, y + 8); c.stroke();
      y += 42;
      for (const it of cat.items) {
        const price = `${it.p} ${R.currency}`;
        c.fillStyle = chalk; c.font = '28px "Atkinson Hyperlegible", system-ui, sans-serif';
        c.textAlign = 'right'; c.fillText(price, cx[k] + cw, y); const pw = c.measureText(price).width;
        c.textAlign = 'left'; fit(c, it.name[L], cw - pw - 40, 28, '{z}px "Atkinson Hyperlegible", system-ui, sans-serif'); c.fillText(it.name[L], cx[k], y);
        const nw = c.measureText(it.name[L]).width;
        c.fillStyle = 'rgba(245,240,225,0.45)'; for (let x = cx[k] + nw + 10; x < cx[k] + cw - pw - 10; x += 10) c.fillRect(x, y - 4, 3, 3);
        y += 38;
      }
      y += 22;
    }
  });
  // a little chalk drawing: a glass and a fork in the corner
  c.strokeStyle = 'rgba(245,240,225,0.7)'; c.lineWidth = 3;
  c.beginPath(); c.moveTo(w - 120, 70); c.lineTo(w - 100, 110); c.lineTo(w - 80, 70); c.closePath(); c.moveTo(w - 100, 110); c.lineTo(w - 100, 140); c.moveTo(w - 115, 140); c.lineTo(w - 85, 140); c.stroke();
  c.beginPath(); for (const dx of [-8, 0, 8]) { c.moveTo(96 + dx, 64); c.lineTo(96 + dx, 86); } c.moveTo(88, 86); c.quadraticCurveTo(96, 96, 104, 86); c.moveTo(96, 92); c.lineTo(96, 140); c.stroke();
  boardTex.needsUpdate = true;
}

// ---------------------------------------------------------------------------------- camera + walls
const seeThrough = new Map();
export function tick(P, camera) {
  if (!group) return;
  const inn = inside(P.x, P.z, 0.2);
  roof.visible = !inn;
  // inside: fade the walls on the camera's side; outside: everything solid
  const cx = camera.position.x - B.cx, cz = camera.position.z - B.cz;
  const fade = { n: inn && cz < -B.hd + 0.4, s: inn && cz > B.hd - 0.4, w: inn && cx < -B.hw + 0.4, e: inn && cx > B.hw - 0.4 };
  for (const [k, list] of Object.entries(walls)) for (const m of list) {
    const want = fade[k] ? 0.14 : 1;
    if (m.material.opacity === want) continue;
    m.material.transparent = want < 1; m.material.opacity = want; m.material.depthWrite = want === 1; m.castShadow = want === 1;
  }
  light.intensity = inn ? 18 : 6;
}
export const camLimit = (P) => (group && inside(P.x, P.z, 0.2) ? 6.5 : Infinity);
export function setVisible(v) { if (group) group.visible = v; }
export function onLang() { paintBoard(); paintSign(); }

// ---------------------------------------------------------------------------------- ordering
const L = o => (o ? o[S.lang] || o.en : '');
let conv = null;
const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;

export function order() {
  if (!R) return;
  conv = { i: 0, log: [], picks: {}, right: 0, first: true, total: 0, t0: Date.now() };
  step();
}
function say(text, who) { conv.log.push({ who, text }); if (who === 'npc') speak(text); }
function shell(inner) {
  const b = openPanel(`<i data-ic="plate"></i> ${esc(L(R.name))} <small>${esc(conv.i + 1 <= R.script.length ? `${Math.min(conv.i + 1, R.script.length)} / ${R.script.length}` : '')}</small>`, `
    <div class="resto">
      <div class="chatlog">${conv.log.map(m => `<p class="bub ${m.who}">${m.who === 'npc' ? '<b>Sara</b> ' : `<b>${esc(L(R.ui.you))}</b> `}${esc(m.text)}${m.who === 'npc' ? ` <button class="ib sm" data-rep="${esc(m.text)}" title="Listen again"><i data-ic="speaker"></i></button>` : ''}</p>`).join('')}</div>
      <div class="turn">${inner}</div>
    </div>`, true);
  $('#panel').classList.add('chal');
  const log = b.querySelector('.chatlog'); log.scrollTop = log.scrollHeight;
  b.addEventListener('click', e => { const r = e.target.closest('[data-rep]'); if (r) speak(r.dataset.rep); });
  b.addEventListener('keydown', e => e.stopPropagation());
  return b;
}
function micButton(target) {
  return Rec ? `<button data-mic data-target="${esc(target)}"><i data-ic="mic"></i> Say it aloud</button>` : '';
}
function listen(btn, target, b) {
  const r = new Rec(); r.lang = W.world.languages[S.lang].speech; r.interimResults = false; r.maxAlternatives = 3;
  btn.disabled = true; btn.textContent = 'Listening…';
  const out = b.querySelector('.heard');
  r.onresult = e => {
    const alts = [...e.results[0]].map(a => a.transcript);
    const ok = alts.some(a => near(a, target));
    out.innerHTML = `${ok ? '<i data-ic="checkCircle"></i> ' : ''}I heard: “${esc(alts[0])}”${ok ? ' — very clear!' : ' — try again, or listen to the model.'}`;
    if (ok) { S.points += 2; save(); }
  };
  r.onerror = () => { out.textContent = 'The microphone is not available here. Listen to the model and repeat it.'; };
  r.onend = () => { btn.disabled = false; btn.innerHTML = '<i data-ic="mic"></i> Say it again'; };
  try { r.start(); } catch { r.onerror(); }
}
function next() { conv.i++; conv.first = true; conv.i < R.script.length ? setTimeout(step, 450) : finish(); }

function step() {
  const s = R.script[conv.i];
  if (s.type === 'total') return totalStep();
  if (s.npc) say(L(s.npc), 'npc');
  if (s.serve) serve();
  if (s.type === 'choice') {
    const opts = s.order ||= shuffle(s.options.map((o, k) => ({ o, k })));
    const b = shell(`<p class="muted">What do you say?</p><div class="opts">${opts.map(({ o, k }) => `<button class="opt" data-k="${k}">${esc(L(o))}</button>`).join('')}</div>`);
    b.querySelector('.opts').addEventListener('click', e => {
      const o = e.target.closest('[data-k]'); if (!o || o.disabled) return;
      if (+o.dataset.k === 0) { if (conv.first) conv.right++; conv.log.push({ who: 'me', text: L(s.options[0]) }); practise(L(s.options[0])); }
      else { o.classList.add('no'); o.disabled = true; conv.first = false; }
    });
  } else if (s.type === 'order') {
    const cats = R.menu.filter(c => s.cats.includes(c.cat));
    const chosen = new Map();
    const b = shell(`<p class="muted">${s.need ? 'Choose from the menu.' : 'Choose from the menu, or say no thanks.'} Your sentence is built as you choose.</p>
      <div class="menucard"><header><small>${esc(L(R.tagline || R.name))}</small><h3>${esc(L(R.name))}</h3><em>${esc(L(R.menuTitle))}</em></header>
        <div class="mcols">${cats.map(c => `<section><h4><span>${esc(L(c.title))}</span></h4>${c.items.map(it => `<button class="dish" data-cat="${c.cat}" data-id="${it.id}" aria-pressed="false"><i class="tick" aria-hidden="true"></i><span class="pic">${dishPic(it.id, 44)}</span><span class="dn">${esc(L(it.name))}</span><span class="lead" aria-hidden="true"></span><b>${it.p} ${R.currency}</b></button>`).join('')}</section>`).join('')}</div></div>
      <p class="mine" aria-live="polite"></p>
      <div class="foot"><button class="primary" data-send disabled><i data-ic="chat"></i> Order</button>${s.need ? '' : `<button data-none>${esc(L(R.frames.none))}</button>`}</div>`);
    const sentence = () => {
      const ords = [...chosen.values()].map(it => L(it.ord));
      return ords.length === 1 ? L(R.frames.one).replace('{a}', ords[0]) : ords.length ? L(R.frames.two).replace('{a}', ords.slice(0, -1).join(', ')).replace('{b}', ords[ords.length - 1]) : '';
    };
    b.addEventListener('click', e => {
      const d = e.target.closest('[data-id]');
      if (d) {
        const cat = d.dataset.cat, it = R.menu.find(c => c.cat === cat).items.find(x => x.id === d.dataset.id);
        if (chosen.get(cat)?.id === it.id) { chosen.delete(cat); d.classList.remove('on'); d.setAttribute('aria-pressed', 'false'); }
        else { b.querySelectorAll(`[data-cat="${cat}"]`).forEach(x => { x.classList.remove('on'); x.setAttribute('aria-pressed', 'false'); }); chosen.set(cat, it); d.classList.add('on'); d.setAttribute('aria-pressed', 'true'); speak(L(it.name)); }
        const t = sentence(); b.querySelector('.mine').textContent = t; b.querySelector('[data-send]').disabled = !t;
      }
      if (e.target.closest('[data-send]')) {
        for (const [cat, it] of chosen) { conv.picks[cat] = it; conv.total += it.p; }
        conv.right++; conv.log.push({ who: 'me', text: sentence() }); practise(sentence(), L(R.frames.ok));
      }
      if (e.target.closest('[data-none]')) { conv.right++; conv.log.push({ who: 'me', text: L(R.frames.none) }); practise(L(R.frames.none)); }
    });
  }
}
/** After each of your lines: hear it, and (where possible) say it yourself before going on. */
function practise(text, reply) {
  speak(text);
  const b = shell(`<p class="you">${esc(text)}</p>
    <div class="row"><button data-model><i data-ic="speaker"></i> Listen</button>${micButton(text)}<button class="primary" data-on><i data-ic="chevR"></i> Continue</button></div>
    <p class="heard muted small" aria-live="polite">${Rec ? 'Say it aloud to practise, then continue.' : 'Repeat it aloud to practise, then continue.'}</p>`);
  b.querySelector('[data-model]').onclick = () => speak(text);
  b.querySelector('[data-mic]')?.addEventListener('click', e => listen(e.currentTarget, text, b));
  b.querySelector('[data-on]').onclick = () => { if (reply) say(reply, 'npc'); next(); };
}
function totalStep() {
  const n = conv.total || 14, line = L(R.frames.total).replace('{n}', n);
  speak(line);
  const wrong = shuffle([n + 3, n - 2 > 0 ? n - 2 : n + 5, n + 10, n * 2].filter(x => x !== n)).slice(0, 2);
  const opts = shuffle([n, ...wrong]);
  const b = shell(`<p class="bub npc"><b>Sara</b> ${esc(L(R.frames.total).replace('{n}', '…'))} <button class="ib sm" data-again title="Listen again"><i data-ic="speaker"></i></button></p>
    <p class="muted">${esc(L(R.ui.how))}</p><div class="opts row">${opts.map(o => `<button class="opt" data-n="${o}">${o} ${R.currency}</button>`).join('')}</div>`);
  b.querySelector('[data-again]').onclick = () => speak(line);
  b.querySelector('.opts').addEventListener('click', e => {
    const o = e.target.closest('[data-n]'); if (!o || o.disabled) return;
    if (+o.dataset.n === n) { if (conv.first) conv.right++; o.classList.add('ok'); conv.log.push({ who: 'npc', text: line }); next(); }
    else { o.classList.add('no'); o.disabled = true; conv.first = false; speak(line); }
  });
}
function finish() {
  const n = R.script.length, score = Math.round(100 * conv.right / n);
  say(L(R.bye), 'npc');
  const st = (S.chal ||= { done: {}, log: [], notes: [] });
  const firstTime = st.done['talk|waiter'] === undefined;
  st.done['talk|waiter'] = Math.max(st.done['talk|waiter'] ?? 0, score);
  st.log.unshift({ t: 'order', o: 'npc', id: 'waiter', z: 'restaurant', s: conv.right, n, l: S.lang, at: Date.now() });
  const pts = (firstTime ? 15 : 5) + conv.right * 2; S.points += pts; save();
  const items = Object.values(conv.picks);
  const b = shell(`<div class="done"><i data-ic="sparkle"></i><h3>${conv.right} / ${n} · +${pts} points</h3>
    <p>You ordered: <b>${items.map(it => esc(L(it.name))).join(', ') || '—'}</b> · ${conv.total} ${R.currency}</p>
    <div class="foot"><button class="primary" data-again>Order again</button><button data-back>Back to the world</button></div></div>`);
  b.querySelector('[data-again]').onclick = () => { clearServed(); order(); };
  b.querySelector('[data-back]').onclick = closePanels;
  announce(`${conv.right} / ${n}`);
  api.refresh?.();
}
function serve() {
  clearServed();
  const P = api.P;
  const [tx, tz] = tables.slice().sort((a, b) => Math.hypot(a[0] - P.x, a[1] - P.z) - Math.hypot(b[0] - P.x, b[1] - P.z))[0];
  const add = (kind, dx, dz) => { const g = buildKit(W.kits, kind); g.position.set(tx + dx, floorY + 0.82, tz + dz); api.scene.add(g); served.push(g); };
  const main = conv.picks.mains, start = conv.picks.starters;
  add('plate', 0.35, 0); if (main?.id === 'pizza') add('pizza', 0.35, 0);
  else { const food = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat(main?.id === 'risotto' ? '#e9d8a6' : main?.id === 'fish' ? '#d8c3a5' : '#c8452c')); food.position.set(tx + 0.35, floorY + 0.88, tz); api.scene.add(food); served.push(food); }
  if (start) add('plate', 0.35, -0.45);
  if (conv.picks.drinks) add('glass', 0.6, 0.35);
}
function clearServed() { served.forEach(g => g.removeFromParent()); served = []; }
function shuffle(a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

export async function init(a) {
  api = a;
  try { const r = await fetch(`${W.base}data/restaurant.json`); if (r.ok) R = await r.json(); } catch { /* no data: the building still stands */ }
  build();
}
export const chestSpot = () => [B.cx + B.hw - 1.4, B.cz + B.hd - 1.4];

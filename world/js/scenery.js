// Scenery: what makes the village read as a real place rather than a board on a table.
//  - a sky dome with a gradient from zenith to a hazy horizon, which the fog fades into
//  - land and sea that carry on past the edge of the map, so the horizon is countryside and sea
//  - asphalt roads with a dashed centre line and pavements, laid on the terrain
//  - a signpost at the edge of every place with its name in the language you are learning
//    (a sign is also where a challenge can start: see js/challenges.js)
import * as THREE from '../vendor/three.bundle.js';
import { heightAt } from './terrain.js';

export const SKY = { zenith: '#5d9fd6', horizon: '#d9ecf2', ground: '#8aa27a' };

export function sky() {
  const geo = new THREE.SphereGeometry(1, 32, 16);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color(SKY.zenith) }, mid: { value: new THREE.Color(SKY.horizon) }, low: { value: new THREE.Color(SKY.ground) } },
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); vec4 p = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * p; gl_Position.z = gl_Position.w; }',
    fragmentShader: `uniform vec3 top; uniform vec3 mid; uniform vec3 low; varying vec3 vP;
      void main(){ float h = vP.y; vec3 c = h > 0.0 ? mix(mid, top, pow(clamp(h * 1.6, 0.0, 1.0), 0.7)) : mix(mid, low, clamp(-h * 6.0, 0.0, 1.0));
        float sun = pow(max(dot(normalize(vP), normalize(vec3(0.45, 0.62, 0.3))), 0.0), 220.0);
        gl_FragColor = vec4(c + vec3(1.0, 0.93, 0.78) * sun * 0.9, 1.0); }`,
  });
  const m = new THREE.Mesh(geo, mat);
  m.scale.setScalar(800); m.frustumCulled = false; m.renderOrder = -1; m.name = 'sky';
  return m;
}

/** Land beyond the map edge (a frame of four fields), the coast carried on as sand, and the river
 *  continuing north. Heights match the terrain's base so the seams sit on flat ground. */
export function surroundings(T) {
  const g = new THREE.Group(); g.name = 'surroundings';
  const half = T.size / 2, far = 2600, y = T.base - 0.04;
  const grass = new THREE.MeshLambertMaterial({ color: '#66984a' });
  const sand = new THREE.MeshLambertMaterial({ color: '#e2cf98' });
  const coast = T.coast.z0 + 8;                       // where the fields end and the beach begins
  const rect = (x0, x1, z0, z1, mat, yy = y) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0), mat);
    m.rotation.x = -Math.PI / 2; m.position.set((x0 + x1) / 2, yy, (z0 + z1) / 2); m.receiveShadow = true; g.add(m);
  };
  rect(-far, far, -far, -half, grass);                // north
  rect(-far, -half, -half, coast, grass);             // west
  rect(half, far, -half, coast, grass);               // east
  rect(-far, -half, coast, coast + 18, sand, y - 0.5);
  rect(half, far, coast, coast + 18, sand, y - 0.5);
  // the river leaves the map at its first point; keep it flowing to the horizon
  const [a, b] = T.river.pts;
  const dir = new THREE.Vector2(a[0] - b[0], a[1] - b[1]).normalize();
  const len = 1800, w = T.river.w * 1.6;
  const river = new THREE.Mesh(new THREE.PlaneGeometry(w, len), new THREE.MeshPhongMaterial({ color: '#3f88b8', shininess: 80, specular: '#cfefff' }));
  river.rotation.x = -Math.PI / 2; river.rotation.z = Math.atan2(dir.x, dir.y);
  river.position.set(a[0] + dir.x * len / 2, y + 0.02, a[1] + dir.y * len / 2);
  g.add(river);
  return g;
}

/** Roads as real surfaces: asphalt draped on the terrain, a pavement on each side, white dashes. */
export function roads(T) {
  const g = new THREE.Group(); g.name = 'roads';
  const asphalt = new THREE.MeshLambertMaterial({ color: '#4b4a4c', polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const kerb = new THREE.MeshLambertMaterial({ color: '#b9b2a4', polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  const paint = new THREE.MeshBasicMaterial({ color: '#f1ede2', polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  const strip = (a, b, w, lift, mat, step = 2) => {
    const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz), n = Math.max(1, Math.ceil(L / step));
    const ux = dx / L, uz = dz / L, nx = -uz, nz = ux;
    const pos = [], idx = [];
    for (let i = 0; i <= n; i++) {
      const t = (i / n) * L, cx = a[0] + ux * t, cz = a[1] + uz * t;
      for (const s of [-1, 1]) {
        const x = cx + nx * w * s, z = cz + nz * w * s;
        pos.push(x, heightAt(x, z, T) + lift, z);
      }
      if (i) { const k = (i - 1) * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, mat); m.receiveShadow = true; g.add(m);
  };
  for (const [a, b] of T.roads) {
    strip(a, b, T.roadW + 1.3, 0.12, kerb, 1);
    strip(a, b, T.roadW, 0.16, asphalt, 1);
    const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz);
    for (let t = 2; t < L - 2; t += 6) {                // dashes 3 m long every 6 m
      const p = [a[0] + dx * t / L, a[1] + dz * t / L], q = [a[0] + dx * (t + 3) / L, a[1] + dz * (t + 3) / L];
      strip(p, q, 0.09, 0.18, paint, 1);
    }
  }
  return g;
}

// ------------------------------------------------------------------ place-name signs
function signTexture(name, sub, col) {
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 192;
  const c = cv.getContext('2d');
  c.fillStyle = '#23303d'; c.beginPath(); c.roundRect(4, 4, 504, 184, 26); c.fill();
  c.fillStyle = col; c.fillRect(4, 150, 504, 14);
  c.fillStyle = '#f2c94c'; c.beginPath(); c.arc(60, 82, 22, 0, 7); c.fill();
  c.fillStyle = '#fbf4e2'; c.textBaseline = 'middle';
  let fs = 64; c.font = `700 ${fs}px "Barlow Condensed", "Arial Narrow", system-ui, sans-serif`;
  while (c.measureText(name).width > 390 && fs > 30) { fs -= 4; c.font = `700 ${fs}px "Barlow Condensed", "Arial Narrow", system-ui, sans-serif`; }
  c.fillText(name, 100, 76);
  c.font = '600 30px system-ui, sans-serif'; c.fillStyle = '#e6dcc2'; c.fillText(sub, 102, 124);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

/** A signpost on the road side of each place. Returns { group, update(lang, word, col) }. */
export function signs(T, zones, groundAt) {
  const g = new THREE.Group(); g.name = 'signs';
  const post = new THREE.MeshLambertMaterial({ color: '#2f4356' });
  const list = [];
  for (const z of zones) {
    // stand the sign where the place meets the nearest road, else on the side facing the centre
    let best = null;
    for (const [a, b] of T.roads) {
      const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz);
      const t = Math.max(0, Math.min(L, ((z.center[0] - a[0]) * dx + (z.center[1] - a[1]) * dz) / L));
      const px = a[0] + dx * t / L, pz = a[1] + dz * t / L, d = Math.hypot(px - z.center[0], pz - z.center[1]);
      if (d < z.radius + 25 && (!best || d < best.d)) best = { d, px, pz, ux: dx / L, uz: dz / L };
    }
    let x, y, zz, yaw;
    if (best && best.d > 1) {
      const nx = z.center[0] - best.px, nz = z.center[1] - best.pz, n = Math.hypot(nx, nz);
      x = best.px + nx / n * (T.roadW + 2.2); zz = best.pz + nz / n * (T.roadW + 2.2);
      yaw = Math.atan2(best.px - x, best.pz - zz);
      if (z.signShift) { x += best.ux * z.signShift; zz += best.uz * z.signShift; }   // keep doorways clear
    } else {
      const a = Math.atan2(-z.center[1], -z.center[0]);
      x = z.center[0] + Math.cos(a) * z.radius * 0.85; zz = z.center[1] + Math.sin(a) * z.radius * 0.85;
      if (best) { x += best.uz * 6; zz -= best.ux * 6; }
      yaw = Math.atan2(-x, -zz);
    }
    y = groundAt(x, zz);
    const s = new THREE.Group();
    const p1 = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 3.2, 8), post); p1.position.set(-1.05, 1.6, 0);
    const p2 = p1.clone(); p2.position.x = 1.05;
    const board = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.975), new THREE.MeshBasicMaterial({ toneMapped: false }));
    board.position.set(0, 2.75, 0.09);
    const back = new THREE.Mesh(new THREE.BoxGeometry(2.7, 1.05, 0.12), post); back.position.set(0, 2.75, 0);
    [p1, p2, back].forEach(m => { m.castShadow = true; });
    s.add(p1, p2, back, board);
    s.position.set(x, y, zz); s.rotation.y = yaw; s.userData.zone = z.id;
    g.add(s);
    list.push({ z, board });
  }
  return {
    group: g, list,
    update(lang, sub, col) {
      for (const { z, board } of list) {
        board.material.map?.dispose();
        board.material.map = signTexture(z.name[lang], sub(z), col); board.material.needsUpdate = true;
      }
    },
  };
}

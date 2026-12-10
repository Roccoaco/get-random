// Terrain: the same height function as worldsmith.py (keep them identical).
import * as THREE from '../vendor/three.bundle.js';

const smooth = (e0, e1, x) => { const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };

export function segDist(px, pz, a, b) {
  const dx = b[0] - a[0], dz = b[1] - a[1], L = dx * dx + dz * dz;
  const t = L ? Math.max(0, Math.min(1, ((px - a[0]) * dx + (pz - a[1]) * dz) / L)) : 0;
  return Math.hypot(px - (a[0] + t * dx), pz - (a[1] + t * dz));
}
export const polyDist = (x, z, pts) => { let d = 1e9; for (let i = 0; i < pts.length - 1; i++) d = Math.min(d, segDist(x, z, pts[i], pts[i + 1])); return d; };
export const roadDist = (x, z, T) => Math.min(...T.roads.map(([a, b]) => segDist(x, z, a, b)));

export function heightAt(x, z, T) {
  const H = T.hill;
  let h = T.base + H.h * Math.exp(-((x - H.c[0]) ** 2 + (z - H.c[1]) ** 2) / (2 * H.s ** 2));
  h += T.noise * Math.sin(x * 0.05) * Math.cos(z * 0.045);
  for (const [fx, fz, fr] of T.flats) { const f = smooth(fr, fr * 0.7, Math.hypot(x - fx, z - fz)); h += (T.base - h) * f; }
  h -= smooth(T.coast.z0, T.coast.z1, z) * T.coast.depth;
  const d = polyDist(x, z, T.river.pts);
  if (d < T.river.w) { const f = smooth(T.river.w, T.river.w * 0.35, d); h += (T.river.bed - h) * f; }
  return h;
}

/** What a learner touches when clicking the ground: a vocabulary id. */
export function surfaceAt(x, z, T, zones) {
  const h = heightAt(x, z, T);
  if (h < T.water) return z > T.coast.z0 + 20 ? 'sea' : 'water';
  if (roadDist(x, z, T) < T.roadW) return 'road';
  if (zones.some(zn => zn.paved && Math.hypot(x - zn.center[0], z - zn.center[1]) < zn.radius * 0.85)) return 'square';
  if (z > T.coast.z0 - 12 && h < 3.2) return 'sand';
  return 'grass';
}

export function buildTerrain(T, zones) {
  const seg = 260, size = T.size;
  const geo = new THREE.PlaneGeometry(size, size, seg, seg);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position, col = new Float32Array(pos.count * 3);
  const c = new THREE.Color(), grass = new THREE.Color('#6fa04e'), grass2 = new THREE.Color('#5c8f43'),
    sand = new THREE.Color('#e6d29c'), wet = new THREE.Color('#c9b27a'), road = new THREE.Color('#5d5a57'),
    rock = new THREE.Color('#8d8a7c'), mud = new THREE.Color('#7b6a4d');
  const zc = zones.map(z => ({ ...z, col: new THREE.Color(z.ground) }));
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), h = heightAt(x, z, T);
    pos.setY(i, h);
    c.copy(grass).lerp(grass2, 0.5 + 0.22 * Math.sin(x * 0.13 + z * 0.07) + 0.12 * Math.sin(x * 0.031 - z * 0.043));
    for (const zn of zc) {
      const d = Math.hypot(x - zn.center[0], z - zn.center[1]);
      if (d < zn.radius) c.lerp(zn.col, smooth(zn.radius, zn.radius * (zn.paved ? 0.8 : 0.5), d) * (zn.paved ? 0.95 : 0.55));
    }
    if (h > 14) c.lerp(rock, smooth(14, 26, h) * 0.6);
    if (z > T.coast.z0 - 14) c.lerp(sand, smooth(T.coast.z0 - 14, T.coast.z0 + 4, z));
    if (h < 0.4) c.lerp(wet, 0.7);
    const rd = polyDist(x, z, T.river.pts);
    if (rd < T.river.w + 2) c.lerp(mud, smooth(T.river.w + 2, T.river.w * 0.6, rd) * 0.7);
    // roads are their own meshes now (js/scenery.js): no blurry band painted into the ground
    col.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.computeVertexNormals();
  const ground = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true }));
  ground.receiveShadow = true;
  ground.name = 'terrain';

  const water = new THREE.Mesh(new THREE.PlaneGeometry(size * 12, size * 12),
    new THREE.MeshPhongMaterial({ color: '#3e8fc2', transparent: true, opacity: 0.82, shininess: 90, specular: '#cfefff' }));
  water.rotation.x = -Math.PI / 2;
  water.position.y = T.water;
  water.name = 'water';
  return { ground, water };
}

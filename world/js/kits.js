// Builds low-poly objects from the part recipes in data/kits.json (same recipes Blender uses).
import * as THREE from '../vendor/three.bundle.js';

const geoCache = new Map(), matCache = new Map();
const D = Math.PI / 180;

function geometry(shape, d, seg) {
  const key = shape + d.join(',') + '|' + (seg || '');
  if (geoCache.has(key)) return geoCache.get(key);
  let g;
  if (shape === 'box') g = new THREE.BoxGeometry(d[0], d[1], d[2]);
  else if (shape === 'cyl') g = new THREE.CylinderGeometry(d[0], d[1], d[2], seg || 14);
  else if (shape === 'sph') g = new THREE.SphereGeometry(d[0], 16, 12);
  else if (shape === 'cone') g = new THREE.ConeGeometry(d[0], d[1], seg || 14);
  else g = new THREE.TorusGeometry(d[0], d[1], 8, 24);
  geoCache.set(key, g);
  return g;
}

export function material(color, m) {
  const key = color + '|' + (m || '');
  if (matCache.has(key)) return matCache.get(key);
  let mat;
  if (m === 'glass') mat = new THREE.MeshPhongMaterial({ color, transparent: true, opacity: 0.45, shininess: 80 });
  else if (m === 'water') mat = new THREE.MeshPhongMaterial({ color, transparent: true, opacity: 0.8, shininess: 100 });
  else if (m === 'emit') mat = new THREE.MeshLambertMaterial({ color, emissive: color, emissiveIntensity: 0.8 });
  else mat = new THREE.MeshLambertMaterial({ color, flatShading: true });
  matCache.set(key, mat);
  return mat;
}

const greyCache = new Map();
export function greyOf(mat) {
  if (!greyCache.has(mat)) {
    const g = mat.clone();
    const hsl = {}; g.color.getHSL(hsl); g.color.setHSL(hsl.h, hsl.s * 0.08, 0.35 + hsl.l * 0.35);
    if (g.emissive) g.emissive.set('#000000');
    greyCache.set(mat, g);
  }
  return greyCache.get(mat);
}

export const partsOf = (kits, kind) => { const k = kits.kinds[kind]; return Array.isArray(k) ? k : k.parts; };

export function buildKit(kits, kind, tint) {
  const group = new THREE.Group();
  const anim = [];
  for (const [shape, dims, pos, color, opts = {}] of partsOf(kits, kind)) {
    const mesh = new THREE.Mesh(geometry(shape, dims, opts.seg), material(color === 't' ? (tint || '#c0c0c0') : color, opts.m));
    mesh.position.set(pos[0], pos[1], pos[2]);
    if (opts.r) mesh.rotation.set(opts.r[0] * D, opts.r[1] * D, opts.r[2] * D);
    if (opts.k) mesh.scale.set(...opts.k);
    mesh.castShadow = opts.m !== 'glass' && opts.m !== 'water';
    if (opts.a) { mesh.userData.anim = opts.a; mesh.userData.base = mesh.position.clone(); anim.push(mesh); }
    group.add(mesh);
  }
  group.userData.anim = anim;
  return group;
}

export function animate(mesh, t, phase) {
  const a = mesh.userData.anim;
  if (a === 'spinZ') mesh.rotation.z = t * 0.9 + phase;
  else if (a === 'spinY') mesh.rotation.y = t * 0.4 + phase;
  else if (a === 'spinX') mesh.rotation.x = t * 0.9 + phase;
  else if (a === 'bob') mesh.position.y = mesh.userData.base.y + Math.sin(t * 1.6 + phase) * 0.08;
}

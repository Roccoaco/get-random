// One small offscreen WebGL renderer shared by the 3D buttons and the memory cards.
// Styles: 'flat'  = the "1D image": flat colours, no light, front view (a picture card)
//         'model' = the "3D image": lit, three-quarter view, can be re-rendered at any angle
//         'icon'  = minimalist button icon: soft light, slight tilt
import * as THREE from '../vendor/three.bundle.js';
import { buildKit } from './kits.js';
import { W } from './state.js';

let R = null, scene, cam, ortho, lights;
const cache = new Map();

function init() {
  if (R) return;
  const c = document.createElement('canvas');
  R = new THREE.WebGLRenderer({ canvas: c, antialias: true, alpha: true, preserveDrawingBuffer: true });
  R.setPixelRatio(1);
  scene = new THREE.Scene();
  cam = new THREE.PerspectiveCamera(30, 1, 0.01, 200);
  ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 200);
  const hemi = new THREE.HemisphereLight('#ffffff', '#8a8070', 1.4);
  const key = new THREE.DirectionalLight('#ffffff', 1.5); key.position.set(3, 5, 4);
  lights = [hemi, key];
}

const basic = new Map();
function flatten(obj) {
  obj.traverse(m => {
    if (!m.isMesh) return;
    const c = m.material.color.getHexString();
    if (!basic.has(c)) basic.set(c, new THREE.MeshBasicMaterial({ color: '#' + c }));
    m.material = basic.get(c);
  });
}

function frame(obj, camera, yaw, pitch, pad) {
  const box = new THREE.Box3().setFromObject(obj);
  const size = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3());
  obj.position.sub(mid);
  const r = Math.max(size.x, size.y, size.z) * 0.5 * pad;
  if (camera.isOrthographicCamera) {
    const h = Math.max(size.y, size.x) * 0.5 * pad;
    Object.assign(camera, { left: -h, right: h, top: h, bottom: -h });
    camera.position.set(0, 0, r * 4); camera.lookAt(0, 0, 0);
  } else {
    const d = r / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    camera.position.set(Math.sin(yaw) * Math.cos(pitch) * d, Math.sin(pitch) * d, Math.cos(yaw) * Math.cos(pitch) * d);
    camera.lookAt(0, 0, 0);
  }
  camera.updateProjectionMatrix();
}

/** Render a kit (or any Object3D factory) and return a canvas of the given size. */
export function render(make, { style = 'model', size = 160, yaw = 0.6, pitch = 0.35, bg = null } = {}) {
  init();
  R.setSize(size, size, false);
  R.setClearColor(bg || '#000000', bg ? 1 : 0);
  const obj = make();
  const holder = new THREE.Group(); holder.add(obj);
  scene.clear();
  if (style === 'flat') { flatten(obj); frame(obj, ortho, 0, 0, 1.15); scene.add(holder); R.render(scene, ortho); }
  else { scene.add(holder, ...lights); frame(obj, cam, yaw, pitch, style === 'icon' ? 1.05 : 1.12); R.render(scene, cam); }
  const out = document.createElement('canvas'); out.width = out.height = size;
  out.getContext('2d').drawImage(R.domElement, 0, 0);
  return out;
}

export const kitMaker = (kind, tint) => () => buildKit(W.kits, kind, tint).clone();

/** Cached data URL of a kit picture. */
export function kitImage(kind, tint, style = 'flat', size = 160) {
  const k = [kind, tint, style, size].join('|');
  if (!cache.has(k)) cache.set(k, render(kitMaker(kind, tint), { style, size }).toDataURL());
  return cache.get(k);
}

/** Draw a kit into a 2D canvas at a yaw angle (live-rotating 3D cards share this one renderer). */
export function drawKit(ctx, kind, tint, yaw) {
  const c = render(kitMaker(kind, tint), { style: 'model', size: ctx.canvas.width, yaw, pitch: 0.3 });
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.drawImage(c, 0, 0);
}

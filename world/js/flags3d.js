// The Atlas flag rail: every flag is a small 3D cloth on a pole (Three.js), lit like the globe.
// One shared renderer draws each flag once, when it scrolls into view, and caches the picture;
// the flag you hover, focus or have just added waves live. Flags of countries not yet on your map
// are shown in grey (CSS), and light up in colour when they join it.
import * as THREE from '../vendor/three.bundle.js';
import { esc } from './state.js';

const CW = 128, CH = 96, DPR = Math.min(2, devicePixelRatio || 1);
let R = null, scene, cam, cloth, base, mat, io = null, live = null, raf = 0, queue = [], qRaf = 0;
const pics = new Map(), texs = new Map(), still = matchMedia('(prefers-reduced-motion: reduce)');

function setup() {
  if (R) return;
  R = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  R.setPixelRatio(DPR); R.setSize(CW, CH, false); R.setClearColor(0x000000, 0);
  R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.05;
  scene = new THREE.Scene();
  cam = new THREE.PerspectiveCamera(26, CW / CH, 0.1, 20); cam.position.set(0.35, 0.05, 3.6); cam.lookAt(0.62, -0.05, 0);
  scene.add(new THREE.HemisphereLight('#ffffff', '#8a8f99', 1.6));
  const key = new THREE.DirectionalLight('#fff6e8', 1.8); key.position.set(-1.5, 2, 3); scene.add(key);
  const rim = new THREE.DirectionalLight('#cfe4ff', 0.6); rim.position.set(2, 1, -2); scene.add(rim);
  // the pole and its gilded finial
  const metal = new THREE.MeshStandardMaterial({ color: '#c9ccd1', metalness: 0.85, roughness: 0.3 });
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 1.9, 16), metal); pole.position.set(0, -0.35, 0); scene.add(pole);
  const fin = new THREE.Mesh(new THREE.SphereGeometry(0.06, 20, 14), new THREE.MeshStandardMaterial({ color: '#e0b040', metalness: 0.9, roughness: 0.25 })); fin.position.set(0, 0.63, 0); scene.add(fin);
  // the cloth: a 4:3 plane hanging from the pole, displaced by a travelling wave
  const g = new THREE.PlaneGeometry(4 / 3, 1, 36, 18); g.translate(2 / 3 + 0.035, 0.05, 0);
  base = Float32Array.from(g.attributes.position.array);
  mat = new THREE.MeshStandardMaterial({ roughness: 0.78, metalness: 0, side: THREE.DoubleSide });
  cloth = new THREE.Mesh(g, mat); scene.add(cloth);
}
function wave(t, amp = 1) {
  const p = cloth.geometry.attributes.position, a = p.array;
  for (let i = 0; i < a.length; i += 3) {
    const x = base[i] - 0.035, y = base[i + 1], k = x / (4 / 3);           // 0 at the pole, 1 at the fly end
    a[i + 2] = (Math.sin(x * 4.6 - t * 3.1) * 0.085 + Math.sin(x * 7.3 + y * 2.1 - t * 4.3) * 0.03) * k * amp;
    a[i + 1] = y - k * k * 0.05 * amp + Math.sin(x * 3 - t * 2) * 0.012 * k * amp;
    a[i] = base[i] - Math.abs(a[i + 2]) * 0.25;
  }
  p.needsUpdate = true; cloth.geometry.computeVertexNormals();
}
function texture(url) {
  if (texs.has(url)) return texs.get(url);
  const pr = new Promise(res => {
    const img = new Image(); img.crossOrigin = 'anonymous';
    img.onload = () => {
      const c = document.createElement('canvas'); c.width = 320; c.height = 240;
      const g = c.getContext('2d'); g.drawImage(img, 0, 0, 320, 240);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; res(t);
    };
    img.onerror = () => res(null);
    img.src = url;
  });
  texs.set(url, pr); return pr;
}
const phase = cc => (cc.charCodeAt(0) * 7 + cc.charCodeAt(1) * 13) % 17 / 3;
async function shoot(b) {
  const { cc, url } = b.dataset;
  if (pics.has(cc)) { b.querySelector('img').src = pics.get(cc); return; }
  setup();
  const t = await texture(url);
  if (!t) { b.querySelector('img').src = url; b.classList.add('flat'); return; }
  mat.map = t; mat.needsUpdate = true; wave(phase(cc), 0.9);
  R.render(scene, cam);
  const src = R.domElement.toDataURL('image/png');
  pics.set(cc, src); b.querySelector('img').src = src;
}
function pump() {
  qRaf = 0;
  for (let n = 0; n < 6 && queue.length; n++) shoot(queue.shift());
  if (queue.length) qRaf = requestAnimationFrame(pump);
}
function want(b) { if (!pics.has(b.dataset.cc)) { queue.push(b); if (!qRaf) qRaf = requestAnimationFrame(pump); } else b.querySelector('img').src = pics.get(b.dataset.cc); }

// ---------------------------------------------------------------- the live, waving flag
function goLive(b, secs) {
  if (still.matches || !b) return;
  setup();
  stopLive();
  const cv = document.createElement('canvas'); cv.className = 'live'; cv.width = CW * DPR; cv.height = CH * DPR; cv.setAttribute('aria-hidden', 'true');
  b.querySelector('.fl').appendChild(cv);
  live = { b, cv, t0: performance.now(), until: secs ? performance.now() + secs * 1000 : 0 };
  texture(b.dataset.url).then(t => {
    if (!live || live.b !== b || !t) return;
    const g = cv.getContext('2d');
    const step = now => {
      if (!live || live.b !== b) return;
      if (live.until && now > live.until) { stopLive(); return; }
      mat.map = t; mat.needsUpdate = true;
      wave(phase(b.dataset.cc) + (now - live.t0) / 1000, 1.15);
      R.render(scene, cam);
      g.clearRect(0, 0, cv.width, cv.height); g.drawImage(R.domElement, 0, 0, cv.width, cv.height);
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
  });
}
function stopLive() { cancelAnimationFrame(raf); if (live) live.cv.remove(); live = null; }

// ------------------------------------------------------------------------------------- API
export function bind(el) {
  io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { want(e.target); io.unobserve(e.target); } }), { root: el, rootMargin: '0px 300px' });
  const enter = e => { const b = e.target.closest?.('.flag3d'); if (b && b !== live?.b) goLive(b); };
  const leave = e => { const b = e.target.closest?.('.flag3d'); if (b && live?.b === b && !live.until) stopLive(); };
  el.addEventListener('pointerover', enter); el.addEventListener('focusin', enter);
  el.addEventListener('pointerout', e => { if (!e.relatedTarget || !e.target.closest('.flag3d')?.contains(e.relatedTarget)) leave(e); });
  el.addEventListener('focusout', leave);
  el.addEventListener('wheel', e => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { el.scrollLeft += e.deltaY; e.preventDefault(); } }, { passive: false });
}
/** Draw or update the rail: [{ cc, name, on, col, sel, pop, url }] in display order. */
export function draw(el, list) {
  const have = new Map([...el.querySelectorAll('.flag3d')].map(b => [b.dataset.cc, b]));
  const frag = document.createDocumentFragment();
  for (const f of list) {
    let b = have.get(f.cc);
    if (!b) {
      b = document.createElement('button');
      b.className = 'flag3d'; b.dataset.cc = f.cc; b.dataset.url = f.url;
      b.innerHTML = `<span class="fl"><img alt="" width="${CW}" height="${CH}"></span><span class="nm"></span>`;
      io?.observe(b);
    }
    b.querySelector('.nm').textContent = f.name;
    b.title = f.name; b.setAttribute('aria-label', `${f.name}${f.on ? ', on your map' : ''}`); b.setAttribute('aria-pressed', f.on);
    b.classList.toggle('on', f.on); b.classList.toggle('sel', f.sel); b.classList.toggle('fresh', !!f.pop);
    b.style.setProperty('--mc', f.col);
    frag.appendChild(b);
  }
  el.replaceChildren(frag);
}
export function select(el, cc) {
  el.querySelectorAll('.flag3d.sel').forEach(b => b.classList.remove('sel'));
  const b = el.querySelector(`[data-cc="${esc(cc)}"]`); if (!b) return;
  b.classList.add('sel'); b.scrollIntoView({ behavior: still.matches ? 'auto' : 'smooth', inline: 'center', block: 'nearest' });
}
export function pop(el, cc) {
  const b = el.querySelector(`[data-cc="${esc(cc)}"]`); if (!b) return;
  b.scrollIntoView({ behavior: still.matches ? 'auto' : 'smooth', inline: 'center', block: 'nearest' });
  b.classList.remove('popping'); void b.offsetWidth; b.classList.add('popping');
  want(b); goLive(b, 2.6);
}
export function stopAll() { stopLive(); }

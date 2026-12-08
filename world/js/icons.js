// Emoji -> minimalist Three.js buttons. Every emoji in the interface is replaced by a small
// rendered 3D icon (one accent colour + white), and the button keeps a spoken name for
// VoiceOver and other screen readers. Works on content added later (MutationObserver).
import * as THREE from '../vendor/three.bundle.js';
import { render } from './thumbs.js';

const A = '#2b6cb0', W = '#f4f1ea', D = '#2d3036', G = '#2e8b57', R = '#d0453a', Y = '#f2b134';
// [shape, dims, pos, colour, rotDeg?] — same part grammar as data/kits.json
const ICONS = {
  speaker: { name: 'Listen', parts: [['box', [0.5, 0.7, 0.5], [-0.45, 0, 0], D], ['cone', [0.6, 0.7], [0.05, 0, 0], D, [0, 0, 90]],
    ['tor', [0.55, 0.06, 3], [0.2, 0, 0], A, [0, 0, 0], 1.2], ['tor', [0.9, 0.06, 3], [0.2, 0, 0], A, [0, 0, 0], 1.2]] },
  compass: { name: 'Activities', parts: [['cyl', [0.95, 0.95, 0.2], [0, 0, 0], W, [90, 0, 0]], ['tor', [0.95, 0.08], [0, 0, 0.05], D],
    ['cone', [0.2, 0.75], [0, 0.38, 0.15], R], ['cone', [0.2, 0.75], [0, -0.38, 0.15], D, [0, 0, 180]]] },
  lens: { name: 'Lens', parts: [['tor', [0.55, 0.14], [-0.2, 0.25, 0], D], ['cyl', [0.48, 0.48, 0.05], [-0.2, 0.25, 0], '#bfe3f5', [90, 0, 0]],
    ['cyl', [0.12, 0.12, 0.8], [0.45, -0.45, 0], A, [0, 0, 45]]] },
  map: { name: 'Map', parts: [['box', [0.6, 1.4, 0.06], [-0.6, 0, 0], '#9fd08c', [0, 20, 0]], ['box', [0.6, 1.4, 0.06], [0, 0, 0.1], '#f3df8b', [0, -20, 0]],
    ['box', [0.6, 1.4, 0.06], [0.6, 0, 0], '#a9cfe3', [0, 20, 0]], ['sph', [0.12], [0.05, 0.2, 0.25], R]] },
  notebook: { name: 'Notebook', parts: [['box', [1.2, 1.5, 0.2], [0, 0, 0], A], ['box', [1.05, 1.4, 0.22], [0.05, 0, 0], W],
    ['tor', [0.1, 0.03], [-0.6, 0.45, 0.05], D, [90, 0, 0]], ['tor', [0.1, 0.03], [-0.6, 0, 0.05], D, [90, 0, 0]], ['tor', [0.1, 0.03], [-0.6, -0.45, 0.05], D, [90, 0, 0]]] },
  passport: { name: 'Passport', parts: [['box', [1.1, 1.5, 0.16], [0, 0, 0], '#7a1f2b'], ['tor', [0.28, 0.05], [0, 0.15, 0.1], Y], ['box', [0.6, 0.08, 0.02], [0, -0.4, 0.09], Y]] },
  puzzle: { name: 'Riddle', parts: [['box', [1, 1, 0.25], [0, 0, 0], A], ['cyl', [0.2, 0.2, 0.25], [0, 0.55, 0], A, [90, 0, 0]], ['cyl', [0.2, 0.2, 0.25], [0.55, 0, 0], A, [90, 0, 0]]] },
  ear: { name: 'Listen', parts: [['tor', [0.5, 0.2, 6], [0, 0.1, 0], '#e8b48f', [0, 0, 0], 4.6], ['sph', [0.22], [0.05, 0.05, 0], '#d99a72']] },
  fog: { name: 'Fog', parts: [['sph', [0.45], [-0.4, 0, 0], '#c7ccd3'], ['sph', [0.55], [0.15, 0.15, 0], '#dfe3e8'], ['sph', [0.4], [0.6, -0.05, 0], '#c7ccd3']] },
  pan: { name: 'Recipe', parts: [['cyl', [0.75, 0.65, 0.2], [0, 0, 0], D], ['cyl', [0.08, 0.08, 0.9], [1.1, 0, 0], D, [0, 0, 90]], ['sph', [0.35], [0, 0.12, 0], W, [0, 0, 0], 0, [1, 0.3, 1]],
    ['sph', [0.15], [0, 0.18, 0], Y]] },
  pencil: { name: 'Sketch', parts: [['cyl', [0.16, 0.16, 1.4], [0, 0.1, 0], Y, [0, 0, -40]], ['cone', [0.16, 0.35], [0.56, -0.56, 0], '#e9c9a0', [0, 0, 140]], ['cyl', [0.165, 0.165, 0.2], [-0.48, 0.67, 0], R, [0, 0, -40]]] },
  board: { name: 'Noticeboard', parts: [['box', [1.2, 1.5, 0.1], [0, 0, 0], '#b98a52'], ['box', [0.9, 1.15, 0.12], [0, -0.05, 0], W], ['box', [0.4, 0.15, 0.15], [0, 0.72, 0], D]] },
  globe: { name: 'Atlas', parts: [['sph', [0.9], [0, 0.05, 0], '#5aa7dc'], ['sph', [0.4], [0.25, 0.35, 0.65], '#9fd08c', [0, 0, 0], 0, [1, 0.8, 0.5]],
    ['sph', [0.3], [-0.45, -0.2, 0.6], '#f3df8b', [0, 0, 0], 0, [1, 1.2, 0.5]], ['tor', [1.05, 0.05], [0, 0.05, 0], D, [70, 0, 20]]] },
  masks: { name: 'Culture', parts: [['sph', [0.55], [-0.3, 0.1, 0], Y, [0, 0, 0], 0, [1, 1.1, 0.35]], ['sph', [0.55], [0.35, -0.1, 0.1], A, [0, 0, 0], 0, [1, 1.1, 0.35]],
    ['sph', [0.08], [-0.45, 0.25, 0.2], D], ['sph', [0.08], [-0.15, 0.25, 0.2], D], ['sph', [0.08], [0.2, 0.05, 0.3], W], ['sph', [0.08], [0.5, 0.05, 0.3], W]] },
  dice: { name: 'Random', parts: [['box', [1, 1, 1], [0, 0, 0], W, [20, 35, 0]], ['sph', [0.1], [0, 0, 0.52], D]] },
  cards: { name: 'Cards', parts: [['box', [0.8, 1.1, 0.06], [-0.25, 0, 0], A, [0, 0, 12]], ['box', [0.8, 1.1, 0.06], [0.25, 0, 0.08], W, [0, 0, -12]], ['sph', [0.14], [0.25, 0.05, 0.15], R]] },
  bubble: { name: 'Debate', parts: [['sph', [0.6], [-0.3, 0.2, 0], A, [0, 0, 0], 0, [1.2, 0.85, 0.4]], ['sph', [0.5], [0.4, -0.25, 0.15], W, [0, 0, 0], 0, [1.2, 0.85, 0.4]],
    ['cone', [0.15, 0.4], [-0.6, -0.3, 0], A, [0, 0, 160]]] },
  book: { name: 'Story', parts: [['box', [0.8, 1.1, 0.08], [-0.42, 0, 0], W, [0, 25, 0]], ['box', [0.8, 1.1, 0.08], [0.42, 0, 0], W, [0, -25, 0]], ['box', [1.7, 1.15, 0.05], [0, 0, -0.18], A]] },
  headphones: { name: 'Audio', parts: [['tor', [0.7, 0.08, 8], [0, 0.1, 0], D, [0, 0, 0], 3.14], ['cyl', [0.25, 0.25, 0.25], [-0.7, 0, 0], A, [0, 0, 90]], ['cyl', [0.25, 0.25, 0.25], [0.7, 0, 0], A, [0, 0, 90]]] },
  bingo: { name: 'Bingo', parts: [['box', [1.3, 1.3, 0.1], [0, 0, 0], W], ['cyl', [0.18, 0.18, 0.08], [-0.35, 0.35, 0.08], R, [90, 0, 0]], ['cyl', [0.18, 0.18, 0.08], [0, 0, 0.08], R, [90, 0, 0]],
    ['cyl', [0.18, 0.18, 0.08], [0.35, -0.35, 0.08], R, [90, 0, 0]]] },
  flag: { name: 'Flag', parts: [['cyl', [0.05, 0.05, 1.8], [-0.6, 0, 0], D], ['box', [1.0, 0.65, 0.04], [-0.08, 0.5, 0], R]] },
  check: { name: 'Correct', parts: [['box', [0.25, 0.6, 0.2], [-0.3, -0.1, 0], G, [0, 0, 40]], ['box', [0.25, 1.2, 0.2], [0.15, 0.15, 0], G, [0, 0, -35]]] },
  cross: { name: 'Wrong', parts: [['box', [0.22, 1.2, 0.2], [0, 0, 0], R, [0, 0, 45]], ['box', [0.22, 1.2, 0.2], [0, 0, 0], R, [0, 0, -45]]] },
  play: { name: 'Play', parts: [['cyl', [0.7, 0.7, 0.3], [0.1, 0, 0], A, [90, 0, 90], 0, [1, 1, 1], 3]] },
  trophy: { name: 'Trophy', parts: [['cyl', [0.55, 0.25, 0.8], [0, 0.25, 0], Y], ['cyl', [0.08, 0.08, 0.4], [0, -0.35, 0], Y], ['box', [0.7, 0.15, 0.4], [0, -0.6, 0], D]] },
  pin: { name: 'Place', parts: [['sph', [0.45], [0, 0.35, 0], R], ['cone', [0.3, 0.8], [0, -0.25, 0], R, [180, 0, 0]], ['sph', [0.16], [0, 0.4, 0.35], W]] },
  ruler: { name: 'Measure', parts: [['box', [1.8, 0.4, 0.08], [0, 0, 0], Y, [0, 0, 20]], ['box', [0.04, 0.2, 0.1], [-0.4, 0.0, 0.03], D, [0, 0, 20]], ['box', [0.04, 0.2, 0.1], [0.4, 0.28, 0.03], D, [0, 0, 20]]] },
  sun: { name: 'Sun', parts: [['sph', [0.5], [0, 0, 0], Y]].concat([...Array(8)].map((_, i) => ['cone', [0.1, 0.3], [Math.cos(i * Math.PI / 4) * 0.8, Math.sin(i * Math.PI / 4) * 0.8, 0], '#f08a24', [0, 0, i * 45 - 90]])) },
  building: { name: 'Building', parts: [['box', [0.6, 1.5, 0.6], [-0.3, 0, 0], A], ['box', [0.6, 1.0, 0.6], [0.35, -0.25, 0.1], W], ['box', [0.6, 0.5, 0.6], [0.05, -0.5, 0.5], D]] },
  export: { name: 'Export', parts: [['box', [1.2, 0.8, 0.2], [0, -0.35, 0], D], ['cyl', [0.1, 0.1, 0.8], [0, 0.25, 0.2], A], ['cone', [0.3, 0.4], [0, 0.75, 0.2], A]] },
  star: { name: 'Star', parts: [['cyl', [0.8, 0.8, 0.2], [0, 0, 0], Y, [90, 0, 0], 0, [1, 1, 1], 5]] },
  refresh: { name: 'Again', parts: [['tor', [0.6, 0.13, 8], [0, 0, 0], A, [0, 0, 30], 5], ['cone', [0.25, 0.4], [0.62, 0.25, 0], A, [0, 0, 20]]] },
  hourglass: { name: 'Time', parts: [['cone', [0.5, 0.7], [0, 0.35, 0], Y, [180, 0, 0]], ['cone', [0.5, 0.7], [0, -0.35, 0], Y], ['box', [1.1, 0.1, 0.5], [0, 0.72, 0], D], ['box', [1.1, 0.1, 0.5], [0, -0.72, 0], D]] },
  token: { name: '', parts: [['cyl', [0.8, 0.8, 0.25], [0, 0, 0], A, [90, 0, 0]], ['tor', [0.8, 0.07], [0, 0, 0.1], W]] },
};
const EMOJI = {
  '🔊': 'speaker', '🔈': 'speaker', '🔉': 'speaker', '🗣': 'bubble', '🧭': 'compass', '🔍': 'lens', '🔎': 'lens', '🗺': 'map', '📓': 'notebook', '📒': 'notebook',
  '🛂': 'passport', '🧩': 'puzzle', '👂': 'ear', '🌫': 'fog', '🍳': 'pan', '✏': 'pencil', '📋': 'board', '🌍': 'globe', '🌎': 'globe', '🌏': 'globe', '🌐': 'globe',
  '🎭': 'masks', '🎲': 'dice', '🃏': 'cards', '💬': 'bubble', '📖': 'book', '🎧': 'headphones', '🔢': 'bingo', '🏳': 'flag', '🚩': 'flag', '✅': 'check', '✔': 'check',
  '❌': 'cross', '▶': 'play', '🏆': 'trophy', '📍': 'pin', '📏': 'ruler', '📐': 'ruler', '☀': 'sun', '🏢': 'building', '🏗': 'building', '📤': 'export', '💾': 'export',
  '⭐': 'star', '🔁': 'refresh', '🔄': 'refresh', '⏳': 'hourglass', '⌛': 'hourglass',
};
// real emoji only: emoji-presentation characters, or text symbols followed by VS16 (so ↔, ▶, © stay text)
const RX = /\p{Emoji_Presentation}|\p{Extended_Pictographic}\uFE0F/gu;
const D2R = Math.PI / 180;
const urls = new Map();

function makeIcon(key) {
  const g = new THREE.Group();
  for (const [shape, d, p, col, r = [0, 0, 0], arc = 0, k = [1, 1, 1], seg] of ICONS[key].parts) {
    let geo;
    if (shape === 'box') geo = new THREE.BoxGeometry(...d);
    else if (shape === 'cyl') geo = new THREE.CylinderGeometry(d[0], d[1], d[2], seg || 24);
    else if (shape === 'sph') geo = new THREE.SphereGeometry(d[0], 24, 16);
    else if (shape === 'cone') geo = new THREE.ConeGeometry(d[0], d[1], 24);
    else geo = new THREE.TorusGeometry(d[0], d[1], 10, 36, arc || Math.PI * 2);
    const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: col }));
    m.position.set(...p); m.rotation.set(r[0] * D2R, r[1] * D2R, r[2] * D2R); m.scale.set(...k);
    g.add(m);
  }
  return g;
}

export function iconURL(key, size = 64) {
  const k = key + size;
  if (!urls.has(k)) urls.set(k, render(() => makeIcon(key), { style: 'icon', size, yaw: 0.35, pitch: 0.25 }).toDataURL());
  return urls.get(k);
}

/** An <img> for an icon key, decorative (the button carries the name). */
export const icon = (key, cls = '') => `<img class="i3d ${cls}" src="${iconURL(ICONS[key] ? key : 'token')}" alt="" aria-hidden="true" draggable="false">`;

function swap(node) {
  const text = node.nodeValue;
  RX.lastIndex = 0;
  if (!RX.test(text)) return;
  const host = node.parentElement;
  if (!host || host.closest('[data-noicons], textarea, input, select, option, script, style')) return;
  const frag = document.createDocumentFragment();
  let last = 0, names = [];
  text.replace(RX, (m, at) => {
    if (at > last) frag.appendChild(document.createTextNode(text.slice(last, at)));
    const key = EMOJI[m.replace('️', '')] || 'token';
    names.push(ICONS[key].name);
    const img = document.createElement('img');
    img.className = 'i3d'; img.alt = ''; img.setAttribute('aria-hidden', 'true'); img.draggable = false;
    img.src = iconURL(key);
    frag.appendChild(img);
    last = at + m.length;
    return m;
  });
  if (last < text.length) frag.appendChild(document.createTextNode(text.slice(last)));
  node.replaceWith(frag);
  // a button that was only an emoji still needs a name for VoiceOver
  const btn = host.closest('button, a, [role=button]');
  if (btn && !btn.getAttribute('aria-label') && !btn.textContent.trim()) btn.setAttribute('aria-label', btn.title || names.join(' '));
}

export function iconize(root) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const hits = [];
  while (walker.nextNode()) { RX.lastIndex = 0; if (RX.test(walker.currentNode.nodeValue)) hits.push(walker.currentNode); }
  hits.forEach(swap);
}

let pending = false;
new MutationObserver(() => {
  if (pending) return;
  pending = true;
  requestAnimationFrame(() => { pending = false; iconize(document.body); });
}).observe(document.documentElement, { childList: true, subtree: true, characterData: true });

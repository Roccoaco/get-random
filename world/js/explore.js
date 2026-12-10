// Explore: the Painted Front globe (explore/, a self-contained page) over the Open World, in an iframe so its
// three.js r128 and globals never meet the world's own. Its city pins open walkable sites built from the cities' real
// Blender models; ▶ on Milan instead brings you back here, into the real-map Milan zone. Opened from the M menu.
import { S } from './state.js';
import * as MI from './milan.js';
import { fill as fillIcons } from './ui.js';

let api, root = null, frame = null;
const T = {
  en: ['Explore', 'Back to the Open World', 'The globe, the cities’ landmarks and the painted planets'],
  it: ['Esplora', "Torna all'Open World", 'Il globo, i monumenti delle città e i pianeti dipinti'],
  fr: ['Explorer', "Retour à l'Open World", 'Le globe, les monuments des villes et les planètes peintes'],
  de: ['Entdecken', 'Zurück zur Open World', 'Der Globus, die Sehenswürdigkeiten der Städte und die gemalten Planeten'],
  es: ['Explorar', 'Volver al Open World', 'El globo, los monumentos de las ciudades y los planetas pintados'],
};
const tr = i => (T[S.lang] || T.en)[i];
const ZONES = { mxp: () => MI.available() };   // cities that have a real-map zone in the Open World

export function init(a) {
  api = a;
  document.querySelector('#tools').insertAdjacentHTML('beforeend', '<button data-p="explore" title="Explore: the globe and the cities’ landmarks">Explore</button>');
  document.querySelector('#tools').addEventListener('click', e => { if (e.target.closest('[data-p=explore]')) open(); });
  addEventListener('keydown', e => { if (e.key === 'Escape' && isOpen()) { e.preventDefault(); close(); } });
  // what the Explore page asks of the world (same origin: it calls these directly)
  window.openWorldExplore = {
    hasZone: code => !!(ZONES[code] && ZONES[code]()),
    play: (i, city) => { if (city && city.code === 'mxp') { close(); api.closeOverlays(); MI.enter(); } },
  };
}
export const isOpen = () => !!root && !root.hidden;

function build() {
  root = document.createElement('section'); root.id = 'explore'; root.hidden = true;
  root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-labelledby', 'explore-h');
  root.innerHTML = `<header><h2 id="explore-h"></h2><small></small><button class="soft" data-back><i data-ic="close"></i><span></span></button></header>
    <iframe title="Explore" allow="fullscreen; pointer-lock" src="explore/index.html"></iframe>`;
  document.body.append(root); frame = root.querySelector('iframe');
  root.querySelector('[data-back]').onclick = close;
  words(); fillIcons(root);
}
function words() { root.querySelector('h2').textContent = tr(0); root.querySelector('header small').textContent = tr(2); root.querySelector('[data-back] span').textContent = tr(1); }

export function open() {
  if (!root) build();
  words(); api.closeOverlays(); root.hidden = false; api.paused = true; document.body.classList.add('explore-open');
  try { frame.contentWindow.Explore?.start(); } catch (e) {}
  setTimeout(() => frame.focus(), 50);
}
export function close() {
  if (!root || root.hidden) return;
  try { const w = frame.contentWindow; w.document.exitPointerLock?.(); w.toMenu?.(); w.Explore?.stop(); } catch (e) {}
  root.hidden = true; api.paused = false; document.body.classList.remove('explore-open');
}

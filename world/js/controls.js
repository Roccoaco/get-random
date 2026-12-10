// Controls: every key and gesture of the Open World in one pop-up card, opened with C (or the
// "Controls" button next to Menu). It replaces the help line that used to sit in the bottom-left
// corner. The card also holds the few switches that change how the world talks to you.
//
// Also here: the close button of the place card (#zone, e.g. "Il mercato"). Closing it folds the
// card into a small tab with the place's name; the tab opens it again, and walking into another
// place opens the new card as usual.
import { S, save, langColor } from './state.js';
import { fill as fillIcons } from './ui.js';

const $ = s => document.querySelector(s);
let root, isOpen = false, opener = null;

const KEYS = [
  ['Move', [
    [['W', 'A', 'S', 'D'], 'Walk (or the arrow keys)'],
    [['Shift'], 'Run while you hold it'],
    [['Drag'], 'Look around'],
    [['Wheel'], 'Camera closer or farther'],
  ]],
  ['Learn', [
    [['Click'], 'Anything in the world: hear and read its name'],
    [['L'], 'Next language: IT → EN → FR → DE'],
    [['Map'], 'Click the map in the corner to enlarge it'],
  ]],
  ['Open', [
    [['M'], 'Menu: Play, Culture, Atlas, Explore and more'],
    [['1', '…', '8'], 'In the menu: go straight to a place'],
    [['C'], 'This card'],
    [['Esc'], 'Close what is open'],
  ]],
];
const TOUCH = [
  ['Stick', 'The round pad bottom-left walks; push it to the edge to run'],
  ['Swipe', 'Look around'], ['Tap', 'Anything in the world: hear and read its name'],
];

export function init() {
  $('#top').insertAdjacentHTML('beforeend',
    '<button id="ctrlbtn" aria-haspopup="dialog" aria-expanded="false" title="Controls (C)"><i data-ic="keyboard"></i><span>Controls</span><kbd>C</kbd></button>');
  $('#ctrlbtn').onclick = () => toggle();
  document.body.insertAdjacentHTML('beforeend', `<div id="controls" hidden>
    <div class="cbg" data-close></div>
    <section class="ccard" role="dialog" aria-modal="true" aria-labelledby="ctrl-h">
      <header><div><span class="eyebrow">Open World</span><h2 id="ctrl-h">Controls</h2></div>
        <button class="x" data-close aria-label="Close the controls"><i data-ic="close"></i></button></header>
      <div class="cgrid">${KEYS.map(([h, rows]) => `<section><h3>${h}</h3><dl>${rows.map(([k, t]) =>
        `<div><dt>${k.map(x => x === '…' ? '<span>–</span>' : `<kbd>${x}</kbd>`).join('')}</dt><dd>${t}</dd></div>`).join('')}</dl></section>`).join('')}
        <section class="touch"><h3>On a touch screen</h3><dl>${TOUCH.map(([k, t]) => `<div><dt><kbd>${k}</kbd></dt><dd>${t}</dd></div>`).join('')}</dl></section>
      </div>
      <div class="cset" role="group" aria-label="Settings">
        <label><input type="checkbox" data-s="autoSpeak"> Say each word aloud when I click it</label>
        <label><input type="checkbox" data-s="triad"> Show the word in the other languages too</label>
        <label class="secs">Labels stay <input type="range" min="3" max="15" step="1" data-s="labelSecs"> <output></output> s</label>
      </div>
      <p class="cfoot"><kbd>C</kbd> opens and closes this card · <kbd>Esc</kbd> closes</p>
    </section></div>`);
  root = $('#controls');
  fillIcons(root); fillIcons($('#ctrlbtn'));
  root.addEventListener('click', e => { if (e.target.closest('[data-close]')) close(); });
  root.addEventListener('input', e => {
    const k = e.target.dataset.s; if (!k) return;
    S[k] = e.target.type === 'checkbox' ? e.target.checked : +e.target.value;
    if (k === 'labelSecs') root.querySelector('.secs output').textContent = S[k];
    save();
  });
  addEventListener('keydown', onKey, true);
  zoneClose();
}

const typing = e => e.target.closest?.('input, textarea, select, [contenteditable]');
function onKey(e) {
  if (e.ctrlKey || e.metaKey || e.altKey || typing(e)) return;
  if (['menu-open', 'atlas-open', 'explore-open'].some(c => document.body.classList.contains(c))) return;
  if (e.code === 'KeyC') { e.preventDefault(); e.stopPropagation(); toggle(); return; }
  if (!isOpen) return;
  if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); return; }
  if (e.key === 'Tab') {
    const f = [...root.querySelectorAll('button, input')], i = f.indexOf(document.activeElement);
    if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
  }
  e.stopPropagation();          // no walking while the card is open
}

export const toggle = () => (isOpen ? close() : open());
export function open() {
  if (isOpen) return;
  isOpen = true; opener = document.activeElement;
  root.style.setProperty('--c', langColor(S.lang));
  root.querySelector('[data-s=autoSpeak]').checked = S.autoSpeak !== false;
  root.querySelector('[data-s=triad]').checked = !!S.triad;
  root.querySelector('[data-s=labelSecs]').value = S.labelSecs;
  root.querySelector('.secs output').textContent = S.labelSecs;
  root.hidden = false; document.body.classList.add('controls-open');
  $('#ctrlbtn').setAttribute('aria-expanded', 'true');
  requestAnimationFrame(() => root.classList.add('on'));
  setTimeout(() => root.querySelector('.x').focus({ preventScroll: true }), 30);
}
export function close() {
  if (!isOpen) return;
  isOpen = false;
  root.classList.remove('on'); document.body.classList.remove('controls-open');
  $('#ctrlbtn').setAttribute('aria-expanded', 'false');
  setTimeout(() => { if (!isOpen) root.hidden = true; }, 200);
  if (opener?.isConnected) opener.focus({ preventScroll: true });
}

// ------------------------------------------------------------------ place card: close and reopen
function zoneClose() {
  const z = $('#zone');
  z.insertAdjacentHTML('afterend', '<button id="zonetab" hidden data-ib-done="1" aria-label="Open the place card"><span></span><i data-ic="chevR"></i></button>');
  const tab = $('#zonetab');
  fillIcons(tab);
  let dismissed = null;                                   // the place whose card you closed
  const name = () => z.querySelector('.zn')?.firstChild?.textContent?.trim() || '';
  const sync = () => {
    if (!z.querySelector('.zx') && z.firstElementChild) {
      z.insertAdjacentHTML('afterbegin', '<button class="zx" data-zclose aria-label="Close the place card" title="Close"><i data-ic="close"></i></button>');
      fillIcons(z.querySelector('.zx'));
    }
    const n = name();
    if (dismissed && n && n !== dismissed) dismissed = null;   // a new place: show its card again
    const hide = !!dismissed && z.classList.contains('show');
    z.classList.toggle('closed', hide);
    tab.hidden = !hide;
    if (hide) tab.querySelector('span').textContent = dismissed;
  };
  new MutationObserver(sync).observe(z, { childList: true, attributes: true, attributeFilter: ['class'] });
  z.addEventListener('click', e => {
    if (!e.target.closest('[data-zclose]')) return;
    e.stopPropagation();
    dismissed = name(); sync();
  }, true);
  tab.onclick = () => { dismissed = null; sync(); z.querySelector('.zx')?.focus({ preventScroll: true }); };
}

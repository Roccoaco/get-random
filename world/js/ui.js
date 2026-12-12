// Interface icons: one family of rounded line glyphs (24-unit grid, 2-unit stroke, round caps),
// used everywhere the interface once used emoji. Markup anywhere in the page writes
// <i data-ic="speaker"></i> (or calls ico('speaker')); fill() swaps in the SVG, and a button that
// holds only an icon becomes a round icon button with a spoken name for VoiceOver.

// Path specs: plain = stroked path; 'c cx cy r' = circle; 'r x y w h rx' = rect; 'f …' = filled path
const G = {
  speaker: ['M4 9.5h3.5L12 5.5v13l-4.5-4H4z', 'M15.5 9a4.2 4.2 0 0 1 0 6', 'M18.2 6.5a8 8 0 0 1 0 11'],
  slow: ['M4.5 17.5a7.5 7.5 0 1 1 15 0', 'M12 17.5l-3.2-4.4', 'c 12 17.5 1.2'],
  pencil: ['M5 19l1-4.2L15.8 5a2 2 0 0 1 2.8 0l.4.4a2 2 0 0 1 0 2.8L9.2 18z', 'M13.8 7l3.2 3.2'],
  close: ['M7 7l10 10', 'M17 7L7 17'],
  compass: ['c 12 12 8.5', 'M15.4 8.6l-1.8 5-5 1.8 1.8-5z'],
  search: ['c 11 11 6', 'M19.5 19.5l-4.2-4.2'],
  map: ['M3.5 6.5l5.5-2 6 2 5.5-2v13l-5.5 2-6-2-5.5 2z', 'M9 4.5v13', 'M15 6.5v13'],
  notebook: ['r 5.5 3.5 13 17 2.5', 'M9 3.5v17', 'M12 8.5h3.5', 'M12 12h3.5'],
  passport: ['r 5.5 3 13 18 2.5', 'c 12 10.5 2.8', 'M9 16.5h6'],
  puzzle: ['M5 9V6.5A1.5 1.5 0 0 1 6.5 5H9a2 2 0 1 1 4 0h2.5A1.5 1.5 0 0 1 17 6.5V9a2 2 0 1 1 0 4v4.5a1.5 1.5 0 0 1-1.5 1.5H13a2 2 0 1 0-4 0H6.5A1.5 1.5 0 0 1 5 17.5V13a2 2 0 1 0 0-4z'],
  headphones: ['M4.5 15v-3a7.5 7.5 0 0 1 15 0v3', 'r 3.5 14 4 6 1.8', 'r 16.5 14 4 6 1.8'],
  cloud: ['M7.5 18h9.5a3.8 3.8 0 0 0 .4-7.6A5.8 5.8 0 0 0 6.3 11 3.6 3.6 0 0 0 7.5 18z'],
  pot: ['M4.5 11.5h13v1.5a5.5 5.5 0 0 1-5.5 5.5h-2A5.5 5.5 0 0 1 4.5 13z', 'M17.5 12.5h3', 'M9 4.5c0 1.6 1.6 1.6 1.6 3.2', 'M13 4.5c0 1.6 1.6 1.6 1.6 3.2'],
  sparkle: ['M12 3.5l1.9 5 5.1 1.9-5.1 1.9-1.9 5-1.9-5-5.1-1.9 5.1-1.9z', 'M18.5 16l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z'],
  pin: ['M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z', 'c 12 10 2.3'],
  culture: ['c 12 12 8.5', 'M8.5 14a4.2 4.2 0 0 0 7 0', 'f M8.2 9.6a1.2 1.2 0 1 0 2.4 0a1.2 1.2 0 1 0-2.4 0z', 'f M13.4 9.6a1.2 1.2 0 1 0 2.4 0a1.2 1.2 0 1 0-2.4 0z'],
  board: ['r 5.5 4.5 13 16.5 2.5', 'r 9 3 6 3.5 1.2', 'M9 11.5h6', 'M9 15.5h4'],
  check: ['M5.5 12.5l4.2 4.2L18.5 8'],
  checkCircle: ['c 12 12 8.5', 'M8.3 12.3l2.5 2.5 5-5.2'],
  help: ['c 12 12 8.5', 'M9.6 9.6a2.5 2.5 0 1 1 3.4 2.3c-.6.3-1 .9-1 1.6', 'f M11 16.6a1 1 0 1 0 2 0a1 1 0 1 0-2 0z'],
  bulb: ['M9.5 17.5h5', 'M10.3 20.5h3.4', 'M12 3.5a5.8 5.8 0 0 0-3.3 10.6c.5.4.8 1 .8 1.6v.3h5v-.3c0-.6.3-1.2.8-1.6A5.8 5.8 0 0 0 12 3.5z'],
  chat: ['M5.5 5h13A2.5 2.5 0 0 1 21 7.5v7a2.5 2.5 0 0 1-2.5 2.5H11l-4.5 3.5V17h-1A2.5 2.5 0 0 1 3 14.5v-7A2.5 2.5 0 0 1 5.5 5z'],
  play: ['f M8 5.8v12.4a.8.8 0 0 0 1.2.7l10-6.2a.8.8 0 0 0 0-1.4l-10-6.2A.8.8 0 0 0 8 5.8z'],
  dice: ['r 4 4 16 16 4', 'f M7.6 8.8a1.2 1.2 0 1 0 2.4 0a1.2 1.2 0 1 0-2.4 0z', 'f M10.8 12a1.2 1.2 0 1 0 2.4 0a1.2 1.2 0 1 0-2.4 0z', 'f M14 15.2a1.2 1.2 0 1 0 2.4 0a1.2 1.2 0 1 0-2.4 0z'],
  globe: ['c 12 12 8.5', 'M3.5 12h17', 'M12 3.5c2.6 2.6 2.6 14.4 0 17', 'M12 3.5c-2.6 2.6-2.6 14.4 0 17'],
  cards: ['r 3.5 6 11 14 2', 'M9 4.5l9.4 1.6a2 2 0 0 1 1.6 2.3L18 18.5'],
  book: ['M3.5 5.5H9a3 3 0 0 1 3 3v11a2.2 2.2 0 0 0-2.2-2.2H3.5z', 'M20.5 5.5H15a3 3 0 0 0-3 3v11a2.2 2.2 0 0 1 2.2-2.2h6.3z'],
  bingo: ['r 4 4 16 16 3', 'M4 9.3h16', 'M4 14.7h16', 'M9.3 4v16', 'M14.7 4v16'],
  copy: ['r 8.5 8.5 11.5 11.5 2.5', 'M15.5 8.5V6.5A2.5 2.5 0 0 0 13 4H6.5A2.5 2.5 0 0 0 4 6.5V13a2.5 2.5 0 0 0 2.5 2.5h2'],
  locate: ['c 12 12 3', 'c 12 12 7.5', 'M12 2.5v2', 'M12 19.5v2', 'M2.5 12h2', 'M19.5 12h2'],
  menu: ['M4.5 7h15', 'M4.5 12h15', 'M4.5 17h15'],
  mountain: ['M3 19l6.2-10 4.3 6.4 2.3-3.2L21 19z'],
  external: ['M14 4.5h5.5V10', 'M19.5 4.5L11 13', 'M17.5 14v4a1.5 1.5 0 0 1-1.5 1.5H6A1.5 1.5 0 0 1 4.5 18V8A1.5 1.5 0 0 1 6 6.5h4'],
  flag: ['M5.5 21V4', 'M5.5 4.5h11l-2.2 4 2.2 4h-11'],
  lens: ['c 11 11 6', 'M19.5 19.5l-4.2-4.2', 'M8.5 11h5'],
  plus: ['M12 5v14', 'M5 12h14'],
  chevR: ['M9.5 6l6 6-6 6'],
  left: ['M10 6l-6 6 6 6', 'M4 12h16'],
  right: ['M14 6l6 6-6 6', 'M20 12H4'],
  shirt: ['M8.5 3.5L4 6l-1.5 4.5 3.5 1.5L7 10v10.5h10V10l1 2 3.5-1.5L20 6l-4.5-2.5c-.5 2-2 3-3.5 3s-3-1-3.5-3z'],
  keyboard: ['r 3 6 18 12 2.5', 'M7 10h.01', 'M10.3 10h.01', 'M13.7 10h.01', 'M17 10h.01', 'M7.5 14h9'],
  grid4: ['r 4 4 7 7 1.8', 'r 13 4 7 7 1.8', 'r 4 13 7 7 1.8', 'r 13 13 7 7 1.8'],
  write: ['M4 19.5h7', 'M4 15.5h4', 'M13 18l1-4L19.5 8.5a1.8 1.8 0 0 1 2.5 2.5L16.5 16.5z'],
  backpack: ['M7 9.5a5 5 0 0 1 10 0v9a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2z', 'M10 4.8V4a2 2 0 0 1 4 0v.8', 'M9.5 13.5h5', 'r 9.5 13.5 5 4 1'],
  folder: ['M3.5 7a2 2 0 0 1 2-2h4l2 2.5h7a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z'],
  folderPlus: ['M3.5 7a2 2 0 0 1 2-2h4l2 2.5h7a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z', 'M12 11v5', 'M9.5 13.5h5'],
  download: ['M12 4v11', 'M7.5 10.5L12 15l4.5-4.5', 'M5 19.5h14'],
  trash: ['M5 7h14', 'M9.5 7V5h5v2', 'M7 7l1 12.5h8L17 7'],
  edit: ['M5 19l1-4.2L15.8 5a2 2 0 0 1 2.8 0l.4.4a2 2 0 0 1 0 2.8L9.2 18z', 'M13.5 7.5l3 3'],
  mic: ['r 9 3.5 6 11 3', 'M5.5 11.5a6.5 6.5 0 0 0 13 0', 'M12 18v2.5'],
  chest: ['r 3.5 10 17 9.5 1.5', 'M3.5 10a5 5 0 0 1 5-5h7a5 5 0 0 1 5 5', 'M3.5 13h17', 'r 10.5 11.5 3 3.5 .8'],
  note: ['M6 3.5h8.5L19 8v12.5H6z', 'M14 3.5V8h5', 'M9 12.5h6', 'M9 16h6'],
  train: ['r 6 3.5 12 13 3', 'M6 11h12', 'M9 20.5l1.5-2.5', 'M15 20.5l-1.5-2.5', 'f M8.6 14a1 1 0 1 0 2 0a1 1 0 1 0-2 0z', 'f M13.4 14a1 1 0 1 0 2 0a1 1 0 1 0-2 0z'],
  telescope: ['M4 13.5l11-5.5 2 4-11 5.5z', 'M15 8l3-1.5 2 4-3 1.5', 'M10 15.5l-2 5', 'M11.5 15l2.5 5.5'],
  plate: ['c 12 12 8.5', 'c 12 12 4.5'],
  palette: ['M12 3.5a8.5 8.5 0 0 0 0 17c1.1 0 1.6-.8 1.6-1.6 0-1.2-1-1.6-1-2.6 0-.9.7-1.6 1.6-1.6h2.1a4.2 4.2 0 0 0 4.2-4.2c0-3.9-3.8-7-8.5-7z', 'f M7.3 11.2a1.1 1.1 0 1 0 2.2 0a1.1 1.1 0 1 0-2.2 0z', 'f M10.4 7.5a1.1 1.1 0 1 0 2.2 0a1.1 1.1 0 1 0-2.2 0z', 'f M14.5 8.6a1.1 1.1 0 1 0 2.2 0a1.1 1.1 0 1 0-2.2 0z'],
};
// readable names: used for icon-only buttons that have no title
const NAME = { speaker: 'Listen', slow: 'Slowly', pencil: 'Sketch', close: 'Close', compass: 'Hint', search: 'Lens', map: 'Map', notebook: 'Notebook',
  passport: 'Passport', puzzle: 'Riddle', headphones: 'Listen', cloud: 'Fog', pot: 'Recipe', sparkle: 'Well done', pin: 'Find it', culture: 'Culture',
  board: 'Workbook', check: 'Check', checkCircle: 'Correct', help: 'Not quite', bulb: 'Model answer', chat: 'Say it', play: 'Play', dice: 'Random',
  globe: 'Atlas', cards: 'Cards', book: 'Story', bingo: 'Bingo', copy: 'Copy', locate: 'Find me', menu: 'Menu', mountain: 'Elevation', external: 'Open',
  flag: 'Flag', lens: 'Lens', plus: 'Add', palette: 'Colour', chevR: 'Open', keyboard: 'Controls',
  grid4: 'Choose the right word', write: 'Write it', backpack: 'Backpack', folder: 'Folder', folderPlus: 'New folder', download: 'Download',
  trash: 'Delete', edit: 'Rename', mic: 'Say it aloud', chest: 'Chest', note: 'Note', train: 'Train', telescope: 'Explore', plate: 'Order' };

function body(spec) {
  return spec.map(p => {
    if (p.startsWith('c ')) { const [x, y, r] = p.slice(2).split(' '); return `<circle cx="${x}" cy="${y}" r="${r}"/>`; }
    if (p.startsWith('r ')) { const [x, y, w, h, rx] = p.slice(2).split(' '); return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}"/>`; }
    if (p.startsWith('f ')) return `<path d="${p.slice(2)}" fill="currentColor" stroke="none"/>`;
    return `<path d="${p}"/>`;
  }).join('');
}
const cache = {};
/** SVG markup for an icon name (decorative: the button or text around it carries the meaning). */
export function ico(name, cls = '') {
  const k = G[name] ? name : 'sparkle';
  cache[k] ||= body(G[k]);
  return `<svg class="ic ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${cache[k]}</svg>`;
}
export const has = name => !!G[name];

// Anything that still looks like an emoji (say, inside user data) is dropped, never shown.
const EMOJI = /\p{Emoji_Presentation}|\p{Extended_Pictographic}️?/gu;

/** Swap <i data-ic> markers for SVGs and give icon-only buttons a round shape and a name. */
export function fill(root = document.body) {
  root.querySelectorAll('i[data-ic]').forEach(i => {
    const name = i.dataset.ic;
    const t = document.createElement('template'); t.innerHTML = ico(name, i.className);
    const svg = t.content.firstChild; svg.dataset.n = name;
    i.replaceWith(svg);
  });
  root.querySelectorAll('button:not([data-ib-done])').forEach(b => {
    b.dataset.ibDone = '1';
    const svg = b.querySelector(':scope > svg.ic');
    if (!svg) return;
    if (!b.textContent.trim()) {
      b.classList.add('ib');
      if (!b.getAttribute('aria-label')) b.setAttribute('aria-label', b.title || NAME[svg.dataset.n] || 'Button');
    } else b.classList.add('wi');
  });
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const hits = [];
  while (w.nextNode()) { EMOJI.lastIndex = 0; if (EMOJI.test(w.currentNode.nodeValue)) hits.push(w.currentNode); }
  hits.forEach(n => { if (!n.parentElement?.closest('textarea, input, script, style')) n.nodeValue = n.nodeValue.replace(EMOJI, '').replace(/^\s+/, m => (n.previousSibling ? m : '')); });
}

let pending = false;
new MutationObserver(() => {
  if (pending) return;
  pending = true;
  requestAnimationFrame(() => { pending = false; fill(document.body); });
}).observe(document.documentElement, { childList: true, subtree: true, characterData: true });

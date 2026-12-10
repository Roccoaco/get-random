// The Backpack, and the chests that fill it.
//
// Chests (they replace the old "Cultural gaps" activity) stand in every place of the world. Opening one
// gives three of that place's words: they go straight into the Backpack, and each can be located in the
// world (the arrow and the map point to it). Words found by clicking things go into the Backpack too.
//
// The Backpack (button above the map, or B) holds three things, each with its own folders:
//   Words     every word found, in folders the learner makes (drag a word onto a folder, or use its menu)
//   Notes     notes the learner writes: saved here, downloadable one by one or a folder at a time
//   Sketches  drawings made from the object card
// The old Notebook lives here now. Everything stays in this browser (localStorage, js/state.js).
import * as THREE from '../vendor/three.bundle.js';
import { S, W, save, word, langMeta, langColor, collect, inLens, speak, toast, esc, zoneOf } from './state.js';
import { openPanel, closePanels } from './activities.js';

let api;
const $ = s => document.querySelector(s);
const B = () => S.bag;
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const zoneName = (zid, l = S.lang) => { const z = zoneOf(zid); if (!z) return ''; const n = z.name[l]; return n.charAt(0).toUpperCase() + n.slice(1); };
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);

// ================================================================================== chests in the world
const chests = [];        // { zone, g, lid, glow, open }
function chestModel() {
  const g = new THREE.Group();
  const wood = new THREE.MeshLambertMaterial({ color: '#8a5530' }), dark = new THREE.MeshLambertMaterial({ color: '#5e3a20' });
  const gold = new THREE.MeshStandardMaterial({ color: '#e5b93f', metalness: 0.6, roughness: 0.35 });
  const base = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.72, 0.86), wood); base.position.y = 0.36;
  const lid = new THREE.Group(); lid.position.set(0, 0.72, -0.43);          // hinge on the back edge
  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.43, 0.43, 1.3, 18, 1, false, 0, Math.PI), wood);
  top.rotation.z = Math.PI / 2; top.position.set(0, 0, 0.43); lid.add(top);
  for (const x of [-0.5, 0.5]) {
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.74, 0.9), gold); band.position.set(x, 0.36, 0); g.add(band);
    const arc = new THREE.Mesh(new THREE.CylinderGeometry(0.445, 0.445, 0.1, 18, 1, true, 0, Math.PI), gold);
    arc.rotation.z = Math.PI / 2; arc.position.set(x, 0, 0.43); lid.add(arc);
  }
  const lock = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.24, 0.06), gold); lock.position.set(0, 0.62, 0.45);
  const foot = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.08, 0.96), dark); foot.position.y = 0.04;
  g.add(base, lock, foot, lid);
  g.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
  // a soft sun-yellow glow above a closed chest: something to find
  const cv = document.createElement('canvas'); cv.width = cv.height = 64;
  const c = cv.getContext('2d'), gr = c.createRadialGradient(32, 32, 2, 32, 32, 30);
  gr.addColorStop(0, 'rgba(255,236,150,1)'); gr.addColorStop(1, 'rgba(255,214,90,0)'); c.fillStyle = gr; c.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  glow.scale.set(1.6, 1.6, 1); glow.position.y = 1.6; g.add(glow);
  return { g, lid, glow };
}
function spot(z, i) {
  // a free place inside the zone, the same every time (seeded by the zone): not on a road, not in a house
  let h = 0; for (const ch of z.id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  for (let k = 0; k < 60; k++) {
    const a = ((h % 360) + k * 47 + i * 120) * Math.PI / 180, r = z.radius * (0.3 + ((h >> 3) % 30 + k * 7) % 40 / 100);
    const x = z.center[0] + Math.cos(a) * r, zz = z.center[1] + Math.sin(a) * r;
    if (!api.blocked(x, zz) && !api.blocked(x + 1.2, zz) && !api.blocked(x - 1.2, zz) && api.roadDist(x, zz) > 4) return [x, zz];
  }
  return [z.center[0] + 3, z.center[1] + 3];
}
function placeChests() {
  for (const z of W.world.zones) {
    if (z.id === 'restaurant') continue;                 // the restaurant has its own chest inside (restaurant.js)
    addChest(z.id, ...spot(z, 0));
  }
}
export function addChest(zone, x, z, yaw) {
  const { g, lid, glow } = chestModel();
  g.position.set(x, api.groundAt(x, z), z);
  const zz = zoneOf(zone);
  g.rotation.y = yaw ?? (zz ? Math.atan2(zz.center[0] - x, zz.center[1] - z) : 0);
  g.traverse(m => { m.userData.chest = zone; });
  api.scene.add(g);
  const ch = { zone, g, lid, glow, open: !!B().chests[zone], t: 0 };
  if (ch.open) { lid.rotation.x = -1.9; glow.visible = false; }
  chests.push(ch);
  api.collider(x, z, 0.9);
  return ch;
}
export const pickList = () => chests.flatMap(c => { const l = []; c.g.traverse(m => m.isMesh && l.push(m)); return l; });
export function setVisible(v) { chests.forEach(c => (c.g.visible = v)); }
export function tick(t) {
  for (const c of chests) {
    if (!c.open) { c.glow.position.y = 1.6 + Math.sin(t * 2 + c.g.position.x) * 0.12; c.glow.material.opacity = 0.65 + Math.sin(t * 3) * 0.25; }
    if (c.anim !== undefined) { c.anim = Math.min(1, c.anim + 0.04); c.lid.rotation.x = -1.9 * (1 - (1 - c.anim) ** 3); if (c.anim >= 1) delete c.anim; }
  }
}
export const chestsDone = zid => !!B().chests[zid];
export const hasChest = zid => chests.some(c => c.zone === zid);

/** Open a chest: three words of the place, straight into the Backpack, each one locatable. */
export function openChest(zid) {
  const c = chests.find(x => x.zone === zid); if (!c) return;
  let rec = B().chests[zid];
  if (!rec) {
    const got = S.collected[S.lang] || {};
    const pool = Object.keys(W.world.words).filter(id => W.world.words[id].zone === zid && !id.startsWith('zone:') && id !== 'noticeboard' && inLens(id) && api.nearest(id));
    const fresh = pool.filter(id => !got[id]), rest = pool.filter(id => got[id]);
    const ids = [...shuffle(fresh), ...shuffle(rest)].slice(0, 3);
    rec = B().chests[zid] = { ids, at: Date.now() };
    c.open = true; c.anim = 0; c.glow.visible = false;
    S.points += 10;
    save();
  }
  let added = 0;
  for (const id of rec.ids) if (collect(id, 'chest')) added++;
  if (rec.ids[0]) speak(word(rec.ids[0]));
  const b = openPanel(`<i data-ic="chest"></i> ${esc(chestTitle())} · ${esc(zoneName(zid))}`, `
    <p class="lead">${added ? `${added} new word${added > 1 ? 's' : ''} in your Backpack.` : 'These words are in your Backpack.'} Find each one in the world: <b>Locate</b> points the arrow at it.</p>
    <div class="chestwords">${rec.ids.map(id => `<article class="cw" data-id="${id}">
      <b>${esc(word(id))}</b>
      <div class="row"><button class="ib" data-say title="Listen"><i data-ic="speaker"></i></button>
      <button data-loc><i data-ic="locate"></i> Locate</button>
      <span class="inbag"><i data-ic="backpack"></i> in your Backpack</span></div></article>`).join('')}</div>
    <div class="foot"><button class="primary" data-bag><i data-ic="backpack"></i> Open the Backpack</button></div>`);
  b.addEventListener('click', e => {
    const card = e.target.closest('[data-id]'), id = card?.dataset.id;
    if (e.target.closest('[data-say]') && id) speak(word(id));
    if (e.target.closest('[data-loc]') && id) locate(id);
    if (e.target.closest('[data-bag]')) open('words');
  });
  bump(); api.refresh?.();
}
const chestTitle = () => ({ it: 'Il baule', fr: 'Le coffre', de: 'Die Truhe', en: 'The chest' }[S.lang]);
function locate(id) {
  const r = api.nearest(id);
  if (!r) { toast('That one is not in this part of the world.'); return; }
  api.setTarget([r.o.p[0], r.o.p[2]]); closePanels();
  toast(`${cap(word(id))}: follow the arrow, then click it.`, 3200);
}
function shuffle(a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

// ================================================================================== the Backpack
let view = { tab: 'words', folder: 'all', note: null, q: '', sort: 'new' };
const folders = kind => B().folders.filter(f => f.kind === kind);
const wordIds = () => Object.keys(S.collected[S.lang] || {}).filter(id => W.world.words[id]);
const inFolder = (kind, f, items) => f === 'all' ? items : f === 'none' ? items.filter(x => !folderOf(kind, x)) : items.filter(x => folderOf(kind, x) === f);
const folderOf = (kind, x) => (kind === 'words' ? B().wf[x] : x.folder) || null;

function bump() {
  const n = wordIds().length, el = $('#bagbtn b');
  if (el) { el.textContent = n; $('#bagbtn').classList.remove('pop'); void $('#bagbtn').offsetWidth; $('#bagbtn').classList.add('pop'); }
}
export const refresh = bump;

export function open(tab) {
  if (tab) { view.tab = tab; view.folder = 'all'; }
  const kind = view.tab === 'sketches' ? null : view.tab;
  const w = wordIds(), notes = B().notes, sk = S.sketches;
  const counts = { words: w.length, notes: notes.length, sketches: sk.length };
  const b = openPanel(`<i data-ic="backpack"></i> Backpack <small>${esc(langMeta(S.lang).name)} · ${S.points} points</small>`, `
    <div class="bagtabs" role="tablist">${[['words', 'Words', 'pin'], ['notes', 'Notes', 'note'], ['sketches', 'Sketches', 'pencil']].map(([k, l, ic]) =>
      `<button role="tab" aria-selected="${view.tab === k}" data-tab="${k}"><i data-ic="${ic}"></i> ${l} <b>${counts[k]}</b></button>`).join('')}</div>
    <div class="bag ${kind ? '' : 'nofold'}">
      ${kind ? `<nav class="folders" aria-label="Folders">${folderList(kind)}</nav>` : ''}
      <section class="bagmain">${view.tab === 'words' ? wordsView() : view.tab === 'notes' ? notesView() : sketchesView()}</section>
    </div>`, true);
  $('#panel').classList.add('bagp');
  wire(b, kind);
  bump();
}

function folderList(kind) {
  const items = kind === 'words' ? wordIds() : B().notes;
  const row = (id, name, n, own) => `<div class="fold ${view.folder === id ? 'on' : ''}" data-f="${id}" ${own ? 'data-drop' : id === 'none' ? 'data-drop' : ''}>
      <button class="fname" data-open-f="${id}"><i data-ic="${id === 'all' ? 'backpack' : 'folder'}"></i> <span>${esc(name)}</span> <small>${n}</small></button>
      ${own ? `<button class="ib sm" data-ren="${id}" title="Rename"><i data-ic="edit"></i></button><button class="ib sm" data-del="${id}" title="Delete the folder (its contents stay)"><i data-ic="trash"></i></button>` : ''}</div>`;
  return `${row('all', kind === 'words' ? 'All words' : 'All notes', items.length)}
    ${row('none', 'Not in a folder', inFolder(kind, 'none', items).length)}
    ${folders(kind).map(f => row(f.id, f.name, inFolder(kind, f.id, items).length, true)).join('')}
    <form class="newf" data-newf><input name="f" placeholder="New folder" maxlength="32" aria-label="New folder name"><button class="ib sm" title="Create the folder"><i data-ic="folderPlus"></i></button></form>`;
}

function wordsView() {
  let ids = inFolder('words', view.folder, wordIds());
  const q = view.q.trim().toLowerCase();
  if (q) ids = ids.filter(id => word(id).toLowerCase().includes(q));
  const when = B().when[S.lang] || {};
  ids.sort(view.sort === 'az' ? (a, b) => word(a).localeCompare(word(b), S.lang)
    : view.sort === 'place' ? (a, b) => (W.world.words[a].zone || '').localeCompare(W.world.words[b].zone || '') || word(a).localeCompare(word(b))
    : (a, b) => (when[b] || 0) - (when[a] || 0));
  const fopts = id => `<option value="">Not in a folder</option>${folders('words').map(f => `<option value="${f.id}" ${B().wf[id] === f.id ? 'selected' : ''}>${esc(f.name)}</option>`).join('')}`;
  return `<div class="bagbar"><input type="search" data-q placeholder="Search your words" value="${esc(view.q)}" aria-label="Search your words">
      <label class="sortby">Sort <select data-sort><option value="new" ${view.sort === 'new' ? 'selected' : ''}>Newest</option><option value="az" ${view.sort === 'az' ? 'selected' : ''}>A–Z</option><option value="place" ${view.sort === 'place' ? 'selected' : ''}>By place</option></select></label></div>
    ${ids.length ? `<div class="bagwords">${ids.map(id => `<article class="bw" draggable="true" data-id="${id}">
        <b>${esc(word(id))}</b><small>${esc(zoneName(W.world.words[id].zone))}${B().src[id] === 'chest' ? ' · <i data-ic="chest"></i>' : ''}</small>
        <div class="row"><button class="ib sm" data-say title="Listen"><i data-ic="speaker"></i></button><button class="ib sm" data-loc title="Locate it in the world"><i data-ic="locate"></i></button>
        <select data-move aria-label="Folder for ${esc(word(id))}">${fopts(id)}</select></div></article>`).join('')}</div>`
      : `<p class="muted empty">${wordIds().length ? 'No words here yet. Drag words onto this folder, or choose it in a word’s menu.' : 'Click anything in the world, or open a chest, and its word lands here.'}</p>`}`;
}

function notesView() {
  const notes = inFolder('notes', view.folder, B().notes).sort((a, b) => b.at - a.at);
  const cur = B().notes.find(n => n.id === view.note) || null;
  const fopts = sel => `<option value="">Not in a folder</option>${folders('notes').map(f => `<option value="${f.id}" ${sel === f.id ? 'selected' : ''}>${esc(f.name)}</option>`).join('')}`;
  return `<div class="bagbar"><button class="primary" data-newnote><i data-ic="plus"></i> New note</button>
      <button data-dlf ${notes.length ? '' : 'disabled'}><i data-ic="download"></i> Download ${view.folder === 'all' ? 'all notes' : 'this folder'}</button>
      <button data-friends title="Leave a hunt at this place for a friend, or open one"><i data-ic="chat"></i> Notes for friends</button></div>
    <div class="notesplit">
      <ul class="notelist">${notes.map(n => `<li><button class="${n.id === view.note ? 'on' : ''}" data-note="${n.id}"><b>${esc(n.title || 'Untitled')}</b><small>${new Date(n.at).toLocaleDateString()} · ${esc((n.text || '').slice(0, 60))}</small></button></li>`).join('') || '<li class="muted">No notes in this folder.</li>'}</ul>
      <form class="editor" data-editor ${cur || view.note === 'new' ? '' : 'hidden'}>
        <input name="title" placeholder="Title" maxlength="80" value="${esc(cur?.title || '')}" aria-label="Title">
        <textarea name="text" rows="10" placeholder="Write your note: words, phrases, what you saw…" aria-label="Note">${esc(cur?.text || '')}</textarea>
        <div class="row"><label>Folder <select name="folder">${fopts(cur?.folder || (view.folder !== 'all' && view.folder !== 'none' ? view.folder : ''))}</select></label>
          <button class="primary" data-savenote><i data-ic="check"></i> Save</button>
          ${cur ? `<button type="button" data-dlnote><i data-ic="download"></i> Download</button><button type="button" class="ghost" data-delnote><i data-ic="trash"></i> Delete</button>` : ''}</div>
      </form>
    </div>`;
}

function sketchesView() {
  return S.sketches.length ? `<div class="gallery">${S.sketches.map((s, i) => `<figure><img src="${s.img}" alt=""><figcaption>${esc(W.world.words[s.id] ? word(s.id, s.lang) : s.id)}
      <a class="ib sm" href="${s.img}" download="sketch-${i + 1}.jpg" title="Download"><i data-ic="download"></i></a></figcaption></figure>`).join('')}</div>`
    : '<p class="muted empty">Draw an object from its card (the pencil) and the sketch is kept here.</p>';
}

function download(name, text, type = 'text/plain') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: type + ';charset=utf-8' }));
  a.download = name.replace(/[^\p{L}\p{N} ._-]/gu, '').trim() || 'note.txt';
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}
const noteText = n => `${n.title || 'Untitled'}\n${'='.repeat(Math.max(8, (n.title || 'Untitled').length))}\n${new Date(n.at).toLocaleString()}\n\n${n.text || ''}\n`;

function wire(b, kind) {
  b.querySelector('.bagtabs').addEventListener('click', e => { const t = e.target.closest('[data-tab]'); if (t) { view.note = null; open(t.dataset.tab); } });
  b.addEventListener('click', e => {
    const t = e.target;
    const of = t.closest('[data-open-f]'); if (of) { view.folder = of.dataset.openF; view.note = null; open(); return; }
    const ren = t.closest('[data-ren]');
    if (ren) { const f = B().folders.find(x => x.id === ren.dataset.ren); const el = ren.parentNode.querySelector('.fname span');
      const inp = document.createElement('input'); inp.value = f.name; inp.maxLength = 32; inp.className = 'renf'; el.replaceWith(inp); inp.focus(); inp.select();
      const done = () => { const v = inp.value.trim(); if (v) { f.name = v; save(); } open(); };
      inp.addEventListener('keydown', ev => { if (ev.key === 'Enter') done(); if (ev.key === 'Escape') open(); ev.stopPropagation(); }); inp.addEventListener('blur', done); return; }
    const del = t.closest('[data-del]');
    if (del) {
      if (!del.dataset.armed) { del.dataset.armed = '1'; del.classList.add('armed'); del.title = 'Click again to delete the folder'; setTimeout(() => { delete del.dataset.armed; del.classList.remove('armed'); }, 3000); return; }
      const id = del.dataset.del; B().folders = B().folders.filter(f => f.id !== id);
      for (const k in B().wf) if (B().wf[k] === id) delete B().wf[k];
      B().notes.forEach(n => { if (n.folder === id) n.folder = null; });
      if (view.folder === id) view.folder = 'all'; save(); open(); return;
    }
    const card = t.closest('[data-id]'), id = card?.dataset.id;
    if (t.closest('[data-say]') && id) speak(word(id));
    if (t.closest('[data-loc]') && id) locate(id);
    if (t.closest('[data-newnote]')) { view.note = 'new'; open(); b.querySelector('[name=title]')?.focus(); }
    const nb = t.closest('[data-note]'); if (nb) { view.note = nb.dataset.note; open(); }
    if (t.closest('[data-dlnote]')) { const n = B().notes.find(x => x.id === view.note); if (n) download(`${n.title || 'note'}.txt`, noteText(n)); }
    if (t.closest('[data-dlf]')) {
      const ns = inFolder('notes', view.folder, B().notes).sort((a, c) => a.at - c.at);
      const fname = view.folder === 'all' ? 'All notes' : view.folder === 'none' ? 'Notes' : B().folders.find(f => f.id === view.folder)?.name || 'Notes';
      download(`${fname}.md`, `# ${fname}\n\n` + ns.map(n => `## ${n.title || 'Untitled'}\n_${new Date(n.at).toLocaleString()}_\n\n${n.text || ''}\n`).join('\n'), 'text/markdown');
    }
    if (t.closest('[data-delnote]')) {
      const bt = t.closest('[data-delnote]');
      if (!bt.dataset.armed) { bt.dataset.armed = '1'; bt.textContent = 'Click again to delete'; return; }
      B().notes = B().notes.filter(n => n.id !== view.note); view.note = null; save(); open();
    }
    if (t.closest('[data-friends]')) import('./challenges.js').then(CH => CH.notesPanel());
  });
  b.addEventListener('submit', e => {
    e.preventDefault();
    if (e.target.matches('[data-newf]')) {
      const v = e.target.f.value.trim(); if (!v) return;
      const f = { id: 'f' + uid(), name: v, kind }; B().folders.push(f); view.folder = f.id; save(); open(); return;
    }
    if (e.target.matches('[data-editor]')) {
      const fd = new FormData(e.target), title = fd.get('title').trim(), text = fd.get('text');
      if (!title && !text.trim()) { toast('Write something first.'); return; }
      let n = B().notes.find(x => x.id === view.note);
      if (!n) { n = { id: 'n' + uid(), lang: S.lang }; B().notes.push(n); view.note = n.id; }
      Object.assign(n, { title, text, folder: fd.get('folder') || null, at: Date.now() });
      save(); toast('Note saved.'); open();
    }
  });
  b.addEventListener('change', e => {
    if (e.target.matches('[data-move]')) { const id = e.target.closest('[data-id]').dataset.id; if (e.target.value) B().wf[id] = e.target.value; else delete B().wf[id]; save(); open(); }
    if (e.target.matches('[data-sort]')) { view.sort = e.target.value; open(); }
  });
  b.querySelector('[data-q]')?.addEventListener('input', e => {
    view.q = e.target.value;
    const pos = e.target.selectionStart; open(); const q = $('#panel [data-q]'); q.focus(); q.setSelectionRange(pos, pos);
  });
  b.addEventListener('keydown', e => e.stopPropagation());       // typing a note never walks the explorer
  // drag a word onto a folder
  b.addEventListener('dragstart', e => { const c = e.target.closest?.('[data-id]'); if (c) { e.dataTransfer.setData('text/plain', c.dataset.id); e.dataTransfer.effectAllowed = 'move'; } });
  b.querySelectorAll('[data-drop]').forEach(f => {
    f.addEventListener('dragover', e => { e.preventDefault(); f.classList.add('over'); });
    f.addEventListener('dragleave', () => f.classList.remove('over'));
    f.addEventListener('drop', e => {
      e.preventDefault(); const id = e.dataTransfer.getData('text/plain'); if (!id || !W.world.words[id]) return;
      if (f.dataset.f === 'none') delete B().wf[id]; else B().wf[id] = f.dataset.f;
      save(); toast(`${cap(word(id))} → ${f.dataset.f === 'none' ? 'no folder' : B().folders.find(x => x.id === f.dataset.f).name}`); open();
    });
  });
}

// ================================================================================== wiring
export function init(a) {
  api = a;
  document.body.insertAdjacentHTML('beforeend', `<button id="bagbtn" title="Backpack (B): your words, notes and sketches" aria-label="Backpack"><i data-ic="backpack"></i><b>0</b></button>`);
  $('#bagbtn').dataset.ibDone = '1';
  $('#bagbtn').onclick = () => ($('#panel').classList.contains('bagp') && !$('#panel').hidden ? closePanels() : open());
  addEventListener('keydown', e => {
    if (e.code !== 'KeyB' || e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('input, textarea, select, [contenteditable]')) return;
    if (document.body.classList.contains('menu-open')) return;
    $('#bagbtn').click();
  });
  placeChests();
  bump();
}

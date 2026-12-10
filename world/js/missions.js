// Workbook missions: the 18 themes x 3 tracks of "Italiano da usare" and "Le français en pratique",
// anchored to zones on the map and opened from each zone's noticeboard.
// The IT · EN · FR switch flips the open mission to the parallel page; English is the bridge view.
import { S, W, save, langMeta, langColor, speak, toast, esc, close } from './state.js';
import { sketchPad } from './activities.js';

let api, cur = null;   // { theme, track }
const $ = s => document.querySelector(s);
const TRACKS = ['primaria', 'secondaria1', 'secondaria2'];
const HEAD = {
  it: { words: 'Parole da usare', read: 'Leggi o ascolta', practice: 'Prova la lingua', task: 'Ora tocca a te', review: 'Rileggi o riascolta', culture: 'Tra lingue e culture', listen: 'Ascolta (testo coperto)', show: 'Mostra il testo', check: 'Controlla', answer: 'Soluzione', done: 'Missione completata', yours: 'La tua risposta…' },
  fr: { words: 'Mots à employer', read: 'Lis ou écoute', practice: 'Entraîne-toi', task: 'À toi de jouer', review: 'Relis ou réécoute', culture: 'Entre langues et cultures', listen: 'Écoute (texte caché)', show: 'Montrer le texte', check: 'Vérifier', answer: 'Corrigé', done: 'Mission terminée', yours: 'Ta réponse…' },
  en: { words: 'Words to use', read: 'Read or listen', practice: 'Try the language', task: 'Your turn', review: 'Read again or listen again', culture: 'Between languages and cultures', listen: 'Listen (text hidden)', show: 'Show the text', check: 'Check', answer: 'Answer key', done: 'Mission complete', yours: 'Your answer…' },
};
const GUIDE = {  // English guidance for each step, shown in the bridge view and as gloss
  words: 'Say each word aloud. Tap the pin to find it in the world.',
  read: 'Listen first with the text hidden, then read and answer the question.',
  practice: 'Choose or write the correct form.',
  task: 'Use the sentence frames. Write, record or sketch your answer.',
  review: 'Check your answer with a partner, or against the answer key.',
  culture: 'Compare with another language you know.',
};

export function init(a) { api = a; }
const book = l => W.books[l];
const lessonOf = (l, theme, track) => book(l)?.lessons.find(x => x.theme === theme && x.track === track);
const key = () => `${cur.theme}:${cur.track}`;

// nouns in the world, by language, so workbook words can point at real objects
const nounIndex = {};
function findInWorld(w, l) {
  if (!nounIndex[l]) {
    nounIndex[l] = {};
    for (const [id, n] of Object.entries(W.world.nouns)) if (n[l]) nounIndex[l][n[l].toLowerCase()] = id;
  }
  return nounIndex[l][w.toLowerCase()];
}

export function openBoard(zone) {
  const themes = W.world.missions[zone] || [];
  if (!themes.length) return;
  if (themes.length === 1) return openTheme(themes[0]);
  const p = $('#panel'); p.hidden = false; p.className = '';
  p.innerHTML = `<header><h2><i data-ic="board"></i> ${esc(W.world.zones.find(z => z.id === zone).name[S.lang])}</h2><button class="x"><i data-ic="close"></i></button></header>
    <div class="body"><div class="themes">${themes.map(n => themeButton(n)).join('')}</div></div>`;
  p.querySelector('.x').onclick = () => { p.hidden = true; };
  p.querySelector('.body').onclick = e => { const t = e.target.closest('[data-theme]'); if (t) openTheme(+t.dataset.theme); };
}
function themeButton(n) {
  const it = lessonOf('it', n, 'primaria')?.themeName, fr = lessonOf('fr', n, 'primaria')?.themeName, en = W.world.workbook.enThemes[n - 1];
  const done = TRACKS.filter(t => S.missions[`${n}:${t}`]?.done).length;
  return `<button class="theme" data-theme="${n}"><b>${String(n).padStart(2, '0')}</b><span><span class="t-it">${esc(it || '')}</span><span class="t-en">${esc(en)}</span><span class="t-fr">${esc(fr || '')}</span></span><i>${done}/3</i></button>`;
}

export function openTheme(theme, track = S.track) {
  cur = { theme, track };
  render();
}
export function onLang() { if (cur && !$('#panel').hidden && $('#panel').dataset.mission) render(); }

function render() {
  const p = $('#panel'); p.hidden = false; p.className = 'wide mission'; p.dataset.mission = '1';
  const L = S.lang;
  const bridge = !book(L);
  const editions = bridge ? ['it', 'fr'].filter(book) : [L];
  const head = HEAD[bridge ? 'en' : L] || HEAD.en;
  const ref = lessonOf(editions[0], cur.theme, cur.track);
  if (!ref) { p.innerHTML = '<div class="body">No workbook found. Run worldsmith import-pdf.</div>'; return; }
  const zone = W.world.zones.find(z => z.id === W.world.workbook.themeZones[cur.theme]);
  const st = S.missions[key()] || {};
  p.style.setProperty('--c', langColor(L));
  p.innerHTML = `<header>
      <div><small>${bridge ? 'Theme' : L === 'fr' ? 'Thème' : 'Tema'} ${String(cur.theme).padStart(2, '0')} · ${esc(zone.name[L] || zone.name.en)}</small>
      <h2>${bridge ? esc(W.world.workbook.enThemes[cur.theme - 1]) : esc(ref.title)}</h2>
      <small class="muted">${editions.map(e => esc(lessonOf(e, cur.theme, cur.track).themeName)).join(' · ')}${bridge ? '' : ' · ' + esc(W.world.workbook.enThemes[cur.theme - 1])}</small></div>
      <button class="x"><i data-ic="close"></i></button></header>
    <nav class="mtabs">
      <span class="ed">${['it', 'en', 'fr'].map(l => `<button data-ed="${l}" class="${l === L ? 'on' : ''}" style="--c:${langColor(l)}">${l.toUpperCase()}${l === 'en' ? ' bridge' : ''}</button>`).join('')}</span>
      <span class="tr">${TRACKS.map(t => `<button data-tr="${t}" class="${t === cur.track ? 'on' : ''}">${esc(W.world.workbook.tracks[t].label)}<small>${W.world.workbook.tracks[t].range}${S.missions[`${cur.theme}:${t}`]?.done ? ' <i data-ic="check"></i>' : ''}</small></button>`).join('')}</span>
    </nav>
    <div class="body">${bridge ? bridgeView(editions, head) : single(L, lessonOf(L, cur.theme, cur.track), head)}
      <div class="foot"><button class="primary" data-done>${st.done ? '<i data-ic="check"></i> ' : ''}${esc(head.done)}</button>
      <button class="ghost" data-prev>←</button><button class="ghost" data-next>→</button></div></div>`;
  wire(p);
}

const step = (n, k, head, inner, guideOn) => `<section class="step"><h3><i>${n}</i>${esc(head[k])}${guideOn ? `<small>${esc(HEAD.en[k])}: ${esc(GUIDE[k])}</small>` : ''}</h3>${inner}</section>`;

function words(les, l) {
  return `<div class="row">${(les.words || []).map(w => {
    const id = findInWorld(w, l);
    return `<span class="wchip"><button data-say="${esc(w)}" data-l="${l}"><i data-ic="speaker"></i> ${esc(w)}</button>${id ? `<button data-find="${id}" title="Find it in the world"><i data-ic="pin"></i></button>` : ''}</span>`;
  }).join('')}</div>${les.wordsHow ? `<p class="muted">${esc(les.wordsHow)}</p>` : ''}`;
}
function read(les, l, head, idx) {
  return `<div class="row"><button data-listen="${idx}" data-l="${l}"><i data-ic="play"></i> ${esc(head.listen)}</button><button data-show="${idx}">${esc(head.show)}</button></div>
    <p class="text" data-text="${idx}" hidden>${esc(les.text)}</p>
    <p class="q"><button data-say="${esc(les.question)}" data-l="${l}"><i data-ic="speaker"></i></button> <b>${esc(les.question)}</b></p>
    ${les.hint ? `<p class="muted">${esc(les.hint)}</p>` : ''}
    <div class="row"><input class="ans" data-ans="${idx}" placeholder="${esc(head.yours)}"><button data-check="${idx}">${esc(head.check)}</button></div>
    <p class="res" data-res="${idx}"></p>`;
}
function practice(les, idx) {
  const keys = (les.languageAnswer || '').split(';').map(s => s.trim());
  if (les.choices?.length) {
    let i = 0;
    const gap = () => `<span class="gap" data-gap="${idx}:${i++}">___</span>`;
    const raw = esc(les.practice);
    // "Je m'___ Ana. (appelle / appelles)": the options fill the blank; "Io (mi / ti) chiamo": they sit inline
    const sentence = raw.includes('___') ? raw.replace(/\s*\(([^()]*?\/[^()]*?)\)/g, '').replace(/___/g, gap) : raw.replace(/\(([^()]*?\/[^()]*?)\)/g, gap);
    return `<p class="pr">${sentence}</p>${les.choices.map((opts, g) => `<div class="row">${opts.map(o => `<button class="opt" data-opt="${idx}:${g}" data-v="${esc(o)}" data-ok="${norm(o) === norm(keys[g] || keys[0]) ? 1 : 0}">${esc(o)}</button>`).join('')}</div>`).join('')}`;
  }
  if (les.practice.includes('___')) {
    const n = les.practice.split('___').length - 1;
    return `<p class="pr">${esc(les.practice)}</p><div class="row">${Array.from({ length: n }, (_, g) => `<input class="ans" data-blank="${idx}:${g}" data-key="${esc(keys[g] || '')}" placeholder="${g + 1}">`).join('')}<button data-blanks="${idx}"><i data-ic="check"></i></button></div><p class="res" data-bres="${idx}"></p>`;
  }
  return `<p class="pr">${esc(les.practice)}</p><textarea data-open="${idx}" rows="2"></textarea><div class="row"><button data-model="${idx}"><i data-ic="bulb"></i></button></div><p class="res" data-mres="${idx}" data-key="${esc(les.languageAnswer || '')}"></p>`;
}
const norm = s => (s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ']/g, '').trim();
function task(les, l, idx) {
  const note = (S.notes[key()] || {})[l] || '';
  return `<p>${esc(les.task)}</p>${les.frames?.length ? `<div class="row">${les.frames.map(f => `<button class="frame" data-say="${esc(f)}" data-l="${l}"><i data-ic="chat"></i> ${esc(f)}</button>`).join('')}</div>` : ''}
    <textarea data-note="${l}" rows="3" placeholder="…">${esc(note)}</textarea>
    <div class="row"><button data-pad="${idx}"><i data-ic="pencil"></i> Sketch pad</button></div>`;
}
function single(l, les, head) {
  const guide = S.gloss === 'en' && l !== 'en';
  return step(1, 'words', head, words(les, l), guide)
    + step(2, 'read', head, read(les, l, head, 0), guide)
    + step(3, 'practice', head, practice(les, 0), guide)
    + step(4, 'task', head, task(les, l, 0), guide)
    + (les.review ? step(5, 'review', head, `<p>${esc(les.review)}</p>`, guide) : '')
    + (les.culture ? step(5, 'culture', head, `<p>${esc(les.culture)}</p>`, guide) : '');
}
/** English bridge: English step names and guidance, Italian and French pages side by side. */
function bridgeView(eds, head) {
  const L = eds.map(e => [e, lessonOf(e, cur.theme, cur.track)]);
  const col = (k, fn) => `<div class="cols">${L.map(([e, les], i) => `<div class="col" style="--c:${langColor(e)}"><span class="ed-tag">${e.toUpperCase()} · ${esc(HEAD[e][k])}</span>${fn(les, e, i)}</div>`).join('')}</div>`;
  const s = (n, k, html) => `<section class="step"><h3><i>${n}</i>${esc(head[k])}<small>${esc(GUIDE[k])}</small></h3>${html}</section>`;
  return `<p class="lead">English is the bridge: the same page in <b>Italiano da usare</b> and <b>Le français en pratique</b>. Compare how each language says it.</p>`
    + s(1, 'words', col('words', (les, e) => words(les, e)))
    + s(2, 'read', col('read', (les, e, i) => read(les, e, HEAD[e], i)))
    + s(3, 'practice', col('practice', (les, e, i) => practice(les, i)))
    + s(4, 'task', col('task', (les, e, i) => task(les, e, i)))
    + s(5, 'culture', col('review', les => `<p>${esc(les.review || les.culture || '')}</p>`));
}

function wire(p) {
  const L = S.lang, bridge = !book(L);
  const eds = bridge ? ['it', 'fr'].filter(book) : [L];
  const les = i => lessonOf(eds[i], cur.theme, cur.track);
  p.querySelector('.x').onclick = () => { p.hidden = true; delete p.dataset.mission; };
  p.onclick = e => {
    const t = e.target.closest('button, .gap'); if (!t) return;
    const d = t.dataset;
    if (d.ed) { api.setLang(d.ed); return; }
    if (d.tr) { cur.track = d.tr; S.track = d.tr; S.level = W.world.workbook.tracks[d.tr].cefr; save(); api.applyLens(); render(); return; }
    if (d.say) speak(d.say, d.l || L);
    if (d.find) { const r = api.nearest(d.find); if (r) { api.setTarget([r.o.p[0], r.o.p[2]]); toast('Follow the arrow and click it.'); } }
    if (d.listen !== undefined) speak(les(+d.listen).text, d.l);
    if (d.show !== undefined) { const el = p.querySelector(`[data-text="${d.show}"]`); el.hidden = !el.hidden; }
    if (d.check !== undefined) {
      const i = +d.check, l = les(i), v = p.querySelector(`[data-ans="${i}"]`).value;
      const ok = close(v, l.answer || '');
      const head = HEAD[eds[i]];
      p.querySelector(`[data-res="${i}"]`).innerHTML = `${v.trim() ? (ok ? '<i data-ic="checkCircle"></i> ' : '<i data-ic="help"></i> ') : ''}<b>${esc(head.answer)}:</b> ${esc(l.answer || '')}`;
      p.querySelector(`[data-text="${i}"]`).hidden = false;
      if (ok) { S.points += 5; save(); }
    }
    if (d.opt) {
      const [i, g] = d.opt.split(':');
      p.querySelectorAll(`[data-opt="${d.opt}"]`).forEach(b => b.classList.remove('good', 'bad'));
      t.classList.add(d.ok === '1' ? 'good' : 'bad');
      if (d.ok === '1') { const gap = p.querySelector(`[data-gap="${i}:${g}"]`); if (gap) gap.textContent = d.v; const pr = t.closest('.col, .step')?.querySelector('.pr'); if (pr && !pr.textContent.includes('___')) speak(pr.textContent, eds[+i]); S.points += 2; save(); }
    }
    if (d.blanks !== undefined) {
      const ins = [...p.querySelectorAll(`[data-blank^="${d.blanks}:"]`)];
      const ok = ins.every(x => norm(x.value) === norm(x.dataset.key));
      p.querySelector(`[data-bres="${d.blanks}"]`).innerHTML = `${ok ? '<i data-ic="checkCircle"></i>' : '<i data-ic="help"></i>'} <b>${esc(HEAD[eds[+d.blanks]].answer)}:</b> ${esc(ins.map(x => x.dataset.key).join(' · '))}`;
    }
    if (d.model !== undefined) { const r = p.querySelector(`[data-mres="${d.model}"]`); r.innerHTML = `<b>${esc(HEAD[eds[+d.model]].answer)}:</b> ${esc(r.dataset.key)}`; }
    if (d.pad !== undefined) { const k = key(); sketchPad(les(+d.pad).task.slice(0, 60), () => { toast('Saved to your notebook.'); openTheme(cur.theme, cur.track); }); }
    if (d.done !== undefined) {
      const k = key(); const was = S.missions[k]?.done;
      S.missions[k] = { done: !was, lang: L, at: Date.now() };
      if (!was) { S.points += 20; toast(`${HEAD[bridge ? 'en' : L].done}! +20`); speak(langMeta(L).well, L); }
      save(); render();
    }
    if (d.prev !== undefined || d.next !== undefined) { const n = ((cur.theme - 1 + (d.next !== undefined ? 1 : 17)) % 18) + 1; openTheme(n, cur.track); }
  };
  p.oninput = e => {
    const l = e.target.dataset.note; if (!l) return;
    (S.notes[key()] ||= {})[l] = e.target.value; save();
  };
}

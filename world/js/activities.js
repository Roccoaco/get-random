// Learning layer: passport (personalisation), Lens filters, riddles, listening hunt,
// recipe quests, the "Lost!" navigation challenge, sketching, notebook and curriculum map.
import { S, W, save, reset, word, noun, zoneOf, langMeta, langColor, others, TRIAD, RAIL, CEFR, inLens, levelOk, speak, toast, esc, fmt, voiceList } from './state.js';

let api;
const $ = s => document.querySelector(s);
const panel = $('#panel');
let quest = null;   // { type, id?, zone?, recipe?, got?, t0 }

import * as CH from './challenges.js';

export function init(a) {
  api = a;
  $('#tools').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    ({ lens, play: activities, book: () => api.bag(), map: curriculum, me: passport, riddle: () => riddle(false), listen: () => riddle(true) })[b.dataset.p]?.();
  });
  $('#quest').addEventListener('click', e => {
    const a = e.target.closest('button')?.dataset.q;
    if ($('#quest').dataset.chal && CH.onQuestButton(a)) return;     // a world-originated challenge is running
    if (a === 'say') sayQuest();
    if (a === 'hint') hint();
    if (a === 'skip') endQuest(false);
  });
}

export function closePanels() { panel.hidden = true; panel.innerHTML = ''; panel.className = ''; }
export const openPanel = (...a) => open(...a);
function open(title, html, wide) {
  panel.hidden = false;
  panel.className = wide ? 'wide' : '';
  panel.innerHTML = `<header><h2>${title}</h2><button class="x" aria-label="Close"><i data-ic="close"></i></button></header><div class="body">${html}</div>`;
  panel.querySelector('.x').onclick = closePanels;
  return panel.querySelector('.body');
}

// ------------------------------------------------------------------ Student Passport (onboarding + profile)
const SPOKEN = [['it', 'Italiano'], ['en', 'English'], ['fr', 'Français'], ['de', 'Deutsch'], ['es', 'Español'], ['pt', 'Português'], ['ro', 'Română'],
  ['sq', 'Shqip'], ['uk', 'Українська'], ['ar', 'العربية'], ['zh', '中文'], ['hi', 'हिन्दी'], ['bn', 'বাংলা'], ['tl', 'Tagalog']];
const AGES = [['primaria', 'Primary school', '6–10'], ['secondaria1', 'Middle school', '11–13'], ['secondaria2', 'High school', '14–18']];
const LEVELS = { A1: 'Beginner', A2: 'Elementary', B1: 'Intermediate', B2: 'Upper intermediate', C1: 'Advanced', C2: 'Proficient' };
export function passport() {
  const w = W.world;
  const stamps = w.zones.filter(z => Object.keys(S.collected[S.lang] || {}).some(id => w.words[id]?.zone === z.id) || S.bag.chests[z.id]);
  const vopts = l => {
    const vs = voiceList(l);
    return vs.length ? `<label class="vpick">${l.toUpperCase()} voice <select name="voice-${l}"><option value="">Automatic (best on this device)</option>${vs.map(v => `<option value="${esc(v.name)}" ${S.voice[l] === v.name ? 'selected' : ''}>${esc(v.name)} · ${esc(v.lang)}${v.local ? '' : ' · online'}</option>`).join('')}</select></label>`
      : `<span class="muted small">${l.toUpperCase()}: no voice installed on this device</span>`;
  };
  const b = open('<i data-ic="passport"></i> Student Passport', `
    <div class="pp">
      <header class="pphead" style="--c:${langColor(S.lang)}">
        <div class="ppid"><small>Open World · Get Random</small><input name="name" maxlength="28" placeholder="Your name (optional)" value="${esc(S.name || '')}" aria-label="Your name"></div>
        <div class="ppstamps" aria-label="Places stamped">${stamps.length ? stamps.map(z => `<span class="stamp" title="${esc(z.name[S.lang])}">${esc(z.name[S.lang].replace(/^(the|il|lo|la|le|i|gli|les|der|die|das) |^l'/i, ''))}</span>`).join('') : '<span class="muted small">Stamps appear here for every place where you find words.</span>'}</div>
      </header>
      <h3>I am learning</h3>
      <div class="big3 five">${RAIL.map(l => `<label class="pick" style="--c:${langColor(l)}"><input type="radio" name="lang" value="${l}" ${S.lang === l ? 'checked' : ''}>
        <b>${l.toUpperCase()}</b><span>${esc(langMeta(l).name)}</span><small>${W.books[l] ? 'Workbook: ' + esc(W.books[l].title) : 'Objects, places, phrases and audio'}</small></label>`).join('')}</div>
      <h3>Languages I speak <small>Tick all you know.</small></h3>
      <div class="row">${SPOKEN.map(([k, n]) => `<label class="pill"><input type="checkbox" name="spoken" value="${k}" ${S.spoken.includes(k) ? 'checked' : ''}> ${esc(n)}</label>`).join('')}
        <label class="pill">Other <input name="spokenOther" maxlength="40" value="${esc(S.spokenOther || '')}" style="width:9em" aria-label="Other languages"></label></div>
      <h3>My level in ${esc(langMeta(S.lang).name)} <small>The world's places and words are written for A1 and A2: at B1 and above you get all of them, with fewer hints.</small></h3>
      <div class="row lv">${CEFR.map(l => `<label class="pill lvl"><input type="radio" name="level" value="${l}" ${S.level === l ? 'checked' : ''}> <b>${l}</b> <small>${LEVELS[l]}</small></label>`).join('')}</div>
      <h3>My school</h3>
      <div class="row">${AGES.map(([k, n, age]) => `<label class="pill"><input type="radio" name="track" value="${k}" ${S.track === k ? 'checked' : ''}> ${n} <small>${age}</small></label>`).join('')}</div>
      <h3>Themes I like <small>None ticked means all of them. Other things turn grey in the world.</small></h3>
      <div class="row">${Object.entries(w.themes).map(([k, n]) => `<label class="pill"><input type="checkbox" name="themes" value="${k}" ${S.themes.includes(k) ? 'checked' : ''}> ${esc(n)}</label>`).join('')}</div>
      <details class="more"><summary>Voices and help</summary>
        <div class="row">${RAIL.map(vopts).join('')}</div>
        <div class="row"><label>Speed <input type="range" name="rate" min="0.6" max="1.2" step="0.05" value="${S.rate}"></label>
          <label>Help me in <select name="gloss">${w.order.map(l => `<option value="${l}" ${S.gloss === l ? 'selected' : ''}>${esc(langMeta(l).name)}</option>`).join('')}</select></label>
          <button type="button" data-test><i data-ic="speaker"></i> Test the voice</button></div>
      </details>
      <div class="foot"><button class="primary" data-go>${S.onboarded ? 'Save my passport' : 'Start exploring'}</button>
        ${S.onboarded ? '<button class="ghost" data-reset>Reset all progress</button>' : ''}</div>
    </div>`, true);
  b.addEventListener('keydown', e => e.stopPropagation());
  b.querySelector('[data-test]').onclick = () => {
    const l = b.querySelector('[name=lang]:checked').value, v = b.querySelector(`[name=voice-${l}]`)?.value;
    const keep = S.voice[l]; S.voice[l] = v || undefined; S.rate = +b.querySelector('[name=rate]').value;
    speak(W.world.zones[0].phrase[l], l); S.voice[l] = keep;
  };
  b.querySelector('[data-reset]')?.addEventListener('click', e => {   // two-step confirm (dialogs are blocked in embedded viewers)
    const btn = e.currentTarget;
    if (btn.dataset.armed) return reset();
    btn.dataset.armed = '1'; btn.textContent = 'Click again to delete all words, notes, missions and sketches';
    setTimeout(() => { delete btn.dataset.armed; btn.textContent = 'Reset all progress'; }, 4000);
  });
  b.querySelector('[data-go]').onclick = () => {
    const v = n => b.querySelector(`[name=${n}]:checked`)?.value, all = n => [...b.querySelectorAll(`[name=${n}]:checked`)].map(i => i.value);
    S.name = b.querySelector('[name=name]').value.trim(); if (S.name) S.noteBy ||= S.name;
    S.spoken = all('spoken'); S.spokenOther = b.querySelector('[name=spokenOther]').value.trim();
    S.level = v('level') || S.level; S.track = v('track') || S.track; S.themes = all('themes');
    S.gloss = b.querySelector('[name=gloss]').value; S.rate = +b.querySelector('[name=rate]').value;
    for (const l of RAIL) { const s = b.querySelector(`[name=voice-${l}]`); if (s) S.voice[l] = s.value || undefined; }
    const first = !S.onboarded;
    S.onboarded = true; save();
    const l = v('lang'); if (l !== S.lang) api.setLang(l);
    api.applyLens(); closePanels(); api.refresh?.();
    toast(first ? 'Walk with WASD or the arrow keys, drag to look, and click anything to hear its name.' : 'Passport saved.', first ? 4200 : 2000);
  };
}

// ------------------------------------------------------------------ Lens (personalised filters)
function lens() {
  const w = W.world;
  const chk = (name, val, on, label) => `<label class="pill"><input type="checkbox" name="${name}" value="${val}" ${on ? 'checked' : ''}> ${esc(label)}</label>`;
  const b = open('Lens: what the world teaches you', `
    <p class="lead">Objects outside your lens turn grey and are left out of riddles and challenges.</p>
    <h3>Level <small>Set in your Student Passport: ${S.level}</small></h3>
    <h3>Areas</h3><div class="row">${[['nature', 'Natural landscapes'], ['urban', 'Urban: hill, river, city, transport'], ['culture', 'Culture & food']].map(([k, l]) => chk('groups', k, S.groups.includes(k), l)).join('')}</div>
    <h3>Themes <small>(none ticked = all)</small></h3><div class="row">${Object.entries(w.themes).map(([k, l]) => chk('themes', k, S.themes.includes(k), l)).join('')}</div>
    <h3>Grammar focus <small>(zones that practise it)</small></h3><div class="row">${Object.entries(w.grammar).map(([k, g]) => chk('grammar', k, S.grammar.includes(k), `${g.label} · ${g.cefr}`)).join('')}</div>
    <h3>Culture</h3>${chk('culture', '1', S.culture, 'Show culture notes when I enter a place')}
    <div class="foot"><button class="primary" data-go>Apply</button><button class="ghost" data-clear>Clear filters</button></div>`);
  const all = n => [...b.querySelectorAll(`[name=${n}]:checked`)].map(i => i.value);
  b.querySelector('[data-go]').onclick = () => {
    S.groups = all('groups'); S.themes = all('themes');
    S.grammar = all('grammar'); S.culture = !!all('culture').length; save(); api.applyLens(); closePanels();
    const n = api.objects.filter(r => inLens(r.id)).length;
    toast(`${n} of ${api.objects.length} objects are in your lens.`);
  };
  b.querySelector('[data-clear]').onclick = () => { S.themes = []; S.grammar = []; S.groups = ['nature', 'urban', 'culture']; save(); api.applyLens(); lens(); };
}

// ------------------------------------------------------------------ activities
function activities(only) {
  const w = W.world;
  const recipes = w.recipes.filter(r => levelOk(r.cefr) || true);
  const b = open(only === 'recipes' ? '<i data-ic="pot"></i> Recipe book' : 'Activities', only === 'recipes'
    ? `<p class="lead">Pick a recipe: collect its ingredients at the market and the supermarket, then cook.</p><div class="cards">${recipes.map(r => `<button class="card" data-a="recipe" data-r="${r.id}"><b><i data-ic="pot"></i> ${esc(r.title[S.lang])}</b><span>${r.ingredients.length} ingredients to find.</span></button>`).join('')}</div>`
    : `
    <div class="cards">
      <button class="card" data-a="riddle"><b><i data-ic="puzzle"></i> Riddle</b><span>Read a clue in ${esc(langMeta(S.lang).name)} and find the object.</span></button>
      <button class="card" data-a="listen"><b><i data-ic="headphones"></i> Listening hunt</b><span>Only sound: hear a word, then find it.</span></button>
      <button class="card" data-a="lost"><b><i data-ic="cloud"></i> Lost!</b><span>Fog, no map. Find a place named in ${esc(langMeta(S.lang).name)} against the clock.</span></button>
      ${recipes.map(r => `<button class="card" data-a="recipe" data-r="${r.id}"><b><i data-ic="pot"></i> ${esc(r.title[S.lang])}</b><span>Collect ${r.ingredients.length} ingredients at the market and supermarket, then cook with the imperative.</span></button>`).join('')}
      <button class="card" data-a="sketchmap"><b><i data-ic="pencil"></i> Sketch a model</b><span>Draw an object from its name only, then compare with the real thing.</span></button>
    </div>`);
  b.addEventListener('click', e => {
    const c = e.target.closest('.card'); if (!c) return;
    closePanels();
    const a = c.dataset.a;
    if (a === 'riddle') riddle(false);
    if (a === 'listen') riddle(true);
    if (a === 'lost') lost();
    if (a === 'recipe') recipe(c.dataset.r);
    if (a === 'sketchmap') { const pool = candidates(); const id = pool[Math.floor(Math.random() * pool.length)]; sketch(id, null); }
  });
}

function candidates() {
  const seen = new Set();
  for (const r of api.objects) if (r.zone && inLens(r.id) && !r.id.startsWith('zone:') && r.id !== 'noticeboard') seen.add(r.id);
  return [...seen];
}

function showQuest(html) { const q = $('#quest'); q.hidden = false; q.style.setProperty('--c', langColor(S.lang)); q.querySelector('.q').innerHTML = html; }
function sayQuest() {
  if (!quest) return;
  if (quest.type === 'riddle') speak(quest.text);
  if (quest.type === 'listen') speak(word(quest.id));
  if (quest.type === 'lost') speak(quest.text);
  if (quest.type === 'recipe') speak(quest.recipe.title[S.lang]);
}
function riddle(listen) {
  const pool = candidates().filter(id => !(S.collected[S.lang] || {})[id]);
  const list = pool.length ? pool : candidates();
  if (!list.length) return toast('Nothing in your lens yet. Widen the Lens filters.');
  const id = list[Math.floor(Math.random() * list.length)];
  const z = zoneOf(W.world.words[id].zone);
  const n = noun(id);
  const text = fmt(langMeta(S.lang).riddle, { at: z.at[S.lang], L: n[0].toUpperCase(), n: n.replace(/[^\p{L}]/gu, '').length });
  quest = { type: listen ? 'listen' : 'riddle', id, text, t0: performance.now(), hints: 0 };
  showQuest(listen ? `<i data-ic="headphones"></i> <b>${esc(langMeta(S.lang).listen)}</b>` : `<i data-ic="puzzle"></i> ${esc(text)}`);
  sayQuest();
}
function lost() {
  const zones = W.world.zones.filter(z => S.groups.includes(z.group));
  const z = zones[Math.floor(Math.random() * zones.length)];
  // drop the learner far from the goal
  const far = W.world.zones.filter(o => Math.hypot(o.center[0] - z.center[0], o.center[1] - z.center[1]) > 120);
  const from = far[Math.floor(Math.random() * far.length)] || W.world.zones[0];
  api.teleport(from.center[0] + 6, from.center[1] + 6);
  const name = S.lang === 'de' ? z.name.de.replace(/^der /, 'den ') : z.name[S.lang];
  const text = fmt(langMeta(S.lang).find, { name });
  quest = { type: 'lost', zone: z, text, t0: performance.now(), hints: 0 };
  api.fog(8, 55); document.body.classList.add('lost');
  showQuest(`<i data-ic="cloud"></i> ${esc(text)} <span class="timer"></span>`);
  sayQuest();
}
function recipe(rid) {
  const r = W.world.recipes.find(x => x.id === rid);
  quest = { type: 'recipe', recipe: r, got: new Set(), t0: performance.now(), hints: 0 };
  renderRecipe();
  speak(r.title[S.lang]);
}
function renderRecipe() {
  const r = quest.recipe;
  showQuest(`<i data-ic="pot"></i> <b>${esc(r.title[S.lang])}</b> ${r.ingredients.map(i => `<span class="ing ${quest.got.has(i) ? 'ok' : ''}">${quest.got.has(i) ? '<i data-ic="check"></i> ' : ''}${esc(word(i))}</span>`).join(' ')}`);
}
export function noHints() { return quest?.type === 'lost' && !quest.hinting; }
function hint() {
  if (!quest) return;
  quest.hints++; S.points = Math.max(0, S.points - 2); save();
  let p = null;
  if (quest.type === 'riddle' || quest.type === 'listen') { const r = api.nearest(quest.id); p = r && [r.o.p[0], r.o.p[2]]; if (quest.type === 'listen') showQuest(`<i data-ic="headphones"></i> ${esc(word(quest.id))} <small>(${esc(word(quest.id, S.gloss))})</small>`); }
  if (quest.type === 'lost') { p = quest.zone.center; quest.hinting = true; setTimeout(() => { if (quest) quest.hinting = false; }, 5000); }
  if (quest.type === 'recipe') { const need = quest.recipe.ingredients.find(i => !quest.got.has(i)); const r = need && api.nearest(need); p = r && [r.o.p[0], r.o.p[2]]; }
  api.setTarget(p);
}
function endQuest(win) {
  document.body.classList.remove('lost'); api.fog(70, 330); api.setTarget(null);
  if (win) {
    const secs = Math.round((performance.now() - quest.t0) / 1000);
    const pts = Math.max(5, 25 - quest.hints * 5);
    S.points += pts; save();
    showQuest(`<i data-ic="sparkle"></i> <b>${esc(langMeta(S.lang).well)}</b> +${pts} · ${secs}s`);
    speak(langMeta(S.lang).well);
    setTimeout(() => { if (!quest) $('#quest').hidden = true; }, 3500);
  } else $('#quest').hidden = true;
  quest = null;
}

export function onLearn(id) {
  if (!quest) return;
  if ((quest.type === 'riddle' || quest.type === 'listen') && id === quest.id) endQuest(true);
  if (quest.type === 'recipe' && quest.recipe.ingredients.includes(id) && !quest.got.has(id)) {
    quest.got.add(id); renderRecipe();
    if (quest.got.size === quest.recipe.ingredients.length) cook(quest.recipe);
  }
}
function cook(r) {
  const steps = r.steps;
  const b = open(`<i data-ic="pot"></i> ${esc(r.title[S.lang])}`, `<p class="lead">You have everything. Read and listen to the steps: they use the <b>imperative</b>.</p>
    <ol class="steps">${steps.map((s, i) => `<li><button data-s="${i}"><i data-ic="speaker"></i></button> <b>${esc(s[S.lang])}</b>${others().map(l => `<small><i>${l.toUpperCase()}</i> ${esc(s[l])}</small>`).join('')}</li>`).join('')}</ol>
    <div class="foot"><button class="primary" data-done>Bon appétit!</button></div>`);
  b.addEventListener('click', e => { const s = e.target.dataset.s; if (s !== undefined) speak(steps[+s][S.lang]); if (e.target.dataset.done !== undefined) { closePanels(); endQuest(true); } });
}

export function tick(P) {
  if (!quest) return;
  if (quest.type === 'lost') {
    const d = Math.hypot(P.x - quest.zone.center[0], P.z - quest.zone.center[1]);
    const el = $('#quest .timer'); if (el) el.textContent = Math.round((performance.now() - quest.t0) / 1000) + 's';
    if (d < quest.zone.radius * 0.6) endQuest(true);
  }
}
export function onLang() {
  if (quest?.type === 'recipe') renderRecipe();
  else if (quest?.type === 'riddle') { const id = quest.id; const z = zoneOf(W.world.words[id].zone); const n = noun(id); quest.text = fmt(langMeta(S.lang).riddle, { at: z.at[S.lang], L: n[0].toUpperCase(), n: n.replace(/[^\p{L}]/gu, '').length }); showQuest(`<i data-ic="puzzle"></i> ${esc(quest.text)}`); }
  else if (quest?.type === 'lost') { quest.text = fmt(langMeta(S.lang).find, { name: quest.zone.name[S.lang] }); showQuest(`<i data-ic="cloud"></i> ${esc(quest.text)} <span class="timer"></span>`); }
}

// ------------------------------------------------------------------ sketching
export function sketch(id, snap, after) {
  const b = open(`<i data-ic="pencil"></i> Sketch: ${esc(word(id))}`, `
    <p class="lead">Draw <b>${esc(word(id))}</b> from memory${snap ? '' : ' (you have only its name)'}. Then compare.</p>
    <div class="sk"><canvas width="520" height="360"></canvas><div class="ref" hidden></div></div>
    <div class="row"><input type="color" value="#1d1b19" aria-label="Pen colour"><button data-c>Clear</button><button data-cmp>Compare</button><button class="primary" data-save>Save to notebook</button></div>`, true);
  const cv = b.querySelector('canvas'), ctx = cv.getContext('2d');
  ctx.fillStyle = '#fffdf7'; ctx.fillRect(0, 0, cv.width, cv.height); ctx.lineCap = 'round'; ctx.lineWidth = 4;
  let down = false;
  const xy = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * cv.width / r.width, (e.clientY - r.top) * cv.height / r.height]; };
  cv.onpointerdown = e => { down = true; cv.setPointerCapture(e.pointerId); ctx.beginPath(); ctx.moveTo(...xy(e)); };
  cv.onpointermove = e => { if (!down) return; ctx.strokeStyle = b.querySelector('input[type=color]').value; ctx.lineTo(...xy(e)); ctx.stroke(); };
  cv.onpointerup = () => { down = false; };
  b.querySelector('[data-c]').onclick = () => { ctx.fillStyle = '#fffdf7'; ctx.fillRect(0, 0, cv.width, cv.height); };
  b.querySelector('[data-cmp]').onclick = () => {
    const ref = b.querySelector('.ref'); ref.hidden = false;
    const r = api.nearest(id);
    ref.innerHTML = snap ? `<img src="${snap}" alt="">` : `<p>Find it in the world: ${esc(word(id))}. It is ${esc(zoneOf(r?.zone)?.at[S.lang] || '')}.</p>`;
    if (!snap && r) api.setTarget([r.o.p[0], r.o.p[2]]);
    speak(word(id));
  };
  b.querySelector('[data-save]').onclick = () => {
    S.sketches.unshift({ id, lang: S.lang, img: cv.toDataURL('image/jpeg', 0.6), at: Date.now() });
    S.sketches = S.sketches.slice(0, 24); S.points += 3; save();
    toast('Sketch saved to your notebook.'); closePanels(); after?.();
  };
}
/** A free sketch pad used by workbook tasks ("Disegna…", "Dessine…"). */
export function sketchPad(title, onSave) {
  const b = open(`<i data-ic="pencil"></i> ${esc(title)}`, `<div class="sk"><canvas width="520" height="360"></canvas></div><div class="row"><input type="color" value="#1d1b19"><button data-c>Clear</button><button class="primary" data-save>Save</button></div>`, true);
  const cv = b.querySelector('canvas'), ctx = cv.getContext('2d');
  ctx.fillStyle = '#fffdf7'; ctx.fillRect(0, 0, cv.width, cv.height); ctx.lineCap = 'round'; ctx.lineWidth = 4;
  let down = false;
  const xy = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * cv.width / r.width, (e.clientY - r.top) * cv.height / r.height]; };
  cv.onpointerdown = e => { down = true; cv.setPointerCapture(e.pointerId); ctx.beginPath(); ctx.moveTo(...xy(e)); };
  cv.onpointermove = e => { if (!down) return; ctx.strokeStyle = b.querySelector('input[type=color]').value; ctx.lineTo(...xy(e)); ctx.stroke(); };
  cv.onpointerup = () => { down = false; };
  b.querySelector('[data-c]').onclick = () => { ctx.fillStyle = '#fffdf7'; ctx.fillRect(0, 0, cv.width, cv.height); };
  b.querySelector('[data-save]').onclick = () => { const img = cv.toDataURL('image/jpeg', 0.6); S.sketches.unshift({ id: title, lang: S.lang, img, at: Date.now() }); S.sketches = S.sketches.slice(0, 24); save(); onSave?.(img); };
}

// ------------------------------------------------------------------ notebook + curriculum
function notebook() {
  const w = W.world, got = S.collected[S.lang] || {};
  const byZone = w.zones.map(z => {
    const ids = Object.keys(w.words).filter(id => w.words[id].zone === z.id && !id.startsWith('zone:'));
    return { z, ids, have: ids.filter(i => got[i]).length };
  });
  const done = Object.entries(S.missions).filter(([, m]) => m.done).length;
  const b = open(`<i data-ic="notebook"></i> Notebook · ${esc(langMeta(S.lang).name)}`, `
    <div class="stats"><div><b>${Object.keys(got).length}</b><span>words found</span></div><div><b>${done}</b><span>workbook missions</span></div><div><b>${S.sketches.length}</b><span>sketches</span></div><div><b>${S.points}</b><span>points</span></div></div>
    ${byZone.map(({ z, ids, have }) => `<details><summary><b>${esc(z.name[S.lang])}</b> <span class="bar"><i style="width:${ids.length ? (100 * have / ids.length) : 0}%"></i></span> ${have}/${ids.length}</summary>
      <div class="words">${ids.map(i => `<button class="wd ${got[i] ? 'ok' : ''}" data-w="${i}">${got[i] ? esc(word(i)) : '？'}<small>${got[i] ? esc(word(i, S.gloss)) : esc(w.themes[w.words[i].theme] || '')}</small></button>`).join('')}</div></details>`).join('')}
    <h3>Sketches</h3><div class="gallery">${S.sketches.map(s => `<figure><img src="${s.img}" alt=""><figcaption>${esc(W.world.words[s.id] ? word(s.id, s.lang) : s.id)}</figcaption></figure>`).join('') || '<p class="muted">Use <i data-ic="pencil"></i> on any label to sketch from memory.</p>'}</div>`, true);
  b.addEventListener('click', e => { const id = e.target.closest('[data-w]')?.dataset.w; if (id && got[id]) speak(word(id)); });
}

function curriculum() {
  const w = W.world, got = S.collected[S.lang] || {};
  const book = W.books[S.lang] || W.books.it;
  const b = open('<i data-ic="map"></i> Curriculum map', `
    <p class="lead">Units follow the CEFR levels. Each zone practises one grammar point; the noticeboards hold the workbook missions for <b>${esc(w.workbook.tracks[S.track].label)}</b>.</p>
    ${w.units.map(u => {
      const ids = Object.keys(w.words).filter(id => u.zones.includes(w.words[id].zone));
      const pct = ids.length ? Math.round(100 * ids.filter(i => got[i]).length / ids.length) : 0;
      return `<section class="unit ${levelOk(u.cefr) ? '' : 'locked'}"><h3>${u.cefr} · ${esc(u.title)} <span class="bar"><i style="width:${pct}%"></i></span> ${pct}%</h3>
        <div class="row">${u.zones.map(z => `<button class="chip" data-go="${z}"><i data-ic="pin"></i> ${esc(zoneOf(z).name[S.lang])}</button>`).join('')}</div>
        <div class="row">${u.grammar.map(g => `<span class="chip">${esc(w.grammar[g].label)}</span>`).join('')}</div></section>`;
    }).join('')}
    <h3>Workbook themes (${esc(book.title)}${W.books.it && W.books.fr ? ' · Le français en pratique' : ''})</h3>
    <div class="themes">${w.workbook.enThemes.map((en, i) => {
      const n = i + 1, z = w.workbook.themeZones[n];
      const itn = W.books.it?.lessons.find(l => l.theme === n)?.themeName, frn = W.books.fr?.lessons.find(l => l.theme === n)?.themeName;
      const doneT = ['primaria', 'secondaria1', 'secondaria2'].filter(t => S.missions[`${n}:${t}`]?.done).length;
      return `<button class="theme" data-theme="${n}"><b>${String(n).padStart(2, '0')}</b><span><span class="t-it">${esc(itn || '')}</span><span class="t-en">${esc(en)}</span><span class="t-fr">${esc(frn || '')}</span></span><i><i data-ic="pin"></i> ${esc(zoneOf(z).name[S.lang])} · ${doneT}/3</i></button>`;
    }).join('')}</div>`, true);
  b.addEventListener('click', e => {
    const z = e.target.closest('[data-go]')?.dataset.go;
    if (z) { const zz = zoneOf(z); api.setTarget(zz.center); closePanels(); toast(`Follow the arrow to ${zz.name[S.lang]}.`); }
    const t = e.target.closest('[data-theme]')?.dataset.theme;
    if (t) import('./missions.js').then(M => M.openTheme(+t));
  });
}

export const startRiddle = listen => riddle(listen);
export const startLost = () => lost();
export const startRecipe = id => recipe(id);
export const recipesPanel = () => activities('recipes');
export const sketchModel = () => { const pool = candidates(); sketch(pool[Math.floor(Math.random() * pool.length)], null); };

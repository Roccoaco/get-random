// Cultural activities, played from the open world: cultural gaps (Italian regions), word-bank
// storytelling, debate, cultural bingo, memory flashcards (3 modes) and audio comprehension.
// 60 versions of each per language (A1 1-20, A2 21-40, B1 41-60), built by tools/culture.py
// from the game's own words, zone phrases and the workbooks.
import { S, W, save, langMeta, langColor, speak, speakSeq, stopSpeech, toast, esc, announce } from './state.js';
import { kitImage, drawKit } from './thumbs.js';
import { ico as icon } from './ui.js';
import * as AT from './atlas.js';

let api;
const $ = s => document.querySelector(s);
const panel = () => $('#panel');
const cache = {};
let view = null;     // { act, v, lang, zone }
let raf = 0;

export const ACTS = {
  gaps: { icon: 'culture', title: 'Cultural gaps', blurb: 'Italian regions: what each element says about the culture, and how far it is from yours.' },
  story: { icon: 'book', title: 'Word-bank story', blurb: 'Fill the story from the word bank; every sentence carries a cultural aspect.' },
  debate: { icon: 'chat', title: 'Debate', blurb: 'Hear each participant’s perspective, then give yours with evidence from the world.' },
  bingo: { icon: 'bingo', title: 'Cultural bingo', blurb: 'Listen to the call and mark the cultural element from that country.' },
  memory: { icon: 'cards', title: 'Memory', blurb: 'Pairs in three modes: picture ↔ picture, picture ↔ 3D model, 3D model ↔ word.' },
  audio: { icon: 'headphones', title: 'Audio comprehension', blurb: 'Listen, then answer multiple-choice questions from the source material.' },
};
const ABBR = { valledaosta: 'VdA', piemonte: 'PIE', lombardia: 'LOM', trentino: 'TAA', veneto: 'VEN', friuli: 'FVG', liguria: 'LIG', emilia: 'EMR', toscana: 'TOS',
  umbria: 'UMB', marche: 'MAR', lazio: 'LAZ', abruzzo: 'ABR', molise: 'MOL', campania: 'CAM', puglia: 'PUG', basilicata: 'BAS', calabria: 'CAL', sicilia: 'SIC', sardegna: 'SAR' };
const MARK = { same: { c: '#8fd19e', s: '=' }, different: { c: '#f6c26b', s: '≠' }, new: { c: '#c4a7ec', s: '+' } };

const st = () => (S.cult ||= { done: {}, gaps: {}, stories: [], debates: [] });
const actLang = () => (W.world.activities?.includes(S.lang) ? S.lang : 'en');
async function data(lang = actLang()) {
  if (!cache[lang]) {
    const r = await fetch(`${W.base}data/activities_${lang}.json`);
    if (!r.ok) throw new Error(`activities_${lang}.json is missing: run python3 world/tools/worldsmith.py build`);
    const d = await r.json();
    // workbook passages (Audio comprehension) come from a private overlay built next to the workbook
    if (W.world.activitiesWorkbook?.includes(lang)) try { const w = await fetch(`${W.base}data/activities_${lang}.workbook.json`); if (w.ok) d.audio = (await w.json()).audio; } catch { /* not there: world audio */ }
    cache[lang] = d;
  }
  return cache[lang];
}
const doneMap = (act, lang) => ((st().done[act] ||= {})[lang] ||= {});
function finish(act, v, score, max) {
  const d = doneMap(act, view.lang);
  const first = d[v] === undefined;
  d[v] = Math.max(d[v] ?? 0, Math.round(100 * score / Math.max(1, max)));
  const pts = first ? 10 + Math.round(10 * score / Math.max(1, max)) : 2;
  S.points += pts; save();
  toast(`${ACTS[act].title} ${v}: ${score}/${max} · +${pts} points`);
  announce(`${score} / ${max}`);
}

export function init(a) {
  api = a;
  const tools = $('#tools');
  tools.insertAdjacentHTML('afterbegin', '<button data-p="culture" title="Cultural challenges: 6 activities, 60 versions each"><i data-ic="culture"></i><span>Culture</span></button>');
  tools.addEventListener('click', e => { if (e.target.closest('[data-p=culture]')) open(); });
  document.body.insertAdjacentHTML('beforeend', '<button id="challenge" title="Play a cultural challenge here"><i data-ic="culture"></i> <span>Challenges</span></button>');
  $('#challenge').onclick = () => open(null, api.currentZone()?.id);
}

export function onLang() { if (view && !panel().hidden && panel().dataset.culture) (view.act ? play(view.act, view.v) : open(null, view.zone)); }

function shell(title, html, cls = '') {
  cancelAnimationFrame(raf); stopSpeech();
  const p = panel();
  p.hidden = false; p.className = 'wide culture ' + cls; p.dataset.culture = '1';
  p.innerHTML = `<header><h2>${title}</h2><button class="x" aria-label="Close"><i data-ic="close"></i></button></header><div class="body">${html}</div>`;
  p.querySelector('.x').onclick = close;
  return p.querySelector('.body');
}
function close() { cancelAnimationFrame(raf); stopSpeech(); const p = panel(); p.hidden = true; p.innerHTML = ''; delete p.dataset.culture; view = null; }
const lvlOf = v => (v <= 20 ? 'A1' : v <= 40 ? 'A2' : 'B1');
const sayBtn = (text, lang, label = 'Listen') => `<button class="say" data-say="${esc(text)}" data-l="${lang}" aria-label="${esc(label)}: ${esc(text)}, ${esc(langMeta(lang).name)}" title="Listen"><i data-ic="speaker"></i></button>`;
function bindSay(b) {
  b.addEventListener('click', e => { const s = e.target.closest('[data-say]'); if (s) speak(s.dataset.say, s.dataset.l); });
}

// ------------------------------------------------------------------------------------------- hub
export async function open(act = null, zone = null) {
  const lang = actLang();
  view = { act: null, lang, zone, tab: act || view?.tab || 'gaps', level: view?.level || S.level };
  let d;
  try { d = await data(lang); } catch (e) { shell('Cultural challenges', `<p class="lead">${esc(e.message)}</p>`); return; }
  const note = lang !== S.lang ? `<p class="note">Cultural activities come in Italian, English, French, Spanish and German; showing English for ${esc(langMeta(S.lang).name)}.</p>` : '';
  const here = zone ? recommend(d, zone, view.level) : [];
  const b = shell(`Cultural challenges <small>${lang.toUpperCase()} · ${esc(langMeta(lang).name)}</small>`, `${note}
    ${here.length ? `<h3>Here: ${esc(api.world.zones.find(z => z.id === zone)?.name[lang] || zone)}</h3><div class="here">${here.map(([a, x]) =>
      `<button class="pick" data-go="${a}:${x.v}">${icon(ACTS[a].icon)}<b>${esc(ACTS[a].title)} ${x.v}</b><span>${esc(x.title || x.motion || '')}</span></button>`).join('')}</div>` : ''}
    <div class="tabs" role="tablist">${Object.entries(ACTS).map(([k, a]) => `<button role="tab" aria-selected="${view.tab === k}" data-tab="${k}">${icon(a.icon)}<span>${a.title}</span></button>`).join('')}</div>
    <div class="tabbody"></div>`);
  b.addEventListener('click', e => {
    const t = e.target.closest('[data-tab]'); if (t) { view.tab = t.dataset.tab; drawTab(b, d); }
    const g = e.target.closest('[data-go]'); if (g) { const [a, v] = g.dataset.go.split(':'); play(a, +v); }
    const l = e.target.closest('[data-level]'); if (l) { view.level = l.dataset.level; drawTab(b, d); }
    if (e.target.closest('[data-random]')) {
      const done = doneMap(view.tab, lang);
      const pool = d[view.tab].filter(x => x.level === view.level);
      const fresh = pool.filter(x => done[x.v] === undefined);
      const x = (fresh.length ? fresh : pool)[Math.floor(Math.random() * (fresh.length || pool.length))];
      play(view.tab, x.v);
    }
  });
  drawTab(b, d);
}
function recommend(d, zone, level) {
  const out = [];
  for (const x of d.story) if (x.level === level && x.zones.includes(zone)) { out.push(['story', x]); break; }
  for (const x of d.audio) if (x.level === level && x.zones?.includes(zone)) { out.push(['audio', x]); break; }
  for (const x of d.debate) if (x.level === level && x.evidence.some(e => e.zone === zone)) { out.push(['debate', x]); break; }
  const mem = { market: 'food', supermarket: 'food', restaurant: 'food', station: 'transport', city: 'transport', forest: 'nature', beach: 'nature', hill: 'nature', river: 'nature', park: 'nature', school: 'objects', museum: 'traditions', science: 'objects' }[zone];
  for (const x of d.memory) if (x.level === level && x.sets.includes(mem)) { out.push(['memory', x]); break; }
  return out;
}
function drawTab(b, d) {
  b.querySelectorAll('[data-tab]').forEach(t => t.setAttribute('aria-selected', t.dataset.tab === view.tab));
  const act = view.tab, done = doneMap(act, view.lang);
  const list = d[act];
  const n = Object.keys(done).length;
  b.querySelector('.tabbody').innerHTML = `
    <p class="lead">${icon(ACTS[act].icon, 'big')} ${esc(ACTS[act].blurb)}</p>
    <div class="row">${['A1', 'A2', 'B1'].map(l => `<button class="pill ${view.level === l ? 'on' : ''}" data-level="${l}" aria-pressed="${view.level === l}">${l}</button>`).join('')}
      <button class="primary" data-random><i data-ic="dice"></i> Play a new one</button><span class="muted">${n} of ${list.length} done in ${view.lang.toUpperCase()}</span></div>
    <div class="versions">${list.filter(x => x.level === view.level).map(x => `<button class="ver ${done[x.v] !== undefined ? 'done' : ''}" data-go="${act}:${x.v}"
      aria-label="${esc(ACTS[act].title)} ${x.v}${done[x.v] !== undefined ? ', done, ' + done[x.v] + '%' : ''}"><b>${x.v}</b><span>${esc(x.title || x.motion || '')}</span>${done[x.v] !== undefined ? `<i>${done[x.v]}%</i>` : ''}</button>`).join('')}</div>`;
}

// ------------------------------------------------------------------------------------------ play
export async function play(act, v) {
  const lang = actLang();
  const d = await data(lang);
  const x = d[act].find(y => y.v === v);
  view = { act, v, lang, zone: view?.zone, tab: act, level: x.level };
  const head = `<div class="vhead"><button class="ghost" data-hub>← All challenges</button><span class="chip">${x.level}</span><span class="chip">${esc(ACTS[act].title)} ${v} / 60</span>
    <button class="ghost" data-prev ${v === 1 ? 'disabled' : ''} aria-label="Previous version">‹</button><button class="ghost" data-next ${v === 60 ? 'disabled' : ''} aria-label="Next version">›</button></div>`;
  const b = shell(`${icon(ACTS[act].icon)} ${esc(ACTS[act].title)}`, head + '<div class="act"></div>', act);
  b.querySelector('.vhead').addEventListener('click', e => {
    if (e.target.closest('[data-hub]')) open(act, view.zone);
    if (e.target.closest('[data-prev]')) play(act, v - 1);
    if (e.target.closest('[data-next]')) play(act, v + 1);
  });
  const el = b.querySelector('.act');
  bindSay(el);
  ({ gaps, story, debate, bingo, memory, audio })[act](el, x, d, lang);
}

function findInWorld(id) {
  const r = api.nearest(id);
  if (!r) { toast('Not in the world right now.'); return; }
  api.setTarget([r.o.p[0], r.o.p[2]]);
  close();
  toast(`Follow the arrow to ${r.id === id ? 'find it' : 'the place'} (${Math.round(Math.hypot(r.o.p[0] - api.P.x, r.o.p[2] - api.P.z))} m).`, 3500);
}

// ---------------------------------------------------------------------------------- 1 cultural gaps
function gaps(el, x, d, lang) {
  const marks = st().gaps;
  const key = it => it.rid + ':' + it.name;
  const state = x.items.map(() => ({ aspect: x.mode === 'mark', mark: null, text: '' }));
  const card = (it, i) => {
    const s = state[i];
    return `<article class="gapcard" data-i="${i}">
      <header><b>${esc(it.name)}</b> ${sayBtn(it.say, lang)} <span class="muted">${esc(it.region)}</span></header>
      ${x.mode === 'mark' || s.aspect ? `<p>${esc(it.gloss)}</p><span class="chip asp">${esc(it.label)}</span>` : `<p class="q">${esc(it.gloss)}</p>
        <div class="row" role="group" aria-label="Which aspect?">${it.options.map(o => `<button class="pill" data-asp="${o.k}">${esc(o.label)}</button>`).join('')}</div>`}
      ${s.aspect ? `<div class="row" role="group" aria-label="${esc(x.ask)}">${Object.entries(x.marks).map(([k, l]) => `<button class="pill mk ${s.mark === k ? 'on' : ''}" data-mark="${k}" aria-pressed="${s.mark === k}" style="--m:${MARK[k].c}"><i aria-hidden="true">${MARK[k].s}</i> ${esc(l)}</button>`).join('')}</div>` : ''}
      ${x.mode === 'compare' && s.mark ? `<textarea data-cmp rows="2" placeholder="${esc(x.compare)}" aria-label="${esc(x.compare)}">${esc(s.text)}</textarea>` : ''}
      ${it.word ? `<button class="ghost small" data-find="${it.word}"><i data-ic="pin"></i> Find it in the world</button>` : ''}
    </article>`;
  };
  const draw = () => {
    el.innerHTML = `<p class="lead">${esc(x.title)} · ${esc(x.ask)}</p>
      <div class="gapgrid"><div class="cards2">${x.items.map(card).join('')}</div>
      <aside class="gapviz"><h3>Your gap map</h3>${italySVG(d.regions, x, marks)}${aspectBars(d, marks)}
      <p class="muted small">Colour and symbol: <span style="color:#2e7d4f">= same</span> · <span style="color:#a8651b">≠ different</span> · <span style="color:#6b44b0">+ new to you</span>. It grows with every version you play.</p></aside></div>
      <div class="foot"><button class="primary" data-done>Finish</button></div>`;
  };
  draw();
  el.addEventListener('click', e => {
    const c = e.target.closest('.gapcard'); const i = c ? +c.dataset.i : -1;
    if (e.target.closest('[data-find]')) return findInWorld(e.target.closest('[data-find]').dataset.find);
    if (e.target.dataset.asp && i >= 0) {
      const ok = e.target.dataset.asp === x.items[i].aspect;
      if (ok) { state[i].aspect = true; state[i].first ??= true; speak(x.items[i].label, lang); draw(); }
      else { state[i].first = false; e.target.classList.add('no'); e.target.setAttribute('aria-label', e.target.textContent + ': try again'); }
    }
    const m = e.target.closest('[data-mark]');
    if (m && i >= 0) { state[i].mark = m.dataset.mark; marks[key(x.items[i])] = { m: m.dataset.mark, a: x.items[i].aspect, r: x.items[i].rid }; save(); draw(); }
    if (e.target.closest('[data-done]')) {
      const n = state.filter(s => s.mark).length;
      if (n < x.items.length) return toast(`Mark all ${x.items.length} elements first (${n} done).`);
      if (x.mode === 'compare' && state.some(s => s.text.trim().split(/\s+/).length < 3)) return toast('Write a short comparison for each element.');
      const score = x.mode === 'mark' ? n : state.filter(s => s.first).length;
      finish('gaps', x.v, score, x.items.length);
      if (x.mode === 'compare') { (S.notes.gaps ||= []).push({ v: x.v, lang, t: state.map((s, j) => `${x.items[j].name}: ${s.text}`) }); save(); }
    }
  });
  el.addEventListener('input', e => { const c = e.target.closest('.gapcard'); if (e.target.dataset.cmp !== undefined && c) state[+c.dataset.i].text = e.target.value; });
}
function italySVG(regions, x, marks) {
  const S2 = 46, on = new Set(x.items.map(i => i.rid));
  const by = {};
  for (const v of Object.values(marks)) { (by[v.r] ||= { same: 0, different: 0, new: 0 })[v.m]++; }
  const cells = regions.map(r => {
    const t = by[r.id], top = t ? Object.entries(t).sort((a, b) => b[1] - a[1])[0] : null;
    const fill = top && top[1] ? MARK[top[0]].c : '#efe9dc';
    const [cx, cy] = r.tile;
    return `<g><rect x="${cx * S2 + 2}" y="${cy * S2 + 2}" width="${S2 - 4}" height="${S2 - 4}" rx="8" fill="${fill}" stroke="${on.has(r.id) ? '#1d1b19' : '#cfc6b3'}" stroke-width="${on.has(r.id) ? 3 : 1}"/>
      <text x="${cx * S2 + S2 / 2}" y="${cy * S2 + S2 / 2 + 1}" text-anchor="middle" font-size="11" font-weight="700" fill="#1d1b19">${ABBR[r.id]}</text>
      ${top && top[1] ? `<text x="${cx * S2 + S2 / 2}" y="${cy * S2 + S2 - 8}" text-anchor="middle" font-size="12" fill="#1d1b19">${MARK[top[0]].s}</text>` : ''}<title>${esc(r.name)}</title></g>`;
  }).join('');
  return `<svg class="italy" viewBox="0 0 ${6 * S2} ${8 * S2}" role="img" aria-label="Tile map of the 20 Italian regions; this version's regions are outlined">${cells}</svg>`;
}
function aspectBars(d, marks) {
  const by = {};
  for (const v of Object.values(marks)) { (by[v.a] ||= { same: 0, different: 0, new: 0 })[v.m]++; }
  const rows = Object.entries(by);
  if (!rows.length) return '<p class="muted small">Mark elements to see your gaps by aspect.</p>';
  return `<table class="bars"><caption class="muted small">Gaps by aspect (same · different · new)</caption>${rows.map(([a, t]) => {
    const n = t.same + t.different + t.new;
    return `<tr><th>${esc(d.aspects[a] || a)}</th><td><div class="bar">${['same', 'different', 'new'].map(k => t[k] ? `<span style="width:${100 * t[k] / n}%;background:${MARK[k].c}">${MARK[k].s}${t[k]}</span>` : '').join('')}</div></td></tr>`;
  }).join('')}</table>`;
}

// --------------------------------------------------------------------------------------- 2 story
function story(el, x, d, lang) {
  const fill = x.sentences.map(() => null);
  let sel = x.sentences.findIndex(s => s.gap);
  const draw = (checked) => {
    el.innerHTML = `<h3>${esc(x.title)}</h3>
      <div class="bank" role="group" aria-label="Word bank">${x.bank.map(w => `<button class="chip word ${fill.includes(w) ? 'used' : ''}" data-w="${esc(w)}">${esc(w)}</button>`).join('')}</div>
      <ol class="story">${x.sentences.map((s, i) => {
        const parts = s.t.split('____');
        const g = s.gap ? `<button class="gapbox ${sel === i ? 'sel' : ''} ${checked ? (fill[i] === s.gap ? 'ok' : 'no') : ''}" data-g="${i}" aria-label="Gap ${i + 1}${fill[i] ? ': ' + esc(fill[i]) : ', empty'}">${esc(fill[i] || '   ')}</button>` : '';
        return `<li data-line="${i}"><span class="chip asp">${esc(s.aspect)}</span> ${esc(parts[0])}${g}${esc(parts[1] || '')} ${checked || !s.gap ? sayBtn(s.say, lang) : ''}</li>`;
      }).join('')}</ol>
      ${x.write ? `<label class="block">Continue the story with two words from the bank<textarea data-write rows="2"></textarea></label>` : ''}
      <div class="foot"><button class="primary" data-check>Check</button><button class="ghost" data-read><i data-ic="play"></i> Read the story</button></div>`;
  };
  draw();
  el.addEventListener('click', e => {
    const w = e.target.closest('[data-w]');
    if (w && sel >= 0) {
      fill[sel] = w.dataset.w; speak(w.dataset.w, lang);
      sel = x.sentences.findIndex((s, i) => s.gap && !fill[i]); draw();
    }
    const g = e.target.closest('[data-g]'); if (g) { sel = +g.dataset.g; if (fill[sel]) fill[sel] = null; draw(); }
    if (e.target.closest('[data-read]')) speakSeq(x.sentences.map(s => s.say), lang, i => el.querySelectorAll('[data-line]').forEach(li => li.classList.toggle('reading', +li.dataset.line === i)));
    if (e.target.closest('[data-check]')) {
      const gaps = x.sentences.filter(s => s.gap).length;
      const ok = x.sentences.filter((s, i) => s.gap && fill[i] === s.gap).length;
      const txt = el.querySelector('[data-write]')?.value || '';
      draw(true);
      if (ok === gaps) {
        let bonus = 0;
        if (x.write) {
          const used = x.bank.filter(b => txt.toLowerCase().includes(b.toLowerCase())).length;
          if (used < 2) { toast('Great! Now continue the story using two words from the bank.'); el.querySelector('[data-write]').value = txt; return; }
          bonus = 1; st().stories.push({ v: x.v, lang, t: txt }); save();
        }
        finish('story', x.v, ok + bonus, gaps + (x.write ? 1 : 0));
        speakSeq(x.sentences.map(s => s.say), lang, i => el.querySelectorAll('[data-line]').forEach(li => li.classList.toggle('reading', +li.dataset.line === i)));
      } else toast(`${ok} of ${gaps} right. Tap a red gap to change it.`);
      if (x.write) el.querySelector('[data-write]').value = txt;
    }
  });
}

// -------------------------------------------------------------------------------------- 3 debate
function debate(el, x, d, lang) {
  const person = p => kitImage({ yes: 'teacher', no: 'farmer', nuance: 'doctor' }[p.stance] || 'teacher', { yes: '#2e8b57', no: '#c8553d', nuance: '#6b4fa3' }[p.stance], 'model', 96);
  const stanceLabel = { yes: 'For', no: 'Against', nuance: 'It depends' };
  el.innerHTML = `<div class="motion"><span class="muted">Motion</span><h3>${esc(x.motion)} ${sayBtn(x.motion, lang)}</h3></div>
    <div class="people">${x.participants.map((p, i) => `<article class="who"><img src="${person(p)}" alt=""><div><b>${esc(p.name)}</b> <span class="chip">${stanceLabel[p.stance]}</span>
      <p>${esc(p.text)}</p>${sayBtn(p.text, lang, p.name)}</div></article>`).join('')}</div>
    <button class="ghost" data-all><i data-ic="play"></i> Hear the whole debate</button>
    <h3>Your turn</h3>
    <div class="row" role="radiogroup" aria-label="Your position">${['yes', 'no', 'nuance'].map(k => `<label class="pill"><input type="radio" name="stance" value="${k}"> ${stanceLabel[k]}</label>`).join('')}</div>
    <div class="row">${x.frames.map(f => `<button class="chip" data-frame="${esc(f)}">${esc(f)}</button>`).join('')}</div>
    <div class="row"><span class="muted">Evidence in the world:</span>${x.evidence.map(e => `<button class="chip" data-ev="${e.id}" title="Find it"><i data-ic="pin"></i> ${esc(e.w)}</button>`).join('')}</div>
    <textarea data-say-own rows="3" aria-label="Your argument" placeholder="${esc(x.frames[0])}"></textarea>
    <div class="foot"><button class="primary" data-vote>Give my view and vote</button></div><div class="result"></div>`;
  const ta = el.querySelector('textarea');
  el.addEventListener('click', e => {
    if (e.target.closest('[data-all]')) speakSeq([x.motion, ...x.participants.map(p => p.text)], lang);
    const f = e.target.closest('[data-frame]'); if (f) { ta.value = (ta.value ? ta.value + ' ' : '') + f.dataset.frame.replace(/…$/, ' '); ta.focus(); }
    const ev = e.target.closest('[data-ev]');
    if (ev) { const w = x.evidence.find(y => y.id === ev.dataset.ev); ta.value += (ta.value && !ta.value.endsWith(' ') ? ' ' : '') + w.w; speak(w.w, lang); }
    if (e.target.closest('[data-vote]')) {
      const s = el.querySelector('[name=stance]:checked')?.value;
      if (!s) return toast('Choose your position first.');
      const words = ta.value.trim().split(/\s+/).filter(Boolean).length;
      if (words < (x.level === 'A1' ? 3 : x.level === 'A2' ? 6 : 10)) return toast(`Write a little more (at least ${x.level === 'A1' ? 3 : x.level === 'A2' ? 6 : 10} words).`);
      speak(ta.value, lang);
      const votes = { yes: 0, no: 0, nuance: 0 }; x.participants.forEach(p => votes[p.stance]++); votes[s]++;
      const usedEv = x.evidence.some(ev2 => ta.value.toLowerCase().includes(ev2.w.toLowerCase().split(' ').pop()));
      const usedFrame = x.frames.some(fr => ta.value.toLowerCase().includes(fr.replace(/….*$/, '').toLowerCase().trim()));
      st().debates.push({ v: x.v, lang, stance: s, t: ta.value }); save();
      el.querySelector('.result').innerHTML = `<table class="bars"><caption class="muted small">Votes</caption>${Object.entries(votes).map(([k, n]) => `<tr><th>${stanceLabel[k]}</th><td><div class="bar"><span style="width:${25 * n}%;background:${{ yes: '#8fd19e', no: '#f2a48f', nuance: '#c4a7ec' }[k]}">${n}</span></div></td></tr>`).join('')}</table>
        <p>${usedFrame ? '<i data-ic="checkCircle"></i> You used a sentence frame.' : 'Tip: start with one of the sentence frames.'} ${usedEv ? '<i data-ic="checkCircle"></i> You named evidence from the world.' : 'Tip: name a piece of evidence from the world.'}</p>
        <p class="muted">Reflection: did anyone change your mind? Note it in your Notebook.</p>`;
      finish('debate', x.v, 1 + usedFrame + usedEv, 3);
    }
  });
  el.querySelectorAll('[data-ev]').forEach(b => b.addEventListener('dblclick', () => findInWorld(b.dataset.ev)));
}

// --------------------------------------------------------------------------------------- 4 bingo
function bingo(el, x, d, lang) {
  let ci = -1;
  const marked = new Set();
  const call = () => (ci >= 0 ? x.squares[x.calls[ci]] : null);
  el.innerHTML = `<div class="caller"><button class="primary" data-call><i data-ic="play"></i> Next call</button><button class="ghost" data-again aria-label="Say the call again"><i data-ic="speaker"></i></button>
      <b class="calltext" aria-live="polite">${x.audioOnly ? 'Listen carefully: the calls are audio only at B1.' : 'Press “Next call”.'}</b><span class="muted cnt"></span></div>
    <div class="card" style="--n:${x.size}" role="grid" aria-label="Bingo card ${x.size} by ${x.size}">${x.squares.map((s, i) => `<button class="sq" data-i="${i}" role="gridcell" aria-label="${esc(s.name)}${x.flags ? ', ' + esc(s.country) : ''}">
      ${x.flags ? `<img src="${W.base}vendor/flags/${s.cc.toLowerCase()}.svg" alt="">` : ''}<b>${esc(s.name)}</b>${x.level === 'A1' ? `<small>${esc(s.country)}</small>` : ''}</button>`).join('')}</div>`;
  const cnt = el.querySelector('.cnt');
  const lines = () => {
    const n = x.size, L = [];
    for (let r = 0; r < n; r++) L.push([...Array(n)].map((_, c) => r * n + c));
    for (let c = 0; c < n; c++) L.push([...Array(n)].map((_, r) => r * n + c));
    L.push([...Array(n)].map((_, i) => i * n + i), [...Array(n)].map((_, i) => i * n + n - 1 - i));
    return L.filter(l => l.every(i => marked.has(i))).length;
  };
  let wrong = 0, best = 0;
  el.addEventListener('click', e => {
    if (e.target.closest('[data-call]')) {
      if (ci + 1 >= x.calls.length) return toast('No more calls.');
      ci++; const c = call();
      el.querySelector('.calltext').textContent = x.audioOnly ? `Call ${ci + 1}` : c.call;
      cnt.textContent = `${ci + 1}/${x.calls.length}`;
      speak(c.call, lang);
    }
    if (e.target.closest('[data-again]') && call()) speak(call().call, lang);
    const sq = e.target.closest('.sq');
    if (sq && call()) {
      const i = +sq.dataset.i;
      if (x.squares[i] === call()) {
        if (marked.has(i)) return;
        marked.add(i); sq.classList.add('hit'); sq.setAttribute('aria-label', sq.getAttribute('aria-label') + ', marked');
        speak(x.squares[i].name, lang);
        AT.addCountries([x.squares[i].cc], 'bingo');           // flag live update on the Atlas
        const l = lines();
        if (l > best) { best = l; toast(`Bingo! ${l} line${l > 1 ? 's' : ''}`); announce('Bingo!'); }
        if (marked.size === x.squares.length) { finish('bingo', x.v, x.squares.length - Math.min(wrong, x.squares.length - 1), x.squares.length); toast('Full card: passport stamp!'); (S.stamps ||= []).push('bingo-' + x.v); save(); }
        else if (l && best === l && l === 1) finish('bingo', x.v, Math.max(1, x.size - wrong), x.size);
      } else { wrong++; sq.classList.add('shake'); setTimeout(() => sq.classList.remove('shake'), 500); }
    }
  });
}

// -------------------------------------------------------------------------------------- 5 memory
function memory(el, x, d, lang) {
  let mode = S.memMode && view.keepMode ? S.memMode : x.mode;
  const deal = () => {
    const sides = mode.split('-');   // e.g. ['flat','3d']
    const cards = [];
    x.pairs.forEach((p, i) => sides.forEach((s, k) => cards.push({ p: i, side: s === 'flat' ? 'flat' : s === '3d' ? '3d' : 'word', k })));
    for (let i = cards.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [cards[i], cards[j]] = [cards[j], cards[i]]; }
    return cards;
  };
  let cards = deal(), open1 = null, lock = false, moves = 0, found = 0, t0 = performance.now();
  const face = (c, i) => {
    const p = x.pairs[c.p];
    if (c.side === 'flat') return `<img src="${kitImage(p.kit, p.tint, 'flat', 160)}" alt="${esc(p.w)}">`;
    if (c.side === '3d') return `<canvas width="160" height="160" data-3d="${i}" aria-label="3D model: ${esc(p.w)}" role="img"></canvas>`;
    return `<span class="wd">${esc(p.w)}</span>`;
  };
  const draw = () => {
    el.innerHTML = `<div class="row" role="radiogroup" aria-label="Game mode">${Object.entries(d.memoryModes).map(([k, l]) => `<button class="pill mode ${mode === k ? 'on' : ''}" data-mode="${k}" aria-pressed="${mode === k}">${esc(l)}</button>`).join('')}
      <span class="muted">${esc(x.title)} · ${x.pairs.length} pairs · <span class="moves">0</span> moves</span></div>
      <div class="mem" style="--cols:${Math.min(6, Math.ceil(Math.sqrt(cards.length * 1.4)))}">${cards.map((c, i) => `<button class="mc" data-i="${i}" aria-label="Card ${i + 1}, face down"><div class="back" aria-hidden="true">${icon('cards')}</div><div class="front">${face(c, i)}</div></button>`).join('')}</div>`;
  };
  draw();
  // live-rotating 3D faces (one shared renderer; only face-up cards are drawn)
  const spin = now => {
    el.querySelectorAll('.mc.up [data-3d], .mc.got [data-3d]').forEach((cv, n) => {
      const c = cards[+cv.dataset['3d']]; const p = x.pairs[c.p];
      if ((now / 70 + n) % 2 < 1 || !cv.dataset.drawn) { drawKit(cv.getContext('2d'), p.kit, p.tint, now / 900 + n); cv.dataset.drawn = 1; }
    });
    raf = requestAnimationFrame(spin);
  };
  raf = requestAnimationFrame(spin);
  el.addEventListener('click', e => {
    const m = e.target.closest('[data-mode]');
    if (m) { mode = m.dataset.mode; S.memMode = mode; view.keepMode = true; save(); cards = deal(); open1 = null; moves = 0; found = 0; t0 = performance.now(); draw(); return; }
    const b = e.target.closest('.mc'); if (!b || lock || b.classList.contains('up') || b.classList.contains('got')) return;
    const i = +b.dataset.i, c = cards[i], p = x.pairs[c.p];
    b.classList.add('up'); b.setAttribute('aria-label', `Card ${i + 1}: ${p.w}`);
    if (c.side === 'word') speak(p.w, lang);
    if (open1 === null) { open1 = i; return; }
    moves++; el.querySelector('.moves').textContent = moves;
    const j = open1; open1 = null;
    if (cards[j].p === c.p) {
      [i, j].forEach(k => { const e2 = el.querySelector(`.mc[data-i="${k}"]`); e2.classList.remove('up'); e2.classList.add('got'); });
      found++; speak(p.w, lang); announce(`Pair: ${p.w}`, lang);
      if (found === x.pairs.length) {
        const secs = Math.round((performance.now() - t0) / 1000);
        finish('memory', x.v, Math.max(1, x.pairs.length * 2 - Math.max(0, moves - x.pairs.length)), x.pairs.length * 2);
        toast(`All pairs in ${moves} moves, ${secs} s.`);
      }
    } else {
      lock = true;
      setTimeout(() => { [i, j].forEach(k => { const e2 = el.querySelector(`.mc[data-i="${k}"]`); e2.classList.remove('up'); e2.setAttribute('aria-label', `Card ${k + 1}, face down`); }); lock = false; }, 1100);
    }
  });
}

// --------------------------------------------------------------------------------------- 6 audio
function audio(el, x, d, lang) {
  let shown = false, answered = false;
  const pick = x.questions.map(() => -1);
  const draw = () => {
    el.innerHTML = `<div class="listen"><button class="primary big" data-play aria-label="Listen to the passage"><i data-ic="play"></i> Listen</button><button class="ghost" data-slow>Slower</button>
      ${x.level !== 'B1' || answered ? `<button class="ghost" data-text aria-expanded="${shown}">${shown ? 'Hide' : 'Show'} the text</button>` : '<span class="muted">B1: no text until you answer.</span>'}
      <span class="muted">${x.source === 'workbook' ? `From the workbook${x.page ? ', page ' + x.page : ''}` : 'From the open world'}</span></div>
      ${shown ? `<div class="transcript" lang="${lang}">${x.passage.map(p => `<p>${esc(p)}</p>`).join('')}</div>` : ''}
      <ol class="qs">${x.questions.map((q, i) => `<li><p><b>${esc(q.q)}</b> ${sayBtn(q.q, lang)}</p><div class="opts" role="radiogroup" aria-label="${esc(q.q)}">${q.choices.map((c, k) => {
        const cls = answered ? (k === q.answer ? 'ok' : pick[i] === k ? 'no' : '') : pick[i] === k ? 'on' : '';
        return `<button class="opt ${cls}" role="radio" aria-checked="${pick[i] === k}" data-q="${i}" data-k="${k}">${String.fromCharCode(65 + k)} · ${esc(c)}</button>`;
      }).join('')}</div></li>`).join('')}</ol>
      <div class="foot"><button class="primary" data-check ${answered ? 'disabled' : ''}>Check answers</button></div>`;
  };
  draw();
  el.addEventListener('click', e => {
    if (e.target.closest('[data-play]')) speakSeq(x.passage, lang);
    if (e.target.closest('[data-slow]')) speakSeq(x.passage, lang, null, true);
    if (e.target.closest('[data-text]')) { shown = !shown; draw(); }
    const o = e.target.closest('[data-k]');
    if (o && !answered) { pick[+o.dataset.q] = +o.dataset.k; speak(x.questions[+o.dataset.q].choices[+o.dataset.k], lang); draw(); }
    if (e.target.closest('[data-check]')) {
      if (pick.includes(-1)) return toast('Answer every question first.');
      answered = true; shown = true;
      const ok = x.questions.filter((q, i) => pick[i] === q.answer).length;
      draw(); finish('audio', x.v, ok, x.questions.length);
    }
  });
}

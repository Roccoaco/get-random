// World-originated challenges. Every challenge in this module starts from something the learner
// meets in the world, never from a menu. The pipeline (ARCHITECTURE.md §3.8):
//
//   ORIGIN        a thing in the world: an object, a sign, a place, a character (NPC) or another player
//     │ the learner meets it (clicks it, reads it, walks into it, talks to it, picks up a note)
//   ENCOUNTER     { kind, id, zone, pos, ref }  — one shape for all five kinds
//     │ Director.encounter(): which templates accept this origin, at this level, not done lately?
//   TEMPLATE      { id, origin, skill, levels, when(enc), build(enc) }  — pure: data in, challenge out
//     │ the Director offers the best one as a small card in the world (accept or let it pass)
//   CHALLENGE     { title, steps: [choice | go | find], reward }  — played in the panel or in the world
//     │ resolve(): score, points, Notebook log, and back to the world (the place is now "known")
//   RESOLUTION
//
// Adding a challenge means adding a template; adding an origin means adding an adapter that emits
// encounters. Neither touches the other, and the Director never knows what a template asks.
import * as THREE from '../vendor/three.bundle.js';
import { S, W, save, word, noun, langMeta, langColor, others, speak, toast, esc, announce, inLens, lvl } from './state.js';
import { buildKit } from './kits.js';

let api, E = null;                      // E: data/encounters.json
const $ = s => document.querySelector(s);
const LV = () => lvl();
const st = () => (S.chal ||= { done: {}, log: [], notes: [] });
const pick = a => a[Math.floor(Math.random() * a.length)];
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const gloss = () => (S.lang === 'en' ? (S.gloss && S.gloss !== 'en' ? S.gloss : 'it') : 'en');
const accDe = w => w.replace(/^der /, 'den ');
function frame(key, w, lang = S.lang) {
  const f = E.frames[key][lang] || E.frames[key].en;
  return f.replace('{the}', w).replace('{acc}', lang === 'de' ? accDe(w) : w);
}
const zname = (z, l = S.lang) => z.name[l];

// ============================================================================ 1. ORIGINS → encounters
// Adapters: each turns something the learner did in the world into an encounter. main.js calls them.
export const origin = {
  object: (rec, pos) => encounter({ kind: 'object', id: rec.id, zone: rec.zone, pos, ref: rec }),
  sign: (zoneId, pos) => encounter({ kind: 'sign', id: 'zone:' + zoneId, zone: zoneId, pos }),
  place: zone => encounter({ kind: 'place', id: 'zone:' + zone.id, zone: zone.id }),
  npc: npc => encounter({ kind: 'npc', id: npc.id, zone: npc.zone, ref: npc }),
  player: note => encounter({ kind: 'player', id: 'note:' + note.k, zone: note.z, ref: note }),
};

// ============================================================================ 2. TEMPLATES
const zoneWords = zid => Object.entries(W.world.words).filter(([id, w]) => w.zone === zid && !id.startsWith('zone:') && inLens(id)).map(([id]) => id);
const otherZones = zid => W.world.zones.filter(z => z.id !== zid);
const BUY = new Set(['food', 'shopping', 'tableware', 'school']);

const TEMPLATES = [
  { id: 'name-it', origin: 'object', skill: 'vocabulary', levels: ['A1'],
    when: e => zoneWords(e.zone).length >= 3 || Object.keys(W.world.words).length > 3,
    build: e => {
      const right = word(e.id);
      const pool = shuffle([...new Set([...zoneWords(e.zone), ...Object.keys(W.world.words).filter(k => !k.startsWith('zone:'))])].filter(k => k !== e.id && word(k) !== right));
      return { title: cap(word(e.id, gloss())), from: word(e.id, gloss()), steps: [{ type: 'choice', q: frame('nameIt', ''), say: null,
        hint: word(e.id, gloss()), options: [right, word(pool[0]), word(pool[1])] }] };
    } },
  { id: 'ask-for-it', origin: 'object', skill: 'speaking (choose what to say)', levels: ['A1', 'A2'],
    when: e => BUY.has(W.world.words[e.id]?.theme),
    build: e => {
      const pool = shuffle(zoneWords(e.zone).filter(k => k !== e.id && BUY.has(W.world.words[k]?.theme)).concat(shuffle(Object.keys(W.world.words).filter(k => BUY.has(W.world.words[k]?.theme) && k !== e.id))));
      return { title: cap(word(e.id)), from: word(e.id, gloss()),
        steps: [{ type: 'choice', q: cap(frame('want', word(e.id, gloss()), gloss())), sub: 'Say it in ' + langMeta(S.lang).name,
          options: [frame('want', word(e.id)), frame('want', word(pool[0])), frame('want', word(pool[1]))] }] };
    } },
  { id: 'where-is-it', origin: 'object', skill: 'prepositions of place', levels: ['A2'],
    when: e => !!W.world.zones.find(z => z.id === e.zone),
    build: e => {
      const z = W.world.zones.find(x => x.id === e.zone), wrong = shuffle(otherZones(e.zone)).slice(0, 2);
      return { title: cap(word(e.id)), steps: [{ type: 'choice', q: frame('whereIs', word(e.id)), say: frame('whereIs', word(e.id)),
        options: [cap(z.at[S.lang]), ...wrong.map(w => cap(w.at[S.lang]))] }] };
    } },
  { id: 'read-sign', origin: 'sign', skill: 'reading', levels: ['A1', 'A2'],
    when: () => true,
    build: e => {
      const z = W.world.zones.find(x => x.id === e.zone), wrong = shuffle(otherZones(e.zone)).slice(0, 2), g = gloss();
      const a2 = LV() === 'A2';
      return { title: frame('readSign', ''), steps: [{ type: 'choice', q: a2 ? `«${z.phrase[S.lang]}»` : `«${cap(zname(z))}»`, say: a2 ? z.phrase[S.lang] : zname(z),
        sub: a2 ? 'Which place would you hear this in? (in ' + langMeta(g).name + ')' : 'What does it mean? (in ' + langMeta(g).name + ')',
        options: a2 ? [cap(zname(z, g)), ...wrong.map(w => cap(zname(w, g)))] : [cap(zname(z, g)), ...wrong.map(w => cap(zname(w, g)))] }] };
    } },
  { id: 'get-there', origin: 'place', skill: 'navigation (reading signs)', levels: ['A1', 'A2'],
    when: e => otherZones(e.zone).length > 0,
    build: e => {
      const here = W.world.zones.find(x => x.id === e.zone);
      const near = otherZones(e.zone).map(z => [z, Math.hypot(z.center[0] - here.center[0], z.center[1] - here.center[1])]).sort((a, b) => a[1] - b[1]).slice(0, 4);
      const [to] = pick(near);
      return { title: frame('goTo', zname(to)), steps: [{ type: 'go', zone: to.id, q: frame('goTo', zname(to)), say: frame('goTo', zname(to)) }], world: true };
    } },
  { id: 'talk', origin: 'npc', skill: 'conversation', levels: ['A1', 'A2'],
    when: e => !!e.ref?.turns,
    build: e => ({ title: `${e.ref.name}, ${e.ref.role[S.lang] || e.ref.role.en}`, npc: e.ref,
      steps: e.ref.turns.map(t => ({ type: 'choice', q: t.npc[S.lang] || t.npc.en, say: t.npc[S.lang] || t.npc.en, who: e.ref.name,
        options: t.options.map(o => o[S.lang] || o.en) })) }) },
  { id: 'player-note', origin: 'player', skill: 'vocabulary hunt', levels: ['A1', 'A2'],
    when: e => e.ref?.w?.length,
    build: e => ({ title: `A note from ${e.ref.by || 'another player'}`, world: true,
      steps: [{ type: 'find', ids: e.ref.w.filter(id => W.world.words[id]), q: `${e.ref.by || 'Another player'} left you ${e.ref.w.length} things to find ${W.world.zones.find(z => z.id === e.ref.z)?.at[S.lang] || ''}.` }] }) },
];
export const templates = () => TEMPLATES.map(t => ({ id: t.id, origin: t.origin, skill: t.skill, levels: t.levels }));

// ============================================================================ 3. DIRECTOR
// Chooses whether an encounter becomes an offer: the right template for the origin and level, not the
// same one twice in a row, and a quiet spell between unasked offers so the world never nags.
let offer = null, active = null, lastTpl = '';
const lastOffer = {};                    // per origin kind
const QUIET = { object: 25000, place: 60000, sign: 0, npc: 0, player: 0 };   // ms between unasked offers
function encounter(e) {
  if (!E || active) return;
  const now = performance.now();
  if (now - (lastOffer[e.kind] ?? -1e9) < QUIET[e.kind]) return;
  const ok = TEMPLATES.filter(t => t.origin === e.kind && t.levels.includes(LV()) && t.when(e));
  if (!ok.length) return;
  const fresh = ok.filter(t => t.id !== lastTpl && !st().done[t.id + '|' + e.id]);
  const t = pick(fresh.length ? fresh : ok);
  if (e.kind === 'place' && Math.random() < 0.5) return;            // walking in is not always a challenge
  lastOffer[e.kind] = now;
  showOffer(t, e);
}

function showOffer(t, e) {
  offer = { t, e };
  const el = $('#offer');
  const icon = { object: 'pin', sign: 'board', place: 'compass', npc: 'chat', player: 'notebook' }[e.kind];
  const what = e.kind === 'npc' ? `${e.ref.name}, ${e.ref.role[S.lang] || e.ref.role.en}` : e.kind === 'player' ? `${e.ref.by || 'A friend'}'s note` : word(e.id);
  el.style.setProperty('--c', langColor(S.lang));
  el.innerHTML = `<i data-ic="${icon}"></i><div><small>Challenge from ${e.kind === 'npc' ? 'a person' : e.kind === 'player' ? 'another player' : 'the ' + e.kind}</small><b>${esc(what)}</b></div>
    <button class="primary" data-go>Play</button><button class="ghost ib" data-no aria-label="Not now"><i data-ic="close"></i></button>`;
  el.hidden = false; el.classList.remove('out'); void el.offsetWidth; el.classList.add('in');
  clearTimeout(showOffer.t); showOffer.t = setTimeout(() => { if (offer?.e === e) dropOffer(); }, e.kind === 'npc' || e.kind === 'sign' ? 14000 : 9000);
  if (e.kind === 'npc') speak(e.ref.turns[0].npc[S.lang] || e.ref.turns[0].npc.en);
}
function dropOffer() { offer = null; const el = $('#offer'); el.classList.remove('in'); el.hidden = true; }

// ============================================================================ 4. CHALLENGE (play)
function start(t, e) {
  dropOffer();
  const c = t.build(e);
  active = { t, e, c, i: 0, right: 0, first: true, t0: performance.now() };
  if (c.world) return worldStep();
  draw();
}
function panel() { return $('#panel'); }
function draw() {
  const { c, i } = active, s = c.steps[i];
  const p = panel(); p.hidden = false; p.className = 'chal'; delete p.dataset.culture;
  p.style.setProperty('--c', langColor(S.lang));
  const opts = s.order ||= shuffle(s.options.map((o, k) => ({ o, k })));
  p.innerHTML = `<header><h2><small>${esc(active.e.kind === 'npc' ? 'Conversation' : 'Challenge · ' + active.t.skill)}</small>${esc(c.title)}</h2><button class="x" aria-label="Close"><i data-ic="close"></i></button></header>
    <div class="body">
      ${c.steps.length > 1 ? `<div class="dots">${c.steps.map((_, k) => `<i class="${k < i ? 'ok' : k === i ? 'on' : ''}"></i>`).join('')}</div>` : ''}
      ${c.npc ? `<div class="bubble"><b>${esc(s.who)}</b> ${esc(s.q)} <button class="say ib sm" data-say aria-label="Listen"><i data-ic="speaker"></i></button></div>`
        : `<p class="cq">${esc(s.q)} ${s.say ? '<button class="say ib sm" data-say aria-label="Listen"><i data-ic="speaker"></i></button>' : ''}</p>`}
      ${s.sub ? `<p class="muted">${esc(s.sub)}</p>` : ''}
      ${s.hint && LV() === 'A1' ? `<p class="muted">Hint: in ${esc(langMeta(gloss()).name)} it is “${esc(s.hint)}”.</p>` : ''}
      <div class="opts" role="radiogroup">${opts.map(({ o, k }) => `<button class="opt" data-k="${k}">${esc(o)}</button>`).join('')}</div>
      <p class="from muted small"><i data-ic="pin"></i> ${esc(fromLine(active.e, c))}</p>
    </div>`;
  p.querySelector('.x').onclick = () => { active = null; p.hidden = true; p.innerHTML = ''; };
  p.querySelector('[data-say]')?.addEventListener('click', () => speak(s.say || s.q));
  if (s.say && c.npc) speak(s.say);
  p.querySelector('.opts').addEventListener('click', ev => {
    const b = ev.target.closest('[data-k]'); if (!b || b.disabled) return;
    if (+b.dataset.k === 0) {
      b.classList.add('ok'); speak(s.options[0]);
      if (active.first) active.right++;
      active.first = true;
      p.querySelectorAll('.opt').forEach(x => (x.disabled = true));
      setTimeout(() => { if (!active) return; active.i++; active.i < c.steps.length ? draw() : resolve(); }, 900);
    } else { b.classList.add('no'); b.disabled = true; active.first = false; }
  });
}
/** Where this challenge came from, in words: the origin is always named. */
function fromLine(e, c) {
  const z = W.world.zones.find(x => x.id === e.zone), at = z ? ' ' + z.at[S.lang] : '';
  return { object: `It started with ${word(e.id)}${at}.`, sign: `It started with the sign for ${word(e.id)}.`, place: `It started when you reached ${word(e.id)}.`,
    npc: `${c.npc?.name || ''} started it${at}.`, player: `${e.ref?.by || 'A friend'} left it${at}.` }[e.kind];
}

// world steps: "go" (reach a place) and "find" (click things) are played in the world, on the quest bar
function worldStep() {
  const s = active.c.steps[active.i];
  const q = $('#quest'); q.hidden = false; q.style.setProperty('--c', langColor(S.lang));
  q.dataset.chal = '1';
  q.querySelector('.q').innerHTML = s.type === 'go' ? `<b>${esc(s.q)}</b>` : `<b>${esc(s.q)}</b> ${s.ids.map(id => `<span class="ing" data-id="${id}">${esc(word(id))}</span>`).join('')}`;
  if (s.say) speak(s.say);
  s.got ||= new Set();
}
export function onQuestButton(kind) {          // main.js forwards the quest bar's buttons while a world challenge runs
  if (!active?.c.world) return false;
  const s = active.c.steps[active.i];
  if (kind === 'skip') { $('#quest').hidden = true; delete $('#quest').dataset.chal; active = null; api.setTarget(null); return true; }
  if (kind === 'say') { speak(s.say || s.q); return true; }
  if (kind === 'hint') {
    active.first = false;
    const z = W.world.zones.find(x => x.id === (s.zone || active.e.zone));
    if (s.type === 'go' && z) api.setTarget(z.center);
    if (s.type === 'find') { const id = s.ids.find(x => !s.got.has(x)); const r = id && api.nearest(id); if (r) api.setTarget([r.o.p[0], r.o.p[2]]); }
    return true;
  }
  return false;
}
export function tick(zone) {
  if (!active?.c.world) return;
  const s = active.c.steps[active.i];
  if (s.type === 'go' && zone?.id === s.zone) { if (active.first) active.right++; api.setTarget(null); finishWorld(); }
}
export function onLearn(id) {
  if (!active?.c.world) return;
  const s = active.c.steps[active.i];
  if (s.type !== 'find' || !s.ids.includes(id) || s.got.has(id)) return;
  s.got.add(id); $(`#quest .ing[data-id="${id}"]`)?.classList.add('ok');
  if (s.got.size === s.ids.length) { if (active.first) active.right++; finishWorld(); }
}
function finishWorld() {
  const q = $('#quest'); q.hidden = true; delete q.dataset.chal;
  active.i = active.c.steps.length; resolve();
}

// ============================================================================ 5. RESOLUTION
function resolve() {
  const { t, e, c, right } = active, n = c.steps.length;
  const key = t.id + '|' + e.id, first = st().done[key] === undefined;
  st().done[key] = Math.max(st().done[key] ?? 0, Math.round(100 * right / n));
  const pts = (first ? 8 : 2) + right * 2;
  S.points += pts;
  st().log.unshift({ t: t.id, o: e.kind, id: e.id, z: e.zone, s: right, n, l: S.lang, at: Date.now() });
  st().log.length = Math.min(st().log.length, 200);
  save();
  lastTpl = t.id; active = null;
  const p = panel();
  if (!c.world) {
    p.querySelector('.body').innerHTML = `<div class="done"><i data-ic="sparkle"></i><h3>${right} / ${n} first time · +${pts} points</h3>
      <p class="muted">This challenge came from ${esc(e.kind === 'npc' ? c.npc.name : word(e.id))}. You'll find more wherever you look.</p>
      <div class="foot"><button class="primary" data-back>Back to the world</button></div></div>`;
    p.querySelector('[data-back]').onclick = () => { p.hidden = true; p.innerHTML = ''; };
  }
  toast(`${c.title}: ${right}/${n} · +${pts} points`);
  api.refresh?.();
  announce(`${right} / ${n}`);
}

// ============================================================================ origin: characters (NPCs)
const actors = [];
function placeNPCs() {
  for (const n of E.npcs) {
    const z = W.world.zones.find(x => x.id === n.zone); if (!z) continue;
    const x = z.center[0] + n.at[0], zz = z.center[1] + n.at[1];
    const g = buildKit(W.kits, 'person', n.tint);
    g.position.set(x, api.groundAt(x, zz), zz);
    g.rotation.y = n.id === 'waiter' ? Math.PI / 2 : Math.atan2(z.center[0] - x, z.center[1] - zz);
    g.traverse(m => { if (m.isMesh) { m.castShadow = true; m.userData.npc = n.id; } });
    // a speech mark over the head: there is someone to talk to
    const cv = document.createElement('canvas'); cv.width = cv.height = 64;
    const c = cv.getContext('2d'); c.fillStyle = '#f2c94c'; c.beginPath(); c.arc(32, 28, 24, 0, 7); c.fill(); c.beginPath(); c.moveTo(22, 46); c.lineTo(18, 60); c.lineTo(34, 50); c.fill();
    c.fillStyle = '#23303d'; for (const dx of [-9, 0, 9]) { c.beginPath(); c.arc(32 + dx, 28, 3.6, 0, 7); c.fill(); }
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: true }));
    sp.scale.set(0.8, 0.8, 1); sp.position.y = 2.6; sp.userData.npc = n.id; g.add(sp);
    api.scene.add(g);
    actors.push({ n, g, sp });
  }
}
export const pickList = () => actors.flatMap(a => { const l = []; a.g.traverse(m => (m.isMesh || m.isSprite) && l.push(m)); return l; });
export function talk(npcId) {
  if (npcId === 'waiter' && api.order) { api.order(); return; }       // Sara takes your order inside the trattoria (restaurant.js)
  const a = actors.find(x => x.n.id === npcId); if (a) { origin.npc(a.n); }
}
export function setVisible(v) { actors.forEach(a => (a.g.visible = v)); }
/** The character who lives in a place, if any (the place card lists talking to them as a mission). */
export const npcIn = zid => E?.npcs.find(n => n.zone === zid) || null;

// ============================================================================ origin: other players (notes)
// Asynchronous and private: a note is a short code (or link) one learner makes at a place and another
// opens. Nothing leaves the device unless the learner shares the code themselves.
const enc64 = o => btoa(unescape(encodeURIComponent(JSON.stringify(o)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const dec64 = s => JSON.parse(decodeURIComponent(escape(atob(s.replace(/-/g, '+').replace(/_/g, '/')))));
export function makeNote(by) {
  const z = api.currentZone(); if (!z) return null;
  const mine = Object.keys(S.collected?.[S.lang] || {}).filter(id => W.world.words[id]?.zone === z.id);
  const w = shuffle(mine.length >= 2 ? mine : zoneWords(z.id)).slice(0, 3);
  return enc64({ v: 1, z: z.id, w, by: (by || '').slice(0, 24), k: Date.now().toString(36) });
}
export function openNote(code) {
  let n; try { n = dec64(code.trim()); } catch { toast('That note code is not readable.'); return false; }
  if (!n?.z || !Array.isArray(n.w)) { toast('That note code is not readable.'); return false; }
  st().notes = [n, ...st().notes.filter(x => x.k !== n.k)].slice(0, 20); save();
  const z = W.world.zones.find(x => x.id === n.z);
  toast(`Note saved. Go ${z ? z.at[S.lang] : 'to its place'} to open it.`, 4000);
  if (api.currentZone()?.id === n.z) { origin.player(n); }
  return true;
}
function notesHere(zone) {
  const n = st().notes.find(x => x.z === zone.id && !st().done['player-note|note:' + x.k]);
  if (n) { origin.player(n); }
}

/** Notes for friends: leave a challenge at this place, or open one a friend left for you. */
export function notesPanel() {
  const z = api.currentZone(); if (!z) return;
  const p = panel(); p.hidden = false; p.className = 'chal'; delete p.dataset.culture;
  p.style.setProperty('--c', langColor(S.lang));
  const mine = st().notes.filter(n => !st().done['player-note|note:' + n.k]);
  p.innerHTML = `<header><h2><small>Another player</small>Notes for friends</h2><button class="x" aria-label="Close"><i data-ic="close"></i></button></header>
    <div class="body">
      <p class="lead">Leave three things to find ${esc(z.at[S.lang])} for a friend: they open your note and the hunt starts when they get here. Notes stay on your devices: you share the code yourself.</p>
      <label class="block">Your name (optional)<input data-by maxlength="24" value="${esc(S.noteBy || '')}"></label>
      <div class="foot"><button class="primary" data-make><i data-ic="plus"></i> Leave a note here</button></div>
      <div class="made" hidden><p class="muted small">Send this code or link to your friend:</p><textarea readonly rows="2" data-code></textarea>
        <div class="row"><button data-copy><i data-ic="copy"></i> Copy the link</button></div></div>
      <h3>Open a friend's note</h3>
      <div class="row tight"><input data-in placeholder="Paste the code or link"><button class="primary" data-open>Open</button></div>
      ${mine.length ? `<h3>Waiting for you</h3><ul class="notes">${mine.map(n => `<li>${esc(n.by || 'A friend')}: ${n.w.length} things ${esc(W.world.zones.find(x => x.id === n.z)?.at[S.lang] || '')}</li>`).join('')}</ul>` : ''}
    </div>`;
  p.querySelector('.x').onclick = () => { p.hidden = true; p.innerHTML = ''; };
  const link = code => location.href.split(/[?#]/)[0] + '?note=' + code;
  p.addEventListener('click', ev => {
    if (ev.target.closest('[data-make]')) {
      S.noteBy = p.querySelector('[data-by]').value.trim(); save();
      const code = makeNote(S.noteBy); if (!code) return;
      p.querySelector('.made').hidden = false; p.querySelector('[data-code]').value = link(code);
    }
    if (ev.target.closest('[data-copy]')) {
      const t = p.querySelector('[data-code]'); t.select();
      (navigator.clipboard?.writeText(t.value) || Promise.reject()).then(() => toast('Link copied.'), () => toast('Select the text and copy it.'));
    }
    if (ev.target.closest('[data-open]')) {
      const v = p.querySelector('[data-in]').value.trim(), m = v.match(/[?&]note=([\w-]+)/);
      if (openNote(m ? m[1] : v)) { p.hidden = true; p.innerHTML = ''; }
    }
  });
}

// ============================================================================ wiring
export async function init(a) {
  api = a;
  try { const r = await fetch(`${W.base}data/encounters.json`); if (r.ok) E = await r.json(); } catch { /* no encounters: the rest of the game is unchanged */ }
  if (!E) return;
  document.body.insertAdjacentHTML('beforeend', '<div id="offer" hidden role="status" aria-live="polite"></div>');
  $('#offer').addEventListener('click', ev => {
    if (ev.target.closest('[data-go]') && offer) start(offer.t, offer.e);
    if (ev.target.closest('[data-no]')) dropOffer();
  });
  placeNPCs();
  const q = new URLSearchParams(location.search).get('note');
  if (q) openNote(q);
}
export function enterZone(zone) {
  if (!E || !zone) return;
  if (offer && offer.e.zone !== zone.id) dropOffer();          // an offer belongs to where it was made
  notesHere(zone); if (!offer && !active) origin.place(zone);
}

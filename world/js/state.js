// Learner profile, progress and language helpers (saved in this browser only).
const KEY = 'getrandom.openworld.v1';
export const TRIAD = ['it', 'en', 'fr'];
/** Languages on the top rail (the four with ElevenLabs voices and cultural activities). */
export const RAIL = ['it', 'en', 'fr', 'de'];
/** The six CEFR levels a learner can declare in the Passport. The world's content stops at A2, so B1–C2
 *  learners get all of it (lvl() below) and the Passport says so. */
export const CEFR = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];

const defaults = () => ({
  lang: 'it', gloss: 'en', track: 'primaria', level: 'A1', onboarded: false,
  themes: [], groups: ['nature', 'urban', 'culture'], grammar: [], culture: true,
  labelSecs: 6, rate: 0.9, triad: true,
  collected: {}, missions: {}, sketches: [], notes: {}, points: 0, best: {},
  spoken: [], voice: {},
  bag: { folders: [], wf: {}, notes: [], chests: {}, when: {}, src: {} },
  seen: {},             // place -> language -> indices of the everyday expressions already shown
});

export const S = Object.assign(defaults(), (() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } })());
// Spanish and Danish were retired, and levels stop at A2: move old saves onto what is still offered
if (!['it', 'en', 'fr', 'de'].includes(S.lang)) S.lang = 'it';
if (!['it', 'en', 'fr', 'de'].includes(S.gloss)) S.gloss = S.lang === 'en' ? 'it' : 'en';
if (!CEFR.includes(S.level)) S.level = 'A2';
S.bag = Object.assign({ folders: [], wf: {}, notes: [], chests: {}, when: {}, src: {} }, S.bag || {});
S.seen ||= {}; S.spoken ||= []; S.voice ||= {};
export const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* storage full or blocked */ } };
export const reset = () => { localStorage.removeItem(KEY); location.reload(); };

export const W = { world: null, kits: null, books: {}, tokens: null, assets: null, voices: null, base: '' };

export const word = (id, lang = S.lang) => W.world.words[id]?.w[lang] ?? id;
export const noun = (id, lang = S.lang) => W.world.nouns[id]?.[lang] ?? word(id, lang);
export const zoneOf = id => W.world.zones.find(z => z.id === id);
export const langMeta = l => W.world.languages[l];
export const langColor = l => W.tokens.lang[l]?.color || '#444';
/** The other two corners of the IT / EN / FR triangle (or IT/EN/FR when learning German). */
export const others = (l = S.lang) => (TRIAD.includes(l) ? TRIAD.filter(x => x !== l) : TRIAD);
/** Workbook edition for a language: it and fr have one; English is the bridge between them. */
export const editionFor = l => (W.books[l] ? l : null);

/** A word found in the world goes into the Backpack (once per language); src says where: world or chest. */
export function collect(id, src = 'world', lang = S.lang) {
  const c = (S.collected[lang] ||= {});
  const first = !c[id];
  c[id] = (c[id] || 0) + 1;
  if (first) { S.points += 5; (S.bag.when[lang] ||= {})[id] = Date.now(); S.bag.src[id] ||= src; }
  save();
  return first;
}

/** The content level: the declared level, capped at the highest the world has (A2). */
export const lvl = () => (S.level === 'A1' ? 'A1' : 'A2');
export function levelOk(cefr) {
  const L = W.world.levels;
  return L.indexOf(cefr) <= L.indexOf(lvl());
}

/** Lens filter: is this vocabulary id part of the learner's current selection? */
export function inLens(id) {
  const w = W.world.words[id];
  if (!w || id === 'noticeboard' || id.startsWith('zone:')) return true;
  if (!levelOk(w.cefr)) return false;
  if (S.themes.length && !S.themes.includes(w.theme)) return false;
  const z = w.zone && w.zone !== '*' ? zoneOf(w.zone) : null;
  if (z && !S.groups.includes(z.group)) return false;
  if (z && S.grammar.length && !S.grammar.includes(z.grammar)) return false;
  return true;
}

export function fmt(t, o) { return t.replace(/\{(\w+)\}/g, (_, k) => o[k] ?? ''); }
export const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---------- speech: ElevenLabs clips when generated (tools/voices.py), else the browser's voice ----------
/** FNV-1a 32-bit of "lang|text" (UTF-8), the same id tools/voices.py uses for the MP3 files. */
export function fnv(lang, text) {
  let h = 0x811c9dc5;
  for (const b of new TextEncoder().encode(lang + '|' + text)) { h ^= b; h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, '0');
}
let voices = [];
const loadVoices = () => { voices = speechSynthesis?.getVoices?.() || []; };
if ('speechSynthesis' in window) { loadVoices(); speechSynthesis.onvoiceschanged = loadVoices; }
const warned = {};
let clip = null, queue = [];
const hasClip = (text, lang) => W.voices?.[lang]?.has(fnv(lang, text));
/** Caption bar + live region: what is being said, for VoiceOver users and anyone without sound. */
export function announce(text, lang) {
  const c = document.getElementById('caption');
  if (!c) return;
  c.lang = lang || S.lang;
  c.innerHTML = `${lang ? `<b>${esc(lang.toUpperCase())}</b> ` : ''}${esc(text)}`;
  c.classList.add('show');
  clearTimeout(c._t); c._t = setTimeout(() => c.classList.remove('show'), Math.max(2500, text.length * 70));
}
function stopAll() {
  queue = [];
  if (clip) { clip.onended = null; clip.pause(); clip = null; }
  live = null;
  if ('speechSynthesis' in window) speechSynthesis.cancel();
}
function sayOne(text, lang, slow, done) {
  announce(text, lang);
  if (hasClip(text, lang)) {
    clip = new Audio(`${W.base}audio/${lang}/${fnv(lang, text)}.mp3`);
    clip.playbackRate = slow ? 0.75 : Math.min(1.25, Math.max(0.7, S.rate / 0.9));
    clip.onended = () => { clip = null; done?.(); };
    clip.play().catch(() => { clip = null; webSpeech(text, lang, slow, done); });
    return true;
  }
  return webSpeech(text, lang, slow, done);
}
/** Voices for a language, best first: exact region, then any of the language; voices on this device
 *  before network ones (Chrome's online "Google français" often fails without a word, and that was
 *  what left French silent), and the learner's preferred voice first. */
const norm = s => String(s || '').replace('_', '-').toLowerCase();
function voicesFor(lang) {
  const code = norm(langMeta(lang).speech), pre = lang.toLowerCase();
  const pool = voices.filter(v => norm(v.lang) === code || norm(v.lang).startsWith(pre + '-') || norm(v.lang) === pre);
  const score = v => (norm(v.lang) === code ? 0 : 2) + (v.localService ? 0 : 1) - (S.voice?.[lang] === v.name ? 10 : 0);
  return pool.sort((a, b) => score(a) - score(b));
}
export const voiceList = lang => voicesFor(lang).map(v => ({ name: v.name, lang: v.lang, local: v.localService }));
let live = null;      // keep the utterance referenced: Chrome drops callbacks of collected ones
function webSpeech(text, lang, slow, done, tried = 0) {
  if (!('speechSynthesis' in window) || !text) { done?.(); return false; }
  if (!voices.length) loadVoices();
  const list = voicesFor(lang);
  const u = new SpeechSynthesisUtterance(text);
  u.lang = langMeta(lang).speech;
  u.rate = slow ? Math.max(0.5, S.rate - 0.35) : S.rate;
  const v = list[tried];
  if (v) u.voice = v;
  else if (!tried && !warned[lang] && voices.length) { warned[lang] = 1; toast(`No ${langMeta(lang).name} voice is installed, so your browser will choose one.`); }
  let ended = false;
  u.onend = () => { if (!ended) { ended = true; live = null; done?.(); } };
  u.onerror = e => {
    if (ended) return; ended = true; live = null;
    // a voice that fails: try the next one for the same language
    if (!['interrupted', 'canceled'].includes(e.error) && tried + 1 < list.length) webSpeech(text, lang, slow, done, tried + 1);
    else done?.();
  };
  live = u;
  if (speechSynthesis.paused) speechSynthesis.resume();
  // Safari and Chrome can drop an utterance queued in the same tick as cancel(): queue it just after
  setTimeout(() => { if (live === u) speechSynthesis.speak(u); }, 30);
  return true;
}
export function speak(text, lang = S.lang, slow = false) {
  if (!text) return false;
  stopAll();
  return sayOne(text, lang, slow);
}
/** Say several lines one after another; onLine(i) fires as each starts (for highlighting). */
export function speakSeq(lines, lang = S.lang, onLine, slow = false) {
  stopAll();
  queue = lines.slice();
  let i = 0;
  const next = () => {
    if (!queue.length) { onLine?.(-1); return; }
    const t = queue.shift(); onLine?.(i++);
    sayOne(t, lang, slow, () => setTimeout(next, 250));
  };
  next();
}
export const stopSpeech = stopAll;

export function toast(msg, ms = 2600) {
  const t = document.createElement('div');
  t.className = 'toast';
  t.textContent = msg;
  document.getElementById('toasts').appendChild(t);
  setTimeout(() => t.classList.add('out'), ms);
  setTimeout(() => t.remove(), ms + 400);
}

/** Loose answer check used by workbook questions: content-word overlap with the answer key. */
export function close(given, key) {
  const n = s => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[’']/g, ' ').replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(w => w.length > 2 || /^\d+$/.test(w));
  const a = new Set(n(key)), g = new Set(n(given));
  if (!a.size) return given.trim().length > 0;
  let hit = 0; a.forEach(w => { if (g.has(w)) hit++; });
  return hit / a.size >= 0.5;
}

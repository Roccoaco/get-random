// Learner profile, progress and language helpers (saved in this browser only).
const KEY = 'getrandom.openworld.v1';
export const TRIAD = ['it', 'en', 'fr'];

const defaults = () => ({
  lang: 'it', gloss: 'en', track: 'primaria', level: 'A1', onboarded: false,
  themes: [], groups: ['nature', 'urban', 'culture'], grammar: [], culture: true,
  labelSecs: 6, rate: 0.9, triad: true,
  collected: {}, missions: {}, sketches: [], notes: {}, points: 0, best: {},
});

export const S = Object.assign(defaults(), (() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } })());
export const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* storage full or blocked */ } };
export const reset = () => { localStorage.removeItem(KEY); location.reload(); };

export const W = { world: null, kits: null, books: {}, tokens: null, assets: null };

export const word = (id, lang = S.lang) => W.world.words[id]?.w[lang] ?? id;
export const noun = (id, lang = S.lang) => W.world.nouns[id]?.[lang] ?? word(id, lang);
export const zoneOf = id => W.world.zones.find(z => z.id === id);
export const langMeta = l => W.world.languages[l];
export const langColor = l => W.tokens.lang[l]?.color || '#444';
/** The other two corners of the IT / EN / FR triangle (or IT/EN/FR when learning es/de/da). */
export const others = (l = S.lang) => (TRIAD.includes(l) ? TRIAD.filter(x => x !== l) : TRIAD);
/** Workbook edition for a language: it and fr have one; English is the bridge between them. */
export const editionFor = l => (W.books[l] ? l : null);

export function collect(id) {
  const c = (S.collected[S.lang] ||= {});
  const first = !c[id];
  c[id] = (c[id] || 0) + 1;
  if (first) S.points += 5;
  save();
  return first;
}

export function levelOk(cefr) {
  const L = W.world.levels;
  return L.indexOf(cefr) <= L.indexOf(S.level);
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

// ---------- speech ----------
let voices = [];
const loadVoices = () => { voices = speechSynthesis?.getVoices?.() || []; };
if ('speechSynthesis' in window) { loadVoices(); speechSynthesis.onvoiceschanged = loadVoices; }
const warned = {};
export function speak(text, lang = S.lang, slow = false) {
  if (!('speechSynthesis' in window) || !text) return false;
  const code = langMeta(lang).speech;
  const u = new SpeechSynthesisUtterance(text);
  u.lang = code;
  u.rate = slow ? Math.max(0.5, S.rate - 0.35) : S.rate;
  const v = voices.find(v => v.lang === code) || voices.find(v => v.lang?.startsWith(lang));
  if (v) u.voice = v;
  else if (!warned[lang] && voices.length) { warned[lang] = 1; toast(`No ${langMeta(lang).name} voice is installed, so your browser will choose one.`); }
  speechSynthesis.cancel();
  speechSynthesis.speak(u);
  return true;
}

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

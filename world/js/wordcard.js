// The object card's two practice pop-ups (the other two icons are Listen and Draw):
//   Choose  four words, one is the object: pick it. "Next" keeps going with words from the Backpack,
//           by ear (listen, then choose), so the drill is always about words the learner has met.
//   Write   write the word: copy it (A1) or from memory with the picture and the sound (A2), with
//           letter-by-letter feedback, an accent keyboard for the language, and a hint that reveals
//           the next letter.
// Both use the card's language, which the learner may have switched on the card (IT → EN → FR → DE).
import { S, W, save, word, langMeta, langColor, speak, toast, esc, lvl, RAIL } from './state.js';
import { openPanel, closePanels } from './activities.js';

const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const ids = () => Object.keys(W.world.words).filter(k => !k.startsWith('zone:') && k !== 'noticeboard');
const known = () => Object.keys(S.collected[S.lang] || {}).filter(k => W.world.words[k] && !k.startsWith('zone:') && k !== 'noticeboard');

/** Three wrong answers that look like real choices: same theme first, then same place, then anything. */
function distractors(id, lang, n = 3) {
  const w = W.world.words[id], right = word(id, lang);
  const pool = [
    ...shuffle(ids().filter(k => k !== id && W.world.words[k].theme === w.theme)),
    ...shuffle(ids().filter(k => k !== id && W.world.words[k].zone === w.zone)),
    ...shuffle(ids().filter(k => k !== id)),
  ];
  const out = [];
  for (const k of pool) { const t = word(k, lang); if (t !== right && !out.includes(t)) out.push(t); if (out.length === n) break; }
  return out;
}

// ---------------------------------------------------------------------------------------- Choose
export function choose(id, lang = S.lang, pic = null, byEar = false) {
  const right = word(id, lang), opts = shuffle([right, ...distractors(id, lang)]);
  let first = true;
  const b = openPanel(`<i data-ic="grid4"></i> ${byEar ? 'Listen and choose' : 'Which one is it?'} <small class="lgc" style="--c:${langColor(lang)}">${lang.toUpperCase()}</small>`, `
    <div class="quiz">
      ${pic && !byEar ? `<img class="qpic" src="${pic}" alt="The object you clicked">` : `<button class="bigsay" data-say aria-label="Listen again"><i data-ic="speaker"></i><span>Listen again</span></button>`}
      <div class="q4">${opts.map(o => `<button class="opt" data-o="${esc(o)}">${esc(o)}</button>`).join('')}</div>
      <p class="qmsg muted" aria-live="polite">${byEar ? 'Which word did you hear?' : 'Choose the word for what you see.'}</p>
      <div class="foot"><button data-next disabled><i data-ic="chevR"></i> Next word</button><button class="ghost" data-close>Back to the world</button></div>
    </div>`);
  if (byEar) speak(right, lang);
  b.addEventListener('click', e => {
    if (e.target.closest('[data-say]')) speak(right, lang);
    if (e.target.closest('[data-close]')) closePanels();
    if (e.target.closest('[data-next]')) {
      const pool = known().filter(k => k !== id);
      const next = pool.length ? pool[Math.floor(Math.random() * pool.length)] : ids()[Math.floor(Math.random() * ids().length)];
      choose(next, lang, null, true);
    }
    const o = e.target.closest('[data-o]'); if (!o || o.disabled) return;
    if (o.dataset.o === right) {
      o.classList.add('ok'); speak(right, lang);
      b.querySelectorAll('.opt').forEach(x => (x.disabled = true));
      if (first) { S.points += 2; save(); }
      b.querySelector('.qmsg').innerHTML = first ? '<b>Right first time.</b> +2 points' : '<b>Right.</b>';
      b.querySelector('[data-next]').disabled = false; b.querySelector('[data-next]').focus();
    } else { o.classList.add('no'); o.disabled = true; first = false; b.querySelector('.qmsg').textContent = 'Not that one. Try again.'; }
  });
}

// ---------------------------------------------------------------------------------------- Write
const ACCENTS = { it: 'à è é ì ò ù', fr: 'à â ç é è ê ë î ï ô ù û œ', de: 'ä ö ü ß', en: '' };
const plain = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ß/g, 'ss').replace(/œ/g, 'oe');
const tidy = s => s.trim().replace(/\s+/g, ' ').replace(/[’`]/g, "'");

export function write(id, lang = S.lang, pic = null) {
  const target = word(id, lang);
  let mode = lvl() === 'A1' ? 'copy' : 'memory', tries = 0, shown = 0;
  const b = openPanel(`<i data-ic="write"></i> Write it <small class="lgc" style="--c:${langColor(lang)}">${lang.toUpperCase()}</small>`, `
    <div class="writer">
      <div class="wtop">${pic ? `<img class="qpic sm" src="${pic}" alt="">` : ''}
        <div><div class="seg" role="radiogroup" aria-label="How to practise">
          <button data-mode="copy" aria-pressed="${mode === 'copy'}">Copy it</button><button data-mode="memory" aria-pressed="${mode === 'memory'}">From memory</button></div>
          <p class="model" aria-live="polite"></p>
          <button data-say><i data-ic="speaker"></i> Listen</button></div></div>
      <input class="wbox" data-in autocomplete="off" autocapitalize="off" spellcheck="false" lang="${lang}" aria-label="Write the word">
      ${ACCENTS[lang] ? `<div class="accents" aria-label="Accents">${ACCENTS[lang].split(' ').map(c => `<button data-ch="${c}">${c}</button>`).join('')}</div>` : ''}
      <div class="diff" aria-live="polite"></div>
      <div class="foot"><button class="primary" data-check><i data-ic="check"></i> Check</button><button data-hint><i data-ic="bulb"></i> Next letter</button><button class="ghost" data-close>Back to the world</button></div>
    </div>`);
  const inp = b.querySelector('[data-in]'), model = b.querySelector('.model'), diff = b.querySelector('.diff');
  const paint = () => {
    model.innerHTML = mode === 'copy' ? `<span class="copy">${esc(target)}</span>` : `<span class="muted">${target.length} characters${shown ? ` · it starts “${esc(target.slice(0, shown))}”` : ''}</span>`;
    b.querySelectorAll('[data-mode]').forEach(x => x.setAttribute('aria-pressed', x.dataset.mode === mode));
  };
  paint(); speak(target, lang); setTimeout(() => inp.focus(), 50);
  const check = () => {
    const g = tidy(inp.value), t = tidy(target);
    tries++;
    if (g === t || g.toLowerCase() === t.toLowerCase() && lang !== 'de') {
      diff.innerHTML = `<p class="good"><i data-ic="checkCircle"></i> <b>${esc(target)}</b> — well written!${tries === 1 && mode === 'memory' ? ' +3 points' : ''}</p>`;
      if (tries === 1) { S.points += mode === 'memory' ? 3 : 1; save(); }
      speak(target, lang); inp.disabled = true; return;
    }
    // letter by letter: green where it matches, red where it doesn't, grey for missing letters
    const cells = [...t].map((ch, i) => { const c = g[i]; return c === undefined ? `<i class="miss">_</i>` : c === ch ? `<i class="ok">${esc(c)}</i>` : plain(c).toLowerCase() === plain(ch).toLowerCase() ? `<i class="acc" title="Check the accent or capital">${esc(c)}</i>` : `<i class="no">${esc(c)}</i>`; }).join('')
      + [...g.slice(t.length)].map(c => `<i class="no">${esc(c)}</i>`).join('');
    const close = plain(g).toLowerCase() === plain(t).toLowerCase();
    diff.innerHTML = `<p class="cells">${cells}</p><p class="muted">${close ? (lang === 'de' && g.toLowerCase() === t.toLowerCase() ? 'Almost: German nouns start with a capital letter.' : 'Almost: check the accents.') : 'Not yet: the green letters are right. Try again.'}</p>`;
    if (tries >= 3 && mode === 'memory') { mode = 'copy'; paint(); }
  };
  b.addEventListener('click', e => {
    const m = e.target.closest('[data-mode]'); if (m) { mode = m.dataset.mode; paint(); inp.focus(); }
    if (e.target.closest('[data-say]')) speak(target, lang);
    const ch = e.target.closest('[data-ch]'); if (ch) { const s = inp.selectionStart ?? inp.value.length; inp.value = inp.value.slice(0, s) + ch.dataset.ch + inp.value.slice(inp.selectionEnd ?? s); inp.focus(); inp.setSelectionRange(s + 1, s + 1); }
    if (e.target.closest('[data-check]')) check();
    if (e.target.closest('[data-hint]')) { shown = Math.min(target.length, Math.max(shown, commonPrefix(tidy(inp.value), target)) + 1); inp.value = target.slice(0, shown); inp.focus(); paint(); }
    if (e.target.closest('[data-close]')) closePanels();
  });
  inp.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') check(); });
}
function commonPrefix(a, b) { let i = 0; while (i < a.length && i < b.length && a[i] === b[i]) i++; return i; }

/** The language after `l` on the card's language chip (the four of the rail, in order). */
export const nextLang = l => RAIL[(RAIL.indexOf(l) + 1) % RAIL.length];
export { cap };

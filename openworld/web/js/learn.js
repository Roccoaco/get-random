/* ============ The learning layer: labels, voice, stations, riddles, directions, sketches, journal ============ */
'use strict';
const LEARN = (() => {
  let S; const $ = id => document.getElementById(id), V3 = THREE.Vector3;
  const t = k => (UI[S.ui] || UI.en)[k];
  const norm = s => (s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[’']/g, "'").replace(/^(il|lo|la|l'|i|gli|le|les|el|los|las|der|die|das|un|una|une)\s?/, '').replace(/[^a-zß ]/g, '').trim();

  /* ---------- progress, kept in this browser only ---------- */
  const KEY = 'openworld.progress.v1';
  const P = Object.assign({words: {}, stations: {}, sketches: [], riddles: 0, visited: {}, notes: {}}, JSON.parse(localStorage.getItem(KEY) || '{}'));
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(P)) } catch (e) { P.sketches.shift(); try { localStorage.setItem(KEY, JSON.stringify(P)) } catch (e2) {} } };

  /* ---------- voice: the browser's speech synthesis and recognition, in the city's own variety ---------- */
  let voices = []; const loadVoices = () => { voices = speechSynthesis.getVoices() }; if ('speechSynthesis' in window) { loadVoices(); speechSynthesis.onvoiceschanged = loadVoices }
  function voice() { const want = S.city.lang === S.lang ? S.city.voice : LOCALE[S.lang]; return voices.find(v => v.lang === want) || voices.find(v => v.lang.replace('_', '-').startsWith(S.lang)) || null }
  function speak(text, rate = .92) {
    if (!('speechSynthesis' in window) || !text) return; speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text);
    const v = voice(); if (v) u.voice = v; u.lang = v ? v.lang : (S.city.lang === S.lang ? S.city.voice : LOCALE[S.lang]); u.rate = rate; speechSynthesis.speak(u);
  }
  function listen(expected, done) {
    const R = window.SpeechRecognition || window.webkitSpeechRecognition; if (!R) { toast(t('noMic')); return typed(expected, done) }
    const r = new R(); r.lang = S.city.lang === S.lang ? S.city.voice : LOCALE[S.lang]; r.maxAlternatives = 5; toast('🎙 …');
    r.onresult = e => { const alts = [...e.results[0]].map(a => a.transcript), ok = alts.some(a => norm(a).includes(norm(expected)) || norm(expected).includes(norm(a)) && norm(a).length > 2);
      toast(`${t('heard')}: “${alts[0]}” · ${ok ? t('correct') : t('again')}`); if (!ok) speak(expected, .75); done && done(ok) };
    r.onerror = () => typed(expected, done); try { r.start() } catch (e) { typed(expected, done) }
  }
  function typed(expected, done) {   // without a microphone: type the word instead
    const ans = prompt(`${t('say')}: …`, ''); if (ans == null) return; const ok = norm(ans) === norm(expected); toast(ok ? t('correct') : `${t('again')} (${expected})`); if (!ok) speak(expected, .75); done && done(ok);
  }

  /* ---------- labels: what you look at tells you its name ---------- */
  let current = null, shownAt = 0; const spokenAt = {};
  function look(dt) {
    const cam = S.camera, f = new V3(0, 0, -1).applyQuaternion(cam.quaternion), p = cam.position; let best = null, bs = 1e9;
    for (const th of S.things) {
      const pos = typeof th.pos === 'function' ? th.pos() : th.pos; if (!pos) continue;
      const dx = pos.x - p.x, dy = pos.y - p.y, dz = pos.z - p.z, d = Math.hypot(dx, dy, dz); if (d > 14 + th.r * 2 || d < .2) continue;
      const cos = (dx * f.x + dy * f.y + dz * f.z) / d; if (cos < .8) continue;
      const ang = Math.acos(Math.min(1, cos)), lim = Math.atan(th.r / d) + .05; if (ang > lim) continue;
      const lex = S.data.lexicon[th.word]; if (!lex || (S.cats.size && !S.cats.has(lex.cat))) continue;
      const score = ang / lim + d / 30; if (score < bs) { bs = score; best = {th, pos, d} }
    }
    if (best && best.d > 3) { const near = best.pos.clone().sub(p).setLength(Math.max(.5, best.d - best.th.r - .3)).add(p); if (!S.world.los(p, near)) best = null }   // stop short of the thing's own collider
    if (best) { if (!current || current.th !== best.th) { current = best; showLabel(best) } else current.pos = best.pos; shownAt = performance.now() }
    else if (current && performance.now() - shownAt > 1800) { current = null; $('label').classList.remove('on') }
    if (current) place($('label'), current.pos, 1.0);
  }
  function showLabel(b) {
    const w = S.data.lexicon[b.th.word][S.lang], el = $('label'), lex = S.data.lexicon[b.th.word], g = gender(w);
    el.querySelector('.w').textContent = w; el.querySelector('.c').textContent = `${lex.cat} · ${({py: 'Python', '3js': 'Three.js', bl: 'Blender', mc: 'Motion Canvas'})[b.th.src]}`;
    el.querySelector('.k').textContent = P.words[S.lang + ':' + b.th.word] ? '★ ' + t('kept') : t('collect') + ' · R ' + t('say');
    el.dataset.g = g; el.classList.toggle('brush', S.flourishZones.has(b.th.zone)); el.classList.remove('on'); void el.offsetWidth; el.classList.add('on');
    const now = performance.now(); if (S.autoSpeak && (!spokenAt[b.th.word] || now - spokenAt[b.th.word] > 20000)) { spokenAt[b.th.word] = now; speak(w) }
  }
  const gender = w => /^(il|lo|l'|le |der|el |los)/i.test(w) ? 'm' : /^(la|una|die|las|une)/i.test(w) ? 'f' : /^(das)/i.test(w) ? 'n' : '';
  function place(el, pos, lift) { const v = pos.clone(); v.y += lift; v.project(S.camera); if (v.z > 1) { el.style.opacity = 0; return } el.style.opacity = ''; el.style.transform = `translate(${(v.x * .5 + .5) * innerWidth}px, ${(-v.y * .5 + .5) * innerHeight}px) translate(-50%, -100%)` }

  /* ---------- the use key: keep a word, open a station, start or answer a riddle ---------- */
  function use() {
    const p = S.walker.pos;
    const st = S.stations.find(s => Math.hypot(s.pos.x - p.x, s.pos.z - p.z) < 3.2 && themeOn(s.u.theme)); if (st) return openStation(st);
    const rd = S.riddles.find(r => !r.solved && Math.hypot(r.pos.x - p.x, r.pos.z - p.z) < 2.6); if (rd && (!riddle || riddle.r !== rd)) return startRiddle(rd);
    if (riddle && current && riddle.mode !== 'say') { if (current.th.word === riddle.word) return solveRiddle(); toast(t('wrong')); speak(riddle.text); return }
    if (current) { const k = S.lang + ':' + current.th.word; if (!P.words[k]) { P.words[k] = {word: current.th.word, at: Date.now(), zone: current.th.zone}; save(); toast('★ ' + S.data.lexicon[current.th.word][S.lang] + ' · ' + t('kept')); showLabel(current) } else speak(S.data.lexicon[current.th.word][S.lang]) }
  }
  function sayIt() {
    if (riddle && riddle.mode === 'say') return listen(riddle.text, ok => ok && solveRiddle());
    if (current) listen(S.data.lexicon[current.th.word][S.lang]);
  }

  /* ---------- riddles ---------- */
  let riddle = null, marker = null;
  function startRiddle(r) {
    const words = [...new Set(S.things.filter(th => th.zone === r.z.id && S.data.lexicon[th.word] && (!S.cats.size || S.cats.has(S.data.lexicon[th.word].cat))).map(th => th.word))];
    if (!words.length) return; const w = words[Math.floor(Math.random() * words.length)], text = S.data.lexicon[w][S.lang];
    riddle = {r, word: w, text, mode: r.u.kind}; const box = $('riddle');
    box.querySelector('h3').textContent = t('riddle')[riddle.mode]; box.querySelector('.hint').textContent = t('riddleHint')[riddle.mode];
    box.querySelector('.word').textContent = riddle.mode === 'find' ? text : riddle.mode === 'listen' ? '🔊 …' : '👁 …'; box.hidden = false;
    if (riddle.mode === 'listen') speak(text);
    if (riddle.mode === 'say') { const th = S.things.find(x => x.word === w && x.zone === r.z.id); if (th) { marker = new THREE.Mesh(new THREE.ConeGeometry(.35, .8, 4), new THREE.MeshBasicMaterial({color: 0xf2c230})); marker.rotation.x = Math.PI; S.scene.add(marker); riddle.th = th } }
  }
  function solveRiddle() {
    toast('✓ ' + t('solved') + ' · ' + riddle.text); speak(riddle.text); riddle.r.solved = true; riddle.r.s.material.opacity = .25; P.riddles++; save();
    if (marker) { S.scene.remove(marker); marker = null } riddle = null; $('riddle').hidden = true; journalCount();
  }

  /* ---------- stations: a workbook page, met in the place it is about ---------- */
  const themeOn = th => !S.themes.size || S.themes.has(th);
  function openStation(st) {
    const un = S.cur(st.u.theme); if (!un) return; document.exitPointerLock && document.exitPointerLock(); S.paused = true;
    const el = $('station'), sec = un.sections, id = `${S.lang}:${un.id}`;
    const parts = {
      read: () => block(t('read'), (sec.read || []).filter(l => !/\?$/.test(l.trim())).map(l => `<p>${esc(l)}</p>`).join('') + speakBtn((sec.read || []).filter(l => !/\?$/.test(l.trim())).join(' '))),
      question: () => { const q = (sec.read || []).find(l => /\?$/.test(l.trim())); return q ? block(t('question'), `<p><b>${esc(q)}</b></p>${speakBtn(q)}<details><summary>${t('show')}</summary><p>${esc(un.answer ? un.answer.comprehension : '')}</p></details>`) : '' },
      practice: () => block(t('practice'), cloze(sec.practice || [], un.answer ? un.answer.language : '')),
      task: () => block(t('task'), (sec.task || []).map(l => `<p>${esc(l)}</p>`).join('') + `<textarea placeholder="${t('write')}" data-note="${id}">${esc(P.notes[id] || '')}</textarea><button data-act="sketch">✎ ${t('sketch')}</button>`),
      extra: () => sec.culture ? block(t('culture'), sec.culture.map(l => `<p>${esc(l)}</p>`).join('')) : sec.review ? block(t('review'), sec.review.map(l => `<p>${esc(l)}</p>`).join('')) : '',
    };
    const order = {vocab: ['read', 'question', 'practice', 'task', 'extra'], grammar: ['practice', 'read', 'question', 'task', 'extra'], culture: ['extra', 'read', 'question', 'practice', 'task'], reading: ['read', 'question', 'extra', 'practice', 'task']}[S.focus] || ['read', 'question', 'practice', 'task', 'extra'];
    el.querySelector('.body').innerHTML = `<p class="eyebrow">${esc(un.school)} · ${esc(un.cefr)} · ${String(un.theme).padStart(2, '0')} · ${esc(st.z.name[S.lang])}</p><h2>${esc(un.title)}</h2><p class="sub">${esc(un.theme_name)}</p>` +
      `<div class="words">${un.words.map(w => `<button data-say="${esc(w)}">${esc(w)}</button>`).join('')}</div>` + order.map(k => parts[k]()).join('');
    el.hidden = false; P.stations[id] = true; save(); journalCount();
    el.querySelectorAll('[data-say]').forEach(b => b.onclick = () => speak(b.dataset.say, b.dataset.rate ? +b.dataset.rate : .92));
    el.querySelectorAll('textarea[data-note]').forEach(a => a.oninput = () => { P.notes[a.dataset.note] = a.value; save() });
    el.querySelectorAll('[data-opt]').forEach(b => b.onclick = () => { const ok = b.dataset.ok === '1'; b.classList.add(ok ? 'yes' : 'no'); toast(ok ? t('right') : t('wrong')); if (ok) speak(b.closest('.cloze').dataset.full) });
    el.querySelector('[data-act="sketch"]') && (el.querySelector('[data-act="sketch"]').onclick = () => openSketch((sec.task || [])[0] || un.title));
  }
  function cloze(lines, answer) {
    const ans = (answer || '').split(';').map(s => norm(s)), G = /\(([^()]+?\s\/\s[^()]+?)\)/g;
    const pick = (opts, want) => opts.find(o => norm(o) === want) || opts.find(o => want && (want.includes(norm(o)) || norm(o).includes(want))) || null;
    const buttons = (opts, right) => `<span class="opts">${opts.map(o => `<button data-opt data-ok="${o === right ? 1 : 0}">${esc(o)}</button>`).join('')}</span>`;
    return lines.map(line => {
      const groups = [...line.matchAll(G)];
      if (!groups.length) return `<p>${esc(line)}</p><details><summary>${t('show')}</summary><p>${esc(answer)}</p></details>`;
      const opts = groups.map(g => g[1].split(' / ').map(s => s.trim())), rights = opts.map((o, i) => pick(o, ans[i] ?? ans[0]));
      if (line.includes('___')) {   // "Je m’___ Ana. (appelle / appelles)": a blank, then the choices
        const stem = line.replace(G, '').trim(), full = stem.replace('___', rights[0] || '___');
        return `<p class="cloze" data-full="${esc(full)}">${esc(stem)} ${buttons(opts[0], rights[0])}</p>`;
      }
      let i = 0; const full = line.replace(G, () => rights[i++] || '…'); i = 0;   // "Io (mi / ti) chiamo Ana.": the choice sits in the sentence
      const html = esc(line).replace(G, () => { const k = i++; return buttons(opts[k], rights[k]) });
      return `<p class="cloze" data-full="${esc(full)}">${html}</p>`;
    }).join('');
  }
  const block = (h, inner) => `<section><h3>${h}</h3>${inner}</section>`;
  const speakBtn = text => `<p class="say"><button data-say="${esc(text)}">🔊 ${t('listen')}</button><button data-say="${esc(text)}" data-rate=".65">🐢 ${t('slow')}</button></p>`;
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'})[c]);

  /* ---------- directions: the next place to find, said the way the language says it ---------- */
  let quest = null, lastTurn = '', turnAt = 0;
  function nextQuest() {
    const here = S.zoneId, cands = S.data.zones.filter(z => z.id !== here && z.id !== 'fiume' && (!S.themes.size || z.themes.some(th => S.themes.has(th))) && (S.zonesOn.size === 0 || S.zonesOn.has(z.id)));
    const fresh = cands.filter(z => !P.visited[z.id]); const pool = fresh.length ? fresh : cands; quest = pool[Math.floor(Math.random() * pool.length)] || null; lastTurn = '';
  }
  function questTick() {
    if (!quest) nextQuest(); if (!quest) return; const W = WORLD[S.lang], p = S.walker.pos, tgt = quest.door || quest.center, dx = tgt[0] - p.x, dz = tgt[1] - p.z, d = Math.hypot(dx, dz);
    if (S.zoneId === quest.id) { P.visited[quest.id] = true; save(); toast('✓ ' + W.here(quest.name[S.lang])); speak(W.here(quest.name[S.lang])); nextQuest(); return }
    const bearing = (Math.atan2(dx, -dz) * 180 / Math.PI + 360) % 360, dir = W.dirs[Math.round(bearing / 45) % 8];
    const rel = ((bearing - S.walker.heading()) + 540) % 360 - 180, turn = Math.abs(rel) < 30 ? 'ahead' : Math.abs(rel) > 150 ? 'back' : rel < 0 ? 'left' : 'right';
    const m = Math.round(d / 10) * 10; $('quest').innerHTML = `<small>${t('next')}</small><b>${esc(W.go(quest.name[S.lang], dir, m))}</b><i>${esc(W.turn[turn])}</i>`;
    $('arrow').style.transform = `rotate(${rel}deg)`;
    if (turn !== lastTurn && performance.now() - turnAt > 6000 && S.speakDirections) { lastTurn = turn; turnAt = performance.now(); speak(W.turn[turn]) }
  }

  /* ---------- sketch: draw what you see, with the world faded behind the paper ---------- */
  let drawing = false, last = null;
  function openSketch(promptText) {
    document.exitPointerLock && document.exitPointerLock(); S.paused = true; const el = $('sketch'), c = el.querySelector('canvas'), x = c.getContext('2d');
    el.querySelector('.prompt').textContent = (promptText || (current ? `${t('draw')}: ${S.data.lexicon[current.th.word][S.lang]}` : t('draw')));
    x.fillStyle = 'rgba(255,253,246,.0)'; x.clearRect(0, 0, c.width, c.height); el.hidden = false; document.body.classList.add('sketching');
    c.onpointerdown = e => { drawing = true; last = pt(c, e); c.setPointerCapture(e.pointerId) };
    c.onpointermove = e => { if (!drawing) return; const p = pt(c, e); x.strokeStyle = el.querySelector('input[type=color]').value; x.lineWidth = +el.querySelector('input[type=range]').value; x.lineCap = 'round'; x.beginPath(); x.moveTo(last.x, last.y); x.lineTo(p.x, p.y); x.stroke(); last = p };
    c.onpointerup = () => { drawing = false };
    el.querySelector('[data-act=clear]').onclick = () => x.clearRect(0, 0, c.width, c.height);
    el.querySelector('[data-act=save]').onclick = () => { const o = document.createElement('canvas'); o.width = 320; o.height = 240; const ox = o.getContext('2d'); ox.fillStyle = '#fffdf6'; ox.fillRect(0, 0, 320, 240); ox.drawImage(c, 0, 0, 320, 240);
      P.sketches.push({img: o.toDataURL('image/jpeg', .7), prompt: el.querySelector('.prompt').textContent, zone: S.zoneId, at: Date.now()}); if (P.sketches.length > 24) P.sketches.shift(); save(); toast(t('saved')); journalCount() };
  }
  const pt = (c, e) => { const r = c.getBoundingClientRect(); return {x: (e.clientX - r.left) * c.width / r.width, y: (e.clientY - r.top) * c.height / r.height} };

  /* ---------- journal ---------- */
  function openJournal() {
    document.exitPointerLock && document.exitPointerLock(); S.paused = true; const el = $('journal'), L = S.lang;
    const words = Object.entries(P.words).filter(([k]) => k.startsWith(L + ':')).map(([, v]) => v);
    el.querySelector('.body').innerHTML = `<h2>${t('journal')}</h2><p class="sub">${words.length} ${t('words')} · ${Object.keys(P.stations).filter(k => k.startsWith(L)).length} ${t('done')} · ${P.riddles} ${t('riddlesLeft')} · ${P.sketches.length} ${t('sketches')}</p>` +
      `<h3>${t('words')}</h3><div class="words">${words.map(v => `<button data-say="${esc(S.data.lexicon[v.word][L])}">${esc(S.data.lexicon[v.word][L])}</button>`).join('') || `<p>${t('none2')}</p>`}</div>` +
      `<h3>${t('sketches')}</h3><div class="sketches">${P.sketches.map(s => `<figure><img src="${s.img}" alt=""><figcaption>${esc(s.prompt)}</figcaption></figure>`).join('') || `<p>${t('none2')}</p>`}</div>`;
    el.hidden = false; el.querySelectorAll('[data-say]').forEach(b => b.onclick = () => speak(b.dataset.say));
  }
  function journalCount() { $('jcount').textContent = Object.keys(P.words).filter(k => k.startsWith(S.lang + ':')).length }

  /* ---------- small things ---------- */
  let toastT = 0; function toast(msg) { const el = $('toast'); el.textContent = msg; el.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('on'), 2600) }
  function tick(dt, time) {
    look(dt); questTick();
    if (marker && riddle && riddle.th) { const pos = typeof riddle.th.pos === 'function' ? riddle.th.pos() : riddle.th.pos; marker.position.set(pos.x, pos.y + 1.2 + Math.sin(time * 4) * .15, pos.z); marker.rotation.y = time * 2 }
  }
  function init(ctx) { S = ctx; journalCount() }
  return {init, tick, use, sayIt, openSketch, openJournal, speak, toast, nextQuest, progress: P, save, get current() { return current }};
})();

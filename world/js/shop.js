// The clothes shop and the beauty salon: points earned on missions buy a new look, and every item,
// colour, hairstyle and eye or skin tone is a word to learn (data/shop.json, made by tools/shop.py).
//   Try on for free: the preview changes and the sentence is said ("Vorrei la maglietta rossa, per favore.")
//   Buy: read three sentences and pick the one that matches what you chose; then the points are spent,
//   the item goes into your wardrobe and your character wears it. What you own can be worn again for free.
//   Words you have met are counted per language ("Words 12/52").
import { S, W, save, speak, esc, toast } from './state.js';
import { openPanel } from './activities.js';
import { fill } from './ui.js';
import * as AV from './avatar.js';
import { render } from './thumbs.js';
import * as THREE from '../vendor/three.bundle.js';

let D = null, api;
export async function init(a) {
  api = a;
  D = await fetch(`${W.base}data/shop.json`).then(r => r.json()).catch(() => null);
  S.look ||= JSON.parse(JSON.stringify(AV.DEFAULT_LOOK));
  S.wardrobe ||= {}; S.looks ||= {}; S.shopWords ||= {};
  const d = AV.DEFAULT_LOOK;
  for (const k of ['top', 'bottom', 'shoes']) S.wardrobe[`${d[k].id}:${d[k].c}`] = 1;   // what you start in
  for (const k of ['skin', 'eyes', 'hairColor', 'hairStyle']) S.looks[`${k}:${S.look[k]}`] = 1;
}
export const ready = () => !!D;
const L = o => (o ? o[S.lang] || o.en : '');
const frame = (f, x) => L(D.frames[f]).replace('{x}', x);
const cap = t => t.charAt(0).toUpperCase() + t.slice(1);
const totalWords = () => D.clothes.length + Object.keys(D.colors).length + Object.values(D.beauty).reduce((n, b) => n + b.opts.length, 0);
const met = () => Object.keys(S.shopWords[S.lang] || {}).length;
function meet(...keys) { const m = (S.shopWords[S.lang] ||= {}); let n = 0; for (const k of keys) if (!m[k]) { m[k] = 1; n++; } if (n) save(); }

// ------------------------------------------------------------------------------------- pictures
function avatarPic(look, { size = 220, yaw = 0.35, part = null } = {}) {
  const cv = render(() => {
    const g = new THREE.Group(); AV.build(g, look, { withPack: false });
    if (part === 'head') g.children.slice().forEach(m => { const y = new THREE.Box3().setFromObject(m).max.y; if (y < 1.38) g.remove(m); });
    if (part === 'feet') g.children.slice().forEach(m => { const y = new THREE.Box3().setFromObject(m).min.y; if (y > 0.3) g.remove(m); });
    if (part === 'legs') g.children.slice().forEach(m => { const b = new THREE.Box3().setFromObject(m); if (b.min.y > 0.75 || b.max.y < 0.12) g.remove(m); });
    if (part === 'top') g.children.slice().forEach(m => { const b = new THREE.Box3().setFromObject(m); if (b.max.y < 0.7 || b.min.y > 1.46) g.remove(m); });
    return g;
  }, { size, yaw, pitch: part === 'head' ? 0.1 : 0.18 });
  return cv.toDataURL();
}
const partOf = slot => ({ top: 'top', bottom: 'legs', shoes: 'feet', head: 'head', face: 'head' }[slot]);
const picCache = new Map();
function itemPic(it, c) {
  const k = `${it.id}:${c}:${S.look.skin}:${S.look.hairColor}:${S.look.hairStyle}`;
  if (!picCache.has(k)) {
    const look = { ...S.look, [it.slot]: { id: it.id, c } };
    if (it.id === 'dress') look.bottom = null;
    if (it.slot === 'face') look.head = null;
    picCache.set(k, avatarPic(look, { size: 120, yaw: it.slot === 'face' || it.slot === 'head' ? 0.5 : 0.4, part: partOf(it.slot) }));
  }
  return picCache.get(k);
}
function lookPic(kind, id) {
  const k = `${kind}:${id}:${S.look.skin}:${S.look.hairColor}:${S.look.hairStyle}:${S.look.eyes}`;
  if (!picCache.has(k)) picCache.set(k, avatarPic({ ...S.look, [kind]: id, head: null, face: kind === 'eyes' ? null : S.look.face }, { size: 120, yaw: kind === 'hairStyle' ? 0.9 : 0.2, part: 'head' }));
  return picCache.get(k);
}

// ----------------------------------------------------------------------------------------- panel
let st = null;        // { kind: 'shop'|'salon', tab, trial: {...look}, choice: {type, ...}, yaw }
export function open(kind = 'shop') {
  if (!D) { toast('The shop is still opening. Try again in a moment.'); return; }
  st = { kind, tab: kind === 'shop' ? 'top' : 'hairColor', trial: JSON.parse(JSON.stringify(S.look)), choice: null, yaw: 0.35 };
  const name = cap(L(D.places[kind]));
  const b = openPanel(`<i data-ic="${kind === 'shop' ? 'shirt' : 'sparkle'}"></i> ${esc(name)} <small class="pts"></small>`, `
    <div class="shop ${kind}">
      <aside class="fit">
        <div class="mirror"><img alt="Your character"><div class="turn2"><button class="ib" data-yaw="-1" aria-label="Turn left"><i data-ic="left"></i></button><button class="ib" data-yaw="1" aria-label="Turn right"><i data-ic="right"></i></button></div></div>
        <p class="say"><span></span> <button class="ib sm" data-sayit aria-label="Listen"><i data-ic="speaker"></i></button></p>
        <div class="buybar"></div>
        <p class="words"></p>
      </aside>
      <section class="rack">
        <p class="bub npc"><b>${kind === 'shop' ? 'Marta' : 'Luca'}</b> ${esc(L(D.lines[kind === 'shop' ? 'helloShop' : 'helloSalon']))} <button class="ib sm" data-rep aria-label="Listen again"><i data-ic="speaker"></i></button></p>
        <nav class="tabs" role="tablist"></nav>
        <div class="grid"></div>
      </section>
    </div>`, true);
  speak(L(D.lines[kind === 'shop' ? 'helloShop' : 'helloSalon']));
  b.addEventListener('click', onClick);
  draw(b);
}
function tabs() {
  if (st.kind === 'shop') return [...Object.keys(D.slots).map(k => [k, L(D.slots[k])]), ['mine', { en: 'My wardrobe', it: 'Il mio armadio', fr: 'Ma garde-robe', de: 'Mein Kleiderschrank' }[S.lang] || 'My wardrobe']];
  return Object.keys(D.beauty).map(k => [k, L(D.beauty[k].title)]);
}
function draw(b) {
  const p = document.querySelector('#panel');
  p.querySelector('.pts').textContent = `${S.points} points`;
  b.querySelector('.tabs').innerHTML = tabs().map(([k, t]) => `<button role="tab" data-tab="${k}" aria-selected="${st.tab === k}" class="${st.tab === k ? 'on' : ''}">${esc(t)}</button>`).join('');
  b.querySelector('.grid').innerHTML = st.kind === 'shop' ? clothesGrid() : beautyGrid();
  drawFit(b);
  fill(b);
}
function clothesGrid() {
  if (st.tab === 'mine') {
    const own = Object.keys(S.wardrobe).map(k => { const [id, c] = k.split(':'); return { it: D.clothes.find(x => x.id === id), c }; }).filter(o => o.it);
    const worn = o => S.look[o.it.slot]?.id === o.it.id && S.look[o.it.slot]?.c === o.c;
    const off = ['head', 'face'].filter(s => S.look[s]).map(s => `<button class="take" data-off="${s}">${esc({ en: 'Take off', it: 'Togli', fr: 'Enlève', de: 'Ausziehen' }[S.lang])}: ${esc(L(D.clothes.find(x => x.id === S.look[s].id).with[S.look[s].c]))}</button>`).join('');
    return `${off ? `<div class="offs">${off}</div>` : ''}${own.map(o => `<button class="card own ${worn(o) ? 'on' : ''}" data-wear="${o.it.id}:${o.c}"><img src="${itemPic(o.it, o.c)}" alt=""><span>${esc(L(o.it.with[o.c]))}</span>${worn(o) ? '<em>✓</em>' : ''}</button>`).join('')}`;
  }
  return D.clothes.filter(it => it.slot === st.tab).map(it => {
    const sel = st.choice?.type === 'item' && st.choice.id === it.id ? st.choice.c : (st.trial[it.slot]?.id === it.id ? st.trial[it.slot].c : it.colors[0]);
    return `<article class="card item ${st.choice?.id === it.id ? 'on' : ''}" data-item="${it.id}">
      <button class="pic" data-try="${it.id}:${sel}" aria-label="Try on"><img src="${itemPic(it, sel)}" alt=""></button>
      <h4>${esc(L(it.name))} <button class="ib sm" data-say="${esc(L(it.name))}" data-key="c:${it.id}" aria-label="Listen"><i data-ic="speaker"></i></button></h4>
      <div class="sw">${it.colors.map(c => `<button class="dot ${c === sel ? 'on' : ''}" data-try="${it.id}:${c}" style="--sw:${AV.COLORS[c]}" title="${esc(L(D.colors[c]))}" aria-label="${esc(L(D.colors[c]))}"></button>`).join('')}</div>
      <p class="price">${it.p} points${S.wardrobe[`${it.id}:${sel}`] ? ' · <b>✓</b>' : ''}</p>
    </article>`;
  }).join('');
}
function beautyGrid() {
  const cat = D.beauty[st.tab];
  return cat.opts.map(o => {
    const on = st.trial[st.tab] === o.id, own = S.looks[`${st.tab}:${o.id}`];
    const pic = st.tab === 'skin' ? `<span class="skin" style="--sw:${AV.SKIN[o.id]}"></span>` : `<img src="${lookPic(st.tab, o.id)}" alt="">`;
    return `<article class="card look ${on ? 'on' : ''}"><button class="pic" data-look="${o.id}" aria-label="Try">${pic}</button>
      <h4>${esc(L(o.name))} <button class="ib sm" data-say="${esc(L(o.name))}" data-key="b:${st.tab}:${o.id}" aria-label="Listen"><i data-ic="speaker"></i></button></h4>
      <p class="price">${own ? '✓' : `${cat.p} points`}</p></article>`;
  }).join('');
}
function sentence() {
  const ch = st.choice;
  if (!ch) return st.kind === 'shop' ? frame('wear', L(D.clothes.find(x => x.id === S.look.top.id).with[S.look.top.c])) : frame('have', L(D.beauty.hairColor.opts.find(o => o.id === S.look.hairColor).name));
  if (ch.type === 'item') return frame('buy', L(D.clothes.find(x => x.id === ch.id).with[ch.c]));
  return frame('have', L(D.beauty[ch.kind].opts.find(o => o.id === ch.id).name));
}
function costOf(ch) { return ch.type === 'item' ? D.clothes.find(x => x.id === ch.id).p : D.beauty[ch.kind].p; }
function owned(ch) { return ch.type === 'item' ? !!S.wardrobe[`${ch.id}:${ch.c}`] : !!S.looks[`${ch.kind}:${ch.id}`]; }
function drawFit(b) {
  b.querySelector('.mirror img').src = avatarPic(st.trial, { size: 260, yaw: st.yaw });
  b.querySelector('.say span').textContent = sentence();
  const w = { en: 'Words', it: 'Parole', fr: 'Mots', de: 'Wörter' }[S.lang] || 'Words';
  b.querySelector('.words').innerHTML = `${esc(w)} <b>${met()}/${totalWords()}</b>`;
  const ch = st.choice, bar = b.querySelector('.buybar');
  if (!ch) { bar.innerHTML = ''; return; }
  const t = { buy: { en: 'Buy', it: 'Compra', fr: 'Acheter', de: 'Kaufen' }, wear: { en: 'Wear it', it: 'Indossa', fr: 'Porter', de: 'Anziehen' }, keep: { en: 'Keep this look', it: 'Tieni', fr: 'Garder', de: 'Behalten' }, back: { en: 'Put it back', it: 'Rimetti a posto', fr: 'Reposer', de: 'Zurücklegen' } };
  bar.innerHTML = owned(ch)
    ? `<button class="primary" data-apply>${esc(L(ch.type === 'item' ? t.wear : t.keep))}</button><button data-cancel>${esc(L(t.back))}</button>`
    : `<button class="primary" data-buy ${S.points < costOf(ch) ? 'aria-disabled="true"' : ''}>${esc(L(t.buy))} · ${costOf(ch)} points</button><button data-cancel>${esc(L(t.back))}</button>`;
  fill(bar);
}
function tryOn(b, ch) {
  st.choice = ch;
  st.trial = JSON.parse(JSON.stringify(S.look));
  if (ch.type === 'item') {
    const it = D.clothes.find(x => x.id === ch.id);
    st.trial[it.slot] = { id: ch.id, c: ch.c };
    if (ch.id === 'dress') st.trial.bottom = null;
    else if (it.slot === 'bottom' && st.trial.top.id === 'dress') st.trial.top = { id: 'tshirt', c: 'white' };
    meet(`c:${ch.id}`, `col:${ch.c}`);
  } else { st.trial[ch.kind] = ch.id; meet(`b:${ch.kind}:${ch.id}`); }
  draw(b);
  speak(sentence());
}
function apply(b) {
  S.look = JSON.parse(JSON.stringify(st.trial)); save(); api.applyLook?.();
  st.choice = null; picCache.clear(); draw(b);
}
/** Before buying: pick the sentence that matches your choice, from three. */
function check(b) {
  const ch = st.choice, right = sentence();
  let wrong;
  if (ch.type === 'item') {
    const it = D.clothes.find(x => x.id === ch.id);
    const other = D.clothes.filter(x => x.slot === it.slot && x.id !== it.id && x.colors.includes(ch.c));
    const c2 = it.colors.filter(c => c !== ch.c);
    wrong = [frame('buy', L(it.with[c2[(Math.random() * c2.length) | 0]])),
      other.length ? frame('buy', L(other[(Math.random() * other.length) | 0].with[ch.c])) : frame('buy', L(it.with[c2[(c2.length / 2) | 0]]))];
  } else {
    const os = D.beauty[ch.kind].opts.filter(o => o.id !== ch.id).sort(() => Math.random() - 0.5);
    wrong = os.slice(0, 2).map(o => frame('have', L(o.name)));
  }
  const opts = [...new Set([right, ...wrong])].sort(() => Math.random() - 0.5);
  const bar = b.querySelector('.buybar');
  const q = { en: 'Which sentence matches your choice?', it: 'Quale frase corrisponde alla tua scelta?', fr: 'Quelle phrase correspond à ton choix ?', de: 'Welcher Satz passt zu deiner Wahl?' };
  bar.innerHTML = `<p class="q">${esc(L(q))}</p>${opts.map(o => `<button class="opt" data-ans="${o === right ? 1 : 0}">${esc(o)}</button>`).join('')}`;
}
function bought(b) {
  const ch = st.choice;
  S.points -= costOf(ch);
  if (ch.type === 'item') S.wardrobe[`${ch.id}:${ch.c}`] = 1; else S.looks[`${ch.kind}:${ch.id}`] = 1;
  speak(L(D.lines.here));
  b.querySelector('.rack .bub').innerHTML = `<b>${st.kind === 'shop' ? 'Marta' : 'Luca'}</b> ${esc(L(D.lines.here))}`;
  apply(b);
}
function onClick(e) {
  const b = e.currentTarget, t = e.target;
  const q = s => t.closest(s);
  if (q('[data-tab]')) { st.tab = q('[data-tab]').dataset.tab; draw(b); return; }
  if (q('[data-yaw]')) { st.yaw += +q('[data-yaw]').dataset.yaw * 0.8; b.querySelector('.mirror img').src = avatarPic(st.trial, { size: 260, yaw: st.yaw }); return; }
  if (q('[data-say]')) { const s = q('[data-say]'); speak(s.dataset.say); meet(s.dataset.key); drawFit(b); return; }
  if (q('[data-sayit]')) { speak(b.querySelector('.say span').textContent); return; }
  if (q('[data-rep]')) { speak(L(D.lines[st.kind === 'shop' ? 'helloShop' : 'helloSalon'])); return; }
  if (q('[data-try]')) { const [id, c] = q('[data-try]').dataset.try.split(':'); tryOn(b, { type: 'item', id, c }); return; }
  if (q('[data-look]')) { tryOn(b, { type: 'look', kind: st.tab, id: q('[data-look]').dataset.look }); return; }
  if (q('[data-wear]')) { const [id, c] = q('[data-wear]').dataset.wear.split(':'); tryOn(b, { type: 'item', id, c }); apply(b); return; }
  if (q('[data-off]')) { S.look[q('[data-off]').dataset.off] = null; st.trial = JSON.parse(JSON.stringify(S.look)); save(); api.applyLook?.(); draw(b); return; }
  if (q('[data-cancel]')) { st.choice = null; st.trial = JSON.parse(JSON.stringify(S.look)); draw(b); return; }
  if (q('[data-apply]')) { apply(b); return; }
  if (q('[data-buy]')) {
    if (S.points < costOf(st.choice)) {
      const line = L(D.lines.noPoints); speak(line);
      b.querySelector('.rack .bub').innerHTML = `<b>${st.kind === 'shop' ? 'Marta' : 'Luca'}</b> ${esc(line)}`;
      toast(`You need ${costOf(st.choice) - S.points} more points: complete missions, open chests, order a meal at the trattoria.`);
      return;
    }
    check(b); return;
  }
  if (q('[data-ans]')) {
    const o = q('[data-ans]');
    if (o.dataset.ans === '1') bought(b);
    else { o.classList.add('no'); o.disabled = true; }
  }
}

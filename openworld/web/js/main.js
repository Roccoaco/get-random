/* ============ Boot: settings, the start screen, the renderer, the walking body and the frame loop ============ */
'use strict';
(async function () {
  const $ = id => document.getElementById(id);
  const KEY = 'openworld.settings.v1', q = new URLSearchParams(location.search);
  const D0 = {city: 'milano', lang: 'it', level: 0, focus: 'vocab', themes: [], cats: [], zones: [], ui: 'en', autoSpeak: true, painterView: true, speakDirections: false};
  const cfg = Object.assign({}, D0, JSON.parse(localStorage.getItem(KEY) || '{}'));
  for (const k of ['city', 'lang', 'focus', 'ui']) if (q.get(k)) cfg[k] = q.get(k); if (q.get('level')) cfg.level = +q.get('level');
  const saveCfg = () => localStorage.setItem(KEY, JSON.stringify(cfg));

  const base = '../data/';
  const [world, cur] = await Promise.all([fetch(base + 'world.json').then(r => r.json()), fetch(base + 'curriculum.json').then(r => r.json())]);
  const uiLang = () => cfg.ui === 'target' ? cfg.lang : 'en', T = k => UI[uiLang()][k];

  /* ---------- the start screen, also the settings panel ---------- */
  function setup(first) {
    const el = $('setup'), langs = ['it', 'fr', 'es', 'de'], names = {it: 'Italiano', fr: 'Français', es: 'Español', de: 'Deutsch'};
    const themes = cur.languages[cfg.lang].themes, cats = [...new Set(Object.values(world.lexicon).map(l => l.cat))];
    el.querySelector('.body').innerHTML = `
      <p class="eyebrow">${['Python', 'Three.js', 'Blender', 'Motion Canvas'].join(' · ')}</p><h1>${T('title')}</h1><p class="sub">${T('sub')}</p>
      <div class="grid">
        <label>${T('city')}<select data-k="city">${Object.entries(world.cities).map(([k, c]) => `<option value="${k}" ${k === cfg.city ? 'selected' : ''}>${c.name}</option>`).join('')}</select></label>
        <label>${T('language')}<select data-k="lang">${langs.map(l => `<option value="${l}" ${l === cfg.lang ? 'selected' : ''}>${names[l]} · ${cur.languages[l].book}</option>`).join('')}</select></label>
        <label>${T('level')}<select data-k="level">${T('levels').map((l, i) => `<option value="${i}" ${i === cfg.level ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
        <label>${T('ui')}<select data-k="ui"><option value="en" ${cfg.ui === 'en' ? 'selected' : ''}>${T('uiEn')}</option><option value="target" ${cfg.ui === 'target' ? 'selected' : ''}>${T('uiTarget')}</option></select></label>
      </div>
      <fieldset><legend>${T('focus')}</legend>${Object.entries(T('focuses')).map(([k, v]) => `<label class="chip"><input type="radio" name="focus" value="${k}" ${cfg.focus === k ? 'checked' : ''}>${v}</label>`).join('')}</fieldset>
      <fieldset><legend>${T('themes')} <button type="button" data-all="th">${T('all')}</button></legend>${Object.entries(themes).map(([n, name]) => `<label class="chip"><input type="checkbox" data-th="${n}" ${cfg.themes.includes(+n) ? 'checked' : ''}>${String(n).padStart(2, '0')} ${name}</label>`).join('')}</fieldset>
      <fieldset><legend>${T('zones')} <button type="button" data-all="zn">${T('all')}</button></legend>${world.zones.map(z => `<label class="chip"><input type="checkbox" data-zn="${z.id}" ${cfg.zones.includes(z.id) ? 'checked' : ''}>${z.name[cfg.lang]}</label>`).join('')}</fieldset>
      <fieldset><legend>${T('cats')} <button type="button" data-all="ct">${T('all')}</button></legend>${cats.map(c => `<label class="chip"><input type="checkbox" data-ct="${c}" ${cfg.cats.includes(c) ? 'checked' : ''}>${c}</label>`).join('')}</fieldset>
      <fieldset><label class="chip"><input type="checkbox" data-b="autoSpeak" ${cfg.autoSpeak ? 'checked' : ''}>${T('autoSpeak')}</label><label class="chip"><input type="checkbox" data-b="painterView" ${cfg.painterView ? 'checked' : ''}>${T('painter')}</label><label class="chip"><input type="checkbox" data-b="speakDirections" ${cfg.speakDirections ? 'checked' : ''}>🧭 ${WORLD[cfg.lang].turn.ahead}</label></fieldset>
      <p class="keys">${T('keys')}</p><button class="go" type="button">${first ? T('enter') : T('close')}</button>`;
    el.hidden = false;
    const read = () => { const g = s => [...el.querySelectorAll(s)];
      const before = cfg.city + cfg.lang + cfg.ui;
      g('select[data-k]').forEach(s => cfg[s.dataset.k] = s.dataset.k === 'level' ? +s.value : s.value);
      cfg.focus = (el.querySelector('input[name=focus]:checked') || {}).value || 'vocab';
      cfg.themes = g('[data-th]:checked').map(i => +i.dataset.th); cfg.zones = g('[data-zn]:checked').map(i => i.dataset.zn); cfg.cats = g('[data-ct]:checked').map(i => i.dataset.ct);
      g('[data-b]').forEach(i => cfg[i.dataset.b] = i.checked); saveCfg(); return before !== cfg.city + cfg.lang + cfg.ui };
    el.querySelectorAll('select[data-k=city]').forEach(s => s.onchange = () => { cfg.lang = world.cities[s.value].lang; read(); cfg.lang = world.cities[s.value].lang; saveCfg(); setup(first) });
    el.querySelectorAll('select[data-k=lang], select[data-k=ui]').forEach(s => s.onchange = () => { read(); setup(first) });
    el.querySelectorAll('[data-all]').forEach(b => b.onclick = () => { const box = [...el.querySelectorAll(`[data-${b.dataset.all}]`)].filter(i => i.tagName === 'INPUT'), on = box.some(i => !i.checked); box.forEach(i => i.checked = on) });
    return new Promise(res => el.querySelector('.go').onclick = () => { const big = read(); el.hidden = true; res(big) });
  }
  if (!q.has('skip')) await setup(true);

  /* ---------- the scene ---------- */
  $('loading').hidden = false; $('loading').textContent = T('loading');
  const canvas = $('gl'), renderer = new THREE.WebGLRenderer({canvas, antialias: true, preserveDrawingBuffer: q.has('shot')});
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5)); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputEncoding = THREE.sRGBEncoding; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = .88;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(75, 1, .1, 1200);
  scene.background = new THREE.Color('#bcd3e0'); scene.fog = new THREE.Fog('#cfdce4', 90, 460);
  const hemi = new THREE.HemisphereLight(0xeef4ff, 0x8a7a60, .8); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff1d8, 1.35); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, {left: -70, right: 70, top: 70, bottom: -70, near: 1, far: 400}); sun.shadow.bias = -.0005; scene.add(sun, sun.target);
  function resize() { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix() } addEventListener('resize', resize); resize();

  const city = Object.assign({id: cfg.city}, world.cities[cfg.city]);
  const pwld = new PFM.World({bounds: world.bounds, cell: 8});
  const S = {scene, camera, world: pwld, data: world, city, lang: cfg.lang, ui: uiLang(), level: cfg.level, focus: cfg.focus, themes: new Set(cfg.themes), cats: new Set(cfg.cats), zonesOn: new Set(cfg.zones),
    autoSpeak: cfg.autoSpeak, speakDirections: cfg.speakDirections, things: [], systems: [], counts: {}, stations: [], riddles: [], signs: [], paintings: [], sway: [], zoneLights: [],
    windZones: new Set(), flourishZones: new Set(), timeU: {value: 0}, paused: false, zoneId: null};
  S.P = z => world.painters[z.painter];
  const units = cur.languages[cfg.lang].units; S.cur = (theme, level = S.level) => units.find(u => u.theme === theme && u.level === ['primary', 'lower-secondary', 'upper-secondary'][level]);
  world.themes = cur.languages[cfg.lang].themes;
  S.data.themes = world.themes;

  const walker = new PFM.Walker(pwld, camera, {on: {trapped() { LEARN.toast('U ↺') }}}); S.walker = walker;
  const ctl = new PFM.Controls(canvas, walker, {layout: 'wasd'});
  await Promise.all([BL.load('assets/bl/foundation.json'), BL.load('assets/bl/props.json'), MC.load('assets/mc/')]);
  OW.build(S); LEARN.init(S);
  const sp = q.get('at') ? world.zones.find(z => z.id === q.get('at')) : null;
  if (sp) walker.place(sp.door ? sp.door[0] : sp.center[0], 0, sp.door ? sp.door[1] + 3 : sp.center[1], 0); else walker.place(0, 0, -8, 0);
  walker.pitch = -.05; $('loading').hidden = true; document.title = `${T('title')} · ${city.name}`;

  /* ---------- HUD ---------- */
  const byArea = [...world.zones].sort((a, b) => OW.area(a) - OW.area(b));
  const zoneAt = (x, z) => byArea.find(Z => x >= Z.rect[0] && x <= Z.rect[2] && z >= Z.rect[1] && z <= Z.rect[3]) || null;
  const toolName = {py: 'Python', '3js': 'Three.js', bl: 'Blender', mc: 'Motion Canvas'};
  function zoneCard(Z) {
    const P = world.painters[Z.painter], c = S.counts[Z.id] || {}, tot = Object.values(c).reduce((a, b) => a + b, 0) || 1;
    $('zone').innerHTML = `<small>${Z.group === 'nature' ? '🌿' : Z.group === 'city' ? '🏙' : '🎨'} ${city.name}${Z.id === 'fiume' ? ' · ' + city.river : Z.id === 'spiaggia' ? ' · ' + city.beach : Z.id === 'stazione' ? ' · ' + city.station : ''}</small><h2>${Z.name[S.lang]}</h2>
      <p class="painter">${UI[S.ui].homage} <b>${P.name}</b> · ${P.note}</p>
      <p class="mixh">${UI[S.ui].mix} <span>${UI[S.ui].target} ▏ ${UI[S.ui].measured}</span></p>
      ${['py', '3js', 'bl', 'mc'].map(k => { const tg = Z.target[k] || 0, m = Math.round(100 * (c[k] || 0) / tot); return `<div class="bar" data-t="${k}"><span>${toolName[k]}</span><i style="--t:${tg}%;--m:${m}%"></i><em>${tg} ▏ ${m}%</em></div>` }).join('')}
      <p class="themes">${Z.themes.map(n => `<span>${String(n).padStart(2, '0')} ${world.themes[n] || ''}</span>`).join('')}</p>`;
    canvas.style.filter = cfg.painterView ? P.css : ''; document.body.dataset.painter = Z.painter;
    skyTo.set(P.sky); fogTo.set(P.fog); for (const l of S.zoneLights) l.L.intensity = l.zone === Z.id ? l.I : 0;
    LEARN.speak(Z.name[S.lang]);
  }
  const skyTo = new THREE.Color('#bcd3e0'), fogTo = new THREE.Color('#cfdce4');
  const mini = $('mini'), mx = mini.getContext('2d');
  function drawMini() {
    if (mini.hidden) return; const W = world.bounds, sx = mini.width / (W.x1 - W.x0), sz = mini.height / (W.z1 - W.z0), p = walker.pos;
    mx.drawImage(S.groundCanvas, 0, 0, mini.width, mini.height); mx.strokeStyle = 'rgba(20,20,20,.35)'; mx.lineWidth = 1;
    for (const Z of world.zones) mx.strokeRect((Z.rect[0] - W.x0) * sx, (Z.rect[1] - W.z0) * sz, (Z.rect[2] - Z.rect[0]) * sx, (Z.rect[3] - Z.rect[1]) * sz);
    mx.fillStyle = '#f2c230'; for (const r of S.riddles) if (!r.solved) { mx.beginPath(); mx.arc((r.pos.x - W.x0) * sx, (r.pos.z - W.z0) * sz, 2, 0, 7); mx.fill() }
    const px = (p.x - W.x0) * sx, pz = (p.z - W.z0) * sz; mx.save(); mx.translate(px, pz); mx.rotate(-walker.yaw); mx.fillStyle = '#c2362b'; mx.beginPath(); mx.moveTo(0, -7); mx.lineTo(5, 5); mx.lineTo(-5, 5); mx.fill(); mx.restore();
  }

  /* ---------- keys ---------- */
  const panels = ['station', 'sketch', 'journal', 'setup'];
  const closeAll = () => { panels.forEach(id => $(id).hidden = true); document.body.classList.remove('sketching'); S.paused = false; ctl.enabled = true };
  document.querySelectorAll('[data-close]').forEach(b => b.onclick = closeAll);
  addEventListener('keydown', async e => {
    if (/INPUT|TEXTAREA|SELECT/.test((document.activeElement || {}).tagName || '')) { if (e.code === 'Escape') document.activeElement.blur(); return }
    if (e.code === 'Escape') return closeAll();
    if (e.code === 'Tab') { e.preventDefault(); document.exitPointerLock && document.exitPointerLock(); S.paused = true; ctl.enabled = false;
      const big = await setup(false); if (big) { location.reload(); return } Object.assign(S, {level: cfg.level, focus: cfg.focus, themes: new Set(cfg.themes), cats: new Set(cfg.cats), zonesOn: new Set(cfg.zones), autoSpeak: cfg.autoSpeak, speakDirections: cfg.speakDirections});
      LEARN.nextQuest(); if (S.zoneId) zoneCard(world.zones.find(z => z.id === S.zoneId)); closeAll(); return }
    if (S.paused) return;
    if (e.code === 'KeyE') LEARN.use(); else if (e.code === 'KeyR') LEARN.sayIt(); else if (e.code === 'KeyK') { ctl.enabled = false; LEARN.openSketch() }
    else if (e.code === 'KeyJ') { ctl.enabled = false; LEARN.openJournal() } else if (e.code === 'KeyM') { mini.hidden = !mini.hidden } else if (e.code === 'KeyN') LEARN.nextQuest();
  });
  document.addEventListener('pointerlockchange', () => { $('resume').hidden = !!document.pointerLockElement || S.paused });
  $('resume').textContent = T('resume'); $('resume').onclick = () => canvas.requestPointerLock && canvas.requestPointerLock();
  $('label').querySelector('.say').onclick = () => LEARN.current && LEARN.speak(world.lexicon[LEARN.current.th.word][S.lang]);
  $('keys').textContent = T('keys');

  /* ---------- the frame loop ---------- */
  let last = performance.now(), time = 0, miniT = 0;
  const brush = $('label'), bsheet = MC.sheetURL('brush'); if (bsheet) brush.style.setProperty('--brush', `url(${bsheet})`);
  function frame(now) {
    const dt = Math.max(0, Math.min(.05, (now - last) / 1000)); last = now; time += dt; S.timeU.value = time;
    ctl.enabled = !S.paused; walker.update(dt, ctl.intent(dt));
    for (const f of S.systems) f(time, dt);
    for (const g of S.sway) { const Z = zoneAt(g.position.x, g.position.z); if (Z && S.windZones.has(Z.id)) g.rotation.z = Math.sin(time * 1.3 + g.position.x * .2) * .025 }
    MC.tick(time);
    const Z = zoneAt(walker.pos.x, walker.pos.z); if (Z && Z.id !== S.zoneId) { S.zoneId = Z.id; zoneCard(Z) }
    scene.background.lerp(skyTo, 1 - Math.exp(-dt * 1.5)); scene.fog.color.lerp(fogTo, 1 - Math.exp(-dt * 1.5));
    sun.position.set(walker.pos.x + 60, 110, walker.pos.z + 40); sun.target.position.set(walker.pos.x, 0, walker.pos.z);
    LEARN.tick(dt, time);
    if (bsheet) { const f = Math.floor(time * 12) % 36; brush.style.setProperty('--bx', `${(f % 6) * 20}%`); brush.style.setProperty('--by', `${Math.floor(f / 6) * 20}%`) }
    miniT -= dt; if (miniT <= 0) { miniT = .15; drawMini() }
    renderer.render(scene, camera); requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  window.__OW = S;   // for tests and the curious
})();

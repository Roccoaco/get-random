/* ============ The world builder: turns data/world.json into a walkable Three.js scene ============
   Each zone's units carry the tool that authored them (src: py, 3js, bl, mc). This file builds every kind,
   registers each word-bearing thing for the label system, and counts the weight it actually built per tool,
   so the HUD can show the measured mix next to the composer's target. */
'use strict';
const OW = (() => {
  const V3 = THREE.Vector3, TAU = Math.PI * 2;
  let S;   // the shared build context: {scene, world, data, city, lang, things, systems, counts, zoneOf}
  const rnd = (a = 0, b = 1) => a + Math.random() * (b - a);
  const hex = c => new THREE.Color(c);
  const std = (c, o = {}) => new THREE.MeshStandardMaterial(Object.assign({color: c, roughness: .85}, o));

  /* ---------- registry ---------- */
  function thing(word, pos, r, zone, src, obj) { if (!word || !S.data.lexicon[word]) return; S.things.push({word, pos, r: r || 1, zone: zone.id, src, obj}) }
  function count(zone, u) { const c = S.counts[zone.id] || (S.counts[zone.id] = {py: 0, '3js': 0, bl: 0, mc: 0}); c[u.src] += u.wt || 1 }

  /* ---------- Python geometry: box lists merged into one vertex-coloured mesh per unit ---------- */
  const unitBox = new THREE.BoxGeometry(1, 1, 1).toNonIndexed();
  function boxes(list, pal, o = {}) {
    const P = unitBox.attributes.position.array, N = unitBox.attributes.normal.array, pos = [], nor = [], col = [];
    for (const [cx, y0, cz, w, h, d, ck] of list) {
      const c = hex(pal[ck] || ck || '#cccccc');
      for (let i = 0; i < P.length; i += 3) { pos.push(cx + P[i] * w, y0 + h / 2 + P[i + 1] * h, cz + P[i + 2] * d); nor.push(N[i], N[i + 1], N[i + 2]); col.push(c.r, c.g, c.b) }
      if (o.solid !== false) S.world.addBox(cx, y0, cz, w, h, d);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    const m = new THREE.Mesh(g, std(0xffffff, {vertexColors: true, flatShading: !!o.flat})); m.castShadow = m.receiveShadow = true; S.scene.add(m); return m;
  }

  /* ---------- text on boards: signs, menus, timetables, station titles ---------- */
  function board(lines, o = {}) {
    const W = o.px || 512, H = Math.round(W * (o.h || 1) / (o.w || 1.4)), c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
    x.fillStyle = o.bg || '#f6f1e4'; x.fillRect(0, 0, W, H); x.strokeStyle = o.ink || '#1b1b1d'; x.lineWidth = W / 60; x.strokeRect(0, 0, W, H);
    let y = W / 11; x.fillStyle = o.ink || '#1b1b1d'; x.textBaseline = 'top';
    lines.forEach((l, i) => { const big = i === 0; x.font = `${big ? 700 : 500} ${Math.round(W / (big ? 13 : 19))}px Georgia, 'Iowan Old Style', serif`;
      for (const part of wrap(x, l, W * .86)) { x.fillText(part, W * .07, y); y += W / (big ? 10 : 15) } if (big) { x.fillRect(W * .07, y - W / 40, W * .3, W / 120); y += W / 40 } });
    const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 4;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(o.w || 1.4, o.h || 1), new THREE.MeshStandardMaterial({map: t, roughness: .9})); return m;
  }
  function wrap(x, text, max) { const out = []; let line = ''; for (const w of String(text).split(' ')) { const t = line ? line + ' ' + w : w; if (x.measureText(t).width > max && line) { out.push(line); line = w } else line = t } if (line) out.push(line); return out }
  const word = (k, lang = S.lang) => S.data.lexicon[k] ? S.data.lexicon[k][lang] : k;
  const bare = s => s.replace(/^(il|lo|la|l'|i|gli|le|un|una|le|la|les|l’|el|los|las|der|die|das)\s?/i, '');
  const money = v => new Intl.NumberFormat(LOCALE[S.lang], {style: 'currency', currency: S.city.id === 'basel' ? 'CHF' : 'EUR'}).format(v);

  function signLines(u, zone) {
    const Wd = WORLD[S.lang], L = S.lang, h = n => (((Math.abs(n) * 9301 + 49297) % 233280) + 233280) % 233280 / 233280;
    switch (u.kind) {
      case 'menu': { const first = [S.city.dish, 'pasta', 'soup', 'salad', 'icecream', 'coffee', 'juice']; return [`${Wd.menu} · ${S.city.name}`, ...first.map((d, i) => `${bare(word(d))} ... ${money(4 + Math.round(h(i + 3) * 14) + .5)}`)] }
      case 'specials': return [Wd.specials, `${bare(word(S.city.dish))} ... ${money(12.5)}`, `${bare(word('fish'))} ... ${money(16)}`, `${bare(word('soup'))} ... ${money(7)}`, Wd.bill];
      case 'timetable': { const others = Object.values(S.data.cities).filter(c => c.name !== S.city.name); const t0 = new Date(); return [`${Wd.timetable} · ${S.city.station}`, `${Wd.at}   ${Wd.to}   ${Wd.plat}`, ...others.map((c, i) => { const d = new Date(t0.getTime() + (8 + i * 13) * 60000); return `${d.toLocaleTimeString(LOCALE[L], {hour: '2-digit', minute: '2-digit'})}   ${c.name}   ${1 + i % 3}` })] }
      case 'price': { const it = ['apple', 'orange', 'lemon', 'tomato', 'bread', 'cheese'][Math.floor(h(Math.round(u.x * 7)) * 6)]; return [bare(word(it)), `${money(1 + Math.round(h(Math.round(u.z * 5)) * 40) / 10)} ${Wd.kg}`] }
      case 'offers': return [Wd.offers, ...['bread', 'water', 'cheese', 'apple', 'coffee'].map((k, i) => `${bare(word(k))} ${money(.8 + i * .7)}`)];
      case 'aisle': { const cats = ['food', 'dish', 'food', 'home', 'school', 'food', 'dish', 'shop', 'food', 'home', 'play']; const ks = Object.keys(S.data.lexicon).filter(k => S.data.lexicon[k].cat === cats[u.aisle % cats.length]).slice(0, 2); return [`${Wd.aisle} ${u.aisle + 1}`, ks.map(k => bare(word(k))).join(' · ')] }
      case 'recipe': { const ing = RECIPES[u.dish] || []; return [`${Wd.recipe}: ${bare(word(u.dish))}`, `${Wd.ingredients}:`, ...ing.map(k => '– ' + word(k))] }
      case 'artlabel': { const P = Object.values(S.data.painters).find(p => p.canvas === u.painter) || {}; return [UI[S.lang].homage + ' ' + (P.name || ''), P.note || ''] }
      case 'festival': { const un = S.cur(17, 0); return [Wd.festival, un ? un.title : '', zone.name[L]] }
      case 'form': return [Wd.form, '______________', '______________'];
      case 'services': { const un = S.cur(18, 0); return [Wd.services, un ? un.title : ''] }
      case 'pharmacy': return [bare(word('pharmacy')), Wd.pharmacy];
      case 'schooltimetable': return [Wd.school, ...Wd.days.map((d, i) => `${d}: ${Wd.subjects[i]}, ${Wd.subjects[(i + 2) % 6]}`)];
      default: return [zone.name[L]];
    }
  }

  /* ---------- the builders, one per unit kind ---------- */
  const B = {
    /* ===== Python ===== */
    boxes(u, z, P) { const m = boxes(u.boxes, P.pal, {flat: P.flat, solid: u.solid !== false}); const b = new THREE.Box3().setFromObject(m), c = b.getCenter(new V3());
      if (u.word === 'door' || u.interior) { const d = z.door || [c.x, c.z]; thing(u.word === 'door' ? 'door' : u.word, new V3(d[0], 1.5, d[1] + (d[1] > c.z ? -2 : 2)), 1.6, z, 'py', m); return }   // a building is named at its door
      thing(u.word, u.walk ? null : c, Math.min(3, Math.max(.6, b.getSize(new V3()).length() / 4)), z, 'py', m) },
    station(u, z, P) {
      const g = new THREE.Group(); g.position.set(u.x, 0, u.z); g.rotation.y = Math.atan2(z.center[0] - u.x, z.center[1] - u.z);
      const post = new THREE.Mesh(new THREE.BoxGeometry(.12, 1.6, .12), std(P.pal.dark)); post.position.y = .8; g.add(post);
      const un = S.cur(u.theme), b = board([un ? un.title : '', `${S.data.themes[u.theme] || ''}`, UI[S.ui].station + ' · E'], {w: 1.6, h: 1.1, bg: P.pal.wall, ink: P.pal.dark});
      b.position.set(0, 1.9, .07); g.add(b); const back = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.2, .1), std(P.pal.trim)); back.position.y = 1.9; g.add(back);
      g.traverse(o => { o.castShadow = true }); S.scene.add(g); S.world.addBox(u.x, 0, u.z, .5, 2.5, .5);
      S.stations.push({u, z, g, pos: new V3(u.x, 1.6, u.z)}); thing('noticeboard', new V3(u.x, 1.9, u.z), 1.2, z, 'py', g);
    },
    riddle(u, z, P) {
      const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); x.fillStyle = P.pal.accent; x.beginPath(); x.arc(64, 64, 58, 0, TAU); x.fill();
      x.fillStyle = '#fff'; x.font = 'bold 84px Georgia'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('?', 64, 70);
      const s = new THREE.Sprite(new THREE.SpriteMaterial({map: new THREE.CanvasTexture(c), depthWrite: false})); s.scale.set(1.2, 1.2, 1); s.position.set(u.x, 1.8, u.z); S.scene.add(s);
      S.riddles.push({u, z, s, pos: s.position, solved: false}); S.systems.push(t => { s.position.y = 1.8 + Math.sin(t * 2 + u.x) * .15 });
    },
    sign(u, z, P) {
      const small = !!u.small, lines = signLines(u, z), m = board(lines, {w: small ? .7 : 1.8, h: small ? .5 : 1.3, bg: P.pal.wall, ink: P.pal.dark, px: small ? 256 : 512});
      const g = new THREE.Group(); g.add(m); g.position.set(u.x, u.y ?? 2, u.z); g.rotation.y = u.ry ?? Math.atan2(z.center[0] - u.x, z.center[1] - u.z);
      if (!u.y && u.kind !== 'artlabel') { const post = new THREE.Mesh(new THREE.BoxGeometry(.08, 2, .08), std(P.pal.dark)); post.position.set(0, -1, -.05); g.add(post) }
      S.scene.add(g); thing(u.word, g.position, small ? .6 : 1.2, z, 'py', g); S.signs.push({u, z, g, lines});
    },
    pond(u, z, P) {
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(u.r + .5, u.r + .6, .6, 40, 1, true), std(P.pal.trim, {side: THREE.DoubleSide})); rim.position.set(u.x, .3, u.z); S.scene.add(rim);
      const w = new THREE.Mesh(new THREE.CircleGeometry(u.r + .4, 40), WATER_MAT(P.pal.accent2)); w.rotation.x = -Math.PI / 2; w.position.set(u.x, .45, u.z); S.scene.add(w);
      S.world.add(new THREE.Box3(new V3(u.x - u.r, 0, u.z - u.r), new V3(u.x + u.r, 2, u.z + u.r)), {water: true});
      if (u.spout) { const sp = new THREE.Mesh(new THREE.CylinderGeometry(.3, .5, 2.2, 12), std(P.pal.trim)); sp.position.set(u.x, 1.1, u.z); S.scene.add(sp); particles(new V3(u.x, 2.2, u.z), 120, 0xd8ecff, .9, 2.4) }
      thing(u.word, new V3(u.x, .6, u.z), u.r, z, 'py', rim);
    },
    swing(u, z, P) {
      const g = new THREE.Group(); g.position.set(u.x, 0, u.z); for (const s of [-1.6, 1.6]) { const p = new THREE.Mesh(new THREE.BoxGeometry(.12, 2.8, .12), std(P.pal.dark)); p.position.set(s, 1.4, 0); g.add(p) }
      const top = new THREE.Mesh(new THREE.BoxGeometry(3.4, .12, .12), std(P.pal.dark)); top.position.y = 2.8; g.add(top);
      const arm = new THREE.Group(); arm.position.y = 2.8; g.add(arm); const seat = new THREE.Mesh(new THREE.BoxGeometry(.6, .06, .3), std(P.pal.accent)); seat.position.y = -2.2; arm.add(seat);
      for (const s of [-.28, .28]) { const r = new THREE.Mesh(new THREE.BoxGeometry(.02, 2.2, .02), std(0x222222)); r.position.set(s, -1.1, 0); arm.add(r) }
      S.scene.add(g); S.systems.push(t => { arm.rotation.x = Math.sin(t * 1.6) * .5 }); thing(u.word, new V3(u.x, 1, u.z), 1.6, z, 'py', g);
    },
    kite(u, z, P) {
      const sh = new THREE.Shape([new THREE.Vector2(0, .9), new THREE.Vector2(.6, 0), new THREE.Vector2(0, -1.1), new THREE.Vector2(-.6, 0)]);
      const k = new THREE.Mesh(new THREE.ShapeGeometry(sh), std(P.pal.accent, {side: THREE.DoubleSide})); S.scene.add(k);
      const lg = new THREE.BufferGeometry().setFromPoints([new V3(), new V3()]), line = new THREE.Line(lg, new THREE.LineBasicMaterial({color: 0x333333})); S.scene.add(line);
      S.systems.push(t => { k.position.set(u.x + Math.sin(t * .7 + u.x) * 2, u.y + Math.sin(t * 1.3) * 1.2, u.z + Math.cos(t * .5) * 2); k.rotation.set(Math.sin(t) * .3, t * .2, Math.sin(t * 1.7) * .3);
        lg.setFromPoints([k.position, new V3(u.x - 6, 1, u.z + 8)]) });
      thing(u.word, k.position, 1.4, z, 'py', k);
    },
    ball(u, z, P) { const b = new THREE.Mesh(new THREE.SphereGeometry(.12, 16, 12), std(P.pal.accent2)); b.position.set(u.x, .12, u.z); b.castShadow = true; S.scene.add(b); thing(u.word, b.position, .5, z, 'py', b) },
    flowerbed(u, z, P) {
      boxes([[u.x, 0, u.z, u.w, .25, u.d, 'trim'], [u.x, .25, u.z, u.w - .2, .05, u.d - .2, '#4a3a2a']], P.pal);
      const n = 60, geo = new THREE.SphereGeometry(.09, 6, 4), inst = new THREE.InstancedMesh(geo, std(0xffffff), n), m = new THREE.Matrix4(), cols = [P.pal.accent, P.pal.accent2, '#f2f0e6', '#f2c230'];
      for (let i = 0; i < n; i++) { m.setPosition(u.x + rnd(-u.w / 2 + .2, u.w / 2 - .2), .42, u.z + rnd(-u.d / 2 + .2, u.d / 2 - .2)); inst.setMatrixAt(i, m); inst.setColorAt(i, hex(cols[i % 4])) }
      S.scene.add(inst); thing(u.word, new V3(u.x, .4, u.z), 2, z, 'py', inst);
    },
    terraces(u, z, P) { PFM.steps(S.scene, S.world, u.list, std(P.pal.ground, {flatShading: P.flat})); const top = u.list[u.list.length - 1]; thing(u.word, new V3(top[0], top[1] + top[4], top[2]), 20, z, 'py', null) },
    stairs(u, z, P) { for (const s of u.list) PFM.stair(S.scene, S.world, Object.assign({}, s, {material: std(P.pal.path, {flatShading: P.flat})})); const s = u.list[0]; thing(u.word, new V3(s.x, 1, s.z), 2, z, 'py', null) },
    bridge(u, z, P) {
      PFM.steps(S.scene, S.world, [[u.x, 0, (u.z0 + u.z1) / 2, u.w, .7, u.z1 - u.z0]], std(P.pal.path, {flatShading: P.flat}));
      boxes([[u.x - u.w / 2, .7, (u.z0 + u.z1) / 2, .3, 1, u.z1 - u.z0, 'trim'], [u.x + u.w / 2, .7, (u.z0 + u.z1) / 2, .3, 1, u.z1 - u.z0, 'trim']], P.pal);
      thing(u.word, new V3(u.x, 1, (u.z0 + u.z1) / 2), 4, z, 'py', null);
    },
    clocktower(u, z, P) {
      boxes([[u.x, 0, u.z, 4, 16, 4, 'wall'], [u.x, 16, u.z, 4.6, .4, 4.6, 'trim'], [u.x, 16.4, u.z, 3, 2.5, 3, 'roof']], P.pal, {flat: P.flat});
      const face = clockFace(1.6); face.position.set(u.x, 13, u.z + 2.02); S.scene.add(face); thing(u.word, face.position, 1.6, z, 'py', face);
    },
    meltclock(u, z, P) {   // a Dalí-ish soft clock draped over a branch: the face is a plane bent by gravity, still keeping time
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(.15, .25, 4, 7), std(0x5a4632)); trunk.position.set(u.x, 2, u.z); S.scene.add(trunk);
      const branch = new THREE.Mesh(new THREE.CylinderGeometry(.08, .12, 2.6, 6), std(0x5a4632)); branch.rotation.z = Math.PI / 2.4; branch.position.set(u.x + .9, 3.6, u.z); S.scene.add(branch);
      const face = clockFace(1.3, 24); const p = face.geometry.attributes.position;
      for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); const droop = x > 0 ? x * x * .9 : 0; p.setXYZ(i, x * (x > 0 ? .7 : 1), y - droop, -Math.abs(x) * .2) } p.needsUpdate = true; face.geometry.computeVertexNormals();
      face.position.set(u.x + 1.6, 4.3, u.z + .1); S.scene.add(face); S.world.addBox(u.x, 0, u.z, .6, 4, .6); thing(u.word, face.position, 1.2, z, 'py', face);
    },
    platforms(u, z, P) {
      boxes(u.boxes, P.pal);
      for (const t of u.tracks) { boxes([[(u.x0 + u.x1) / 2, 0, t - .72, u.x1 - u.x0, .15, .1, '#6a6a70'], [(u.x0 + u.x1) / 2, 0, t + .72, u.x1 - u.x0, .15, .1, '#6a6a70']], P.pal, {solid: false});
        for (let x = u.x0; x < u.x1; x += 1.2) boxes([[x, 0, t, .25, .06, 2.2, '#5a4632']], P.pal, {solid: false}) }
      thing(u.word, new V3((u.x0 + u.x1) / 2, 1, u.tracks[0] - 6), 6, z, 'py', null);
    },
    placecard(u, z, P) { const c = board([WORLD[S.lang].bill], {w: .22, h: .12, px: 256, bg: '#fffaf0'}); c.position.set(u.x, .86, u.z); c.rotation.x = -.5; S.scene.add(c); thing(u.word, c.position, .3, z, 'py', c) },
    npc(u, z, P) { const p = personMesh(u.role === 'cook' ? '#f4f4f0' : '#111111'); p.position.set(u.x, 0, u.z); S.scene.add(p); S.world.addBox(u.x, 0, u.z, .6, 1.8, .6); thing(u.word, new V3(u.x, 1.6, u.z), .8, z, 'py', p);
      S.systems.push(t => { p.rotation.y = Math.sin(t * .4 + u.x) * .8 }) },
    oven(u, z, P) { boxes([[u.x, 0, u.z, 3, 2.4, 2, '#b86a3a'], [u.x, 2.4, u.z, 1, 1.6, 1, '#8a4a2a']], P.pal); const glow = new THREE.Mesh(new THREE.CircleGeometry(.6, 20), new THREE.MeshBasicMaterial({color: 0xff8a2a})); glow.position.set(u.x, 1, u.z + 1.01); S.scene.add(glow);
      S.systems.push(t => glow.material.color.setHSL(.07, 1, .45 + Math.sin(t * 7) * .05)); thing(u.word, new V3(u.x, 1.2, u.z), 1.5, z, 'py', glow) },
    bottlewall(u, z, P) {
      const geo = BL.geometry('bottle.glass'), n = u.n, inst = geo ? new THREE.InstancedMesh(geo, std(0xffffff, {roughness: .2}), n) : null; if (!inst) return;
      const m = new THREE.Matrix4(), cols = ['#2f6a3a', '#7a2a2a', '#c8a040', '#2a4a6a'];
      for (let i = 0; i < n; i++) { m.setPosition(u.x - .1, .3 + Math.floor(i / 20) * .7 + 1.1, u.z - 8 + (i % 20) * .8); inst.setMatrixAt(i, m); inst.setColorAt(i, hex(cols[i % 4])) }
      S.scene.add(inst); thing(u.word, new V3(u.x, 2, u.z), 3, z, 'py', inst);
    },
    produce(u, z) { thing(u.word, new V3(u.x, u.y, u.z), .35, z, 'py', null) },
    aisle(u, z, P) {
      const list = []; for (let zz = u.z0; zz < u.z1; zz += .5) for (const s of [-.35, .35]) for (const y of [.5, .9, 1.3, 1.7]) if (Math.random() < .8) list.push([u.x + s, y, zz, .2, .25, .35, ['accent', 'accent2', 'wall', 'trim'][Math.floor(Math.random() * 4)]]);
      boxes(list, P.pal, {solid: false}); S.world.addBox(u.x, 0, (u.z0 + u.z1) / 2, 1.2, 2, u.z1 - u.z0);
      const ks = Object.keys(S.data.lexicon).filter(k => S.data.lexicon[k].cat === u.cat);
      for (let i = 0; i < Math.min(4, ks.length); i++) thing(ks[i], new V3(u.x, 1.2, u.z0 + (i + .5) * (u.z1 - u.z0) / 4), .9, z, 'py', null);
    },
    trolley(u, z, P) { const g = new THREE.Group(); const basket = new THREE.Mesh(new THREE.BoxGeometry(.6, .5, .9), new THREE.MeshStandardMaterial({color: 0x9aa0a8, wireframe: true})); basket.position.y = .75; g.add(basket);
      for (const [x, zz] of [[-.25, -.38], [.25, -.38], [-.25, .38], [.25, .38]]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(.06, .06, .04, 10), std(0x111111)); w.rotation.z = Math.PI / 2; w.position.set(x, .06, zz); g.add(w) }
      g.position.set(u.x, 0, u.z); S.scene.add(g); thing(u.word, new V3(u.x, .8, u.z), .7, z, 'py', g) },
    item(u, z, P) { const dims = {book: [.22, .04, .3, P.pal.accent], notebook: [.2, .02, .28, P.pal.accent2], backpack: [.32, .4, .2, P.pal.dark]}[u.word] || [.2, .1, .2, '#888'];
      const m = new THREE.Mesh(new THREE.BoxGeometry(dims[0], dims[1], dims[2]), std(dims[3])); m.position.set(u.x + rnd(-.3, .3), u.y + dims[1] / 2, u.z); m.castShadow = true; S.scene.add(m); thing(u.word, m.position, .4, z, 'py', m) },

    /* ===== Blender ===== */
    bl(u, z, P) {
      const g = BL.prop(u.m, P.flat); if (!g) return; g.position.set(u.x, u.y || 0, u.z); g.rotation.y = u.ry || 0; if (u.s) g.scale.setScalar(u.s); S.scene.add(g);
      const b = new THREE.Box3().setFromObject(g), size = b.getSize(new V3()), c = b.getCenter(new V3());
      if (/tree|pine|palm/.test(u.m)) S.world.addBox(u.x, 0, u.z, .7, 4, .7);
      else if (/stall|table|shelf|ticket|container|shelter|news|crate|rock|telescope|boat/.test(u.m)) S.world.add(b.clone());
      if (/tree|pine|palm/.test(u.m)) S.sway.push(g);
      thing(u.word, c, Math.max(.4, size.length() / 3), z, 'bl', g);
    },

    /* ===== Motion Canvas ===== */
    canvas(u, z, P) {
      const t = MC.texture(u.sheet); if (!t) return; const s = u.size;
      const g = new THREE.Group(); const pic = new THREE.Mesh(new THREE.PlaneGeometry(s, s), new THREE.MeshStandardMaterial({map: t, roughness: .7, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: .25}));
      const frame = new THREE.Mesh(new THREE.BoxGeometry(s + .2, s + .2, .08), std(P.pal.dark)); frame.position.z = -.05; g.add(frame, pic); pic.position.z = .001;
      g.position.set(u.x, u.y, u.z); g.rotation.y = u.ry || 0; S.scene.add(g);
      if (u.easel) { const e = BL.prop('easel'); if (e) { e.position.set(u.x, 0, u.z); e.rotation.y = u.ry; S.scene.add(e) } g.position.y = 1.25; g.scale.setScalar(.45); g.translateZ(-.12) }
      thing(u.word, g.position, s / 2, z, 'mc', g); S.paintings.push({u, g, sheet: u.sheet});
    },
    flourish(u, z) { S.flourishZones.add(z.id) },

    /* ===== Three.js systems ===== */
    wind(u, z) { S.windZones.add(z.id) },
    fireflies(u, z) { const [x0, z0, x1, z1] = z.rect; const n = u.n, g = new THREE.BufferGeometry(), p = new Float32Array(n * 3), seed = [];
      for (let i = 0; i < n; i++) { seed.push([rnd(x0, x1), rnd(.5, 3), rnd(z0, z1), rnd(0, 6)]) } g.setAttribute('position', new THREE.BufferAttribute(p, 3));
      const dotc = document.createElement('canvas'); dotc.width = dotc.height = 32; const dx = dotc.getContext('2d'), gr = dx.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, 'rgba(255,250,200,1)'); gr.addColorStop(.4, 'rgba(255,230,120,.6)'); gr.addColorStop(1, 'rgba(255,230,120,0)'); dx.fillStyle = gr; dx.fillRect(0, 0, 32, 32);
      const pts = new THREE.Points(g, new THREE.PointsMaterial({color: 0xfff08a, size: .35, map: new THREE.CanvasTexture(dotc), transparent: true, opacity: .9, blending: THREE.AdditiveBlending, depthWrite: false})); S.scene.add(pts);
      S.systems.push(t => { for (let i = 0; i < n; i++) { const s = seed[i]; p[i * 3] = s[0] + Math.sin(t * .5 + s[3]) * 1.5; p[i * 3 + 1] = s[1] + Math.sin(t * 1.3 + s[3]) * .4; p[i * 3 + 2] = s[2] + Math.cos(t * .4 + s[3]) * 1.5 } g.attributes.position.needsUpdate = true; pts.material.opacity = .5 + .4 * Math.sin(t * 3) });
      thing(u.word, () => { const c = S.camera.position; return new V3(Math.min(Math.max(c.x, x0), x1), 1.6, Math.min(Math.max(c.z - 4, z0), z1)) }, 2, z, '3js', pts) },
    flowers(u, z, P) { const [x0, z0, x1, z1] = z.rect, n = u.n, inst = new THREE.InstancedMesh(new THREE.ConeGeometry(.12, .3, 5), std(0xffffff), n), m = new THREE.Matrix4(), cols = [P.pal.accent, P.pal.accent2, '#f2f0e6', '#c8202a'];
      for (let i = 0; i < n; i++) { m.setPosition(rnd(x0, x1), .15, rnd(z0, z1)); inst.setMatrixAt(i, m); inst.setColorAt(i, hex(cols[i % 4])) } S.scene.add(inst);
      thing(u.word, () => { const c = S.camera.position; return new V3(c.x + Math.sin(S.walker.yaw) * -2.5, .2, c.z - Math.cos(S.walker.yaw) * 2.5) }, .8, z, '3js', inst) },
    mist(u, z) { const [x0, z0, x1, z1] = z.rect, mat = new THREE.MeshBasicMaterial({color: 0xffffff, transparent: true, opacity: .18, depthWrite: false});
      for (let i = 0; i < u.n; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(rnd(14, 26), rnd(3, 5)), mat); m.position.set(rnd(x0, x1), rnd(.8, 2.4), rnd(z0, z1)); m.rotation.y = rnd(0, TAU); S.scene.add(m);
        const v = rnd(.3, .8), ph = rnd(0, 6); S.systems.push((t, dt) => { m.position.x += Math.sin(t * .1 + ph) * v * dt; m.lookAt(S.camera.position.x, m.position.y, S.camera.position.z) }) } },
    stream(u, z) { const w = new THREE.Mesh(new THREE.PlaneGeometry(u.x1 - u.x0, 3, 60, 1), WATER_MAT('#3f7f9a')); w.rotation.x = -Math.PI / 2; w.position.set((u.x0 + u.x1) / 2, .05, u.z); S.scene.add(w);
      S.world.water(u.x0, u.x1, u.z - 1.5, u.z + 1.5, 1); for (const x of [u.x0 + 30, (u.x0 + u.x1) / 2, u.x1 - 30]) PFM.steps(S.scene, S.world, [[x, 0, u.z, 3, .35, 5]], std('#8a6a4a'));
      thing(u.word, new V3((u.x0 + u.x1) / 2, .1, u.z), 6, z, '3js', w) },
    flock(u, z) { const f = new PFM.Flock(S.scene, zoneWorld(z, u.x, u.z, 10), {walkers: [S.walker], flocks: 1, size: 12}); S.systems.push((t, dt) => f.update(dt, t)); thing(u.word, () => f.birds[0].g.position, 1.5, z, '3js', null) },
    crowd(u, z) { const c = new PFM.Crowd(S.scene, zoneWorld(z, null, null, 0, u.rect), {walkers: [S.walker], n: u.n, range: 18}); S.systems.push((t, dt) => c.update(dt));
      c.people.forEach(p => thing(u.word, () => p.g.position.clone().setY(1.6), .8, z, '3js', p.g)) },
    traffic(u, z) { if (S.trafficOn) return; S.trafficOn = true;
      const lanes = [{ax: 'x', c: 40, dir: 1, a: -320, b: 320}, {ax: 'x', c: 44, dir: -1, a: 320, b: -320}, {ax: 'x', c: 2, dir: 1, a: -320, b: 320}, {ax: 'x', c: 6, dir: -1, a: 320, b: -320}];
      const tr = new PFM.Traffic(S.scene, {lanes, walkers: [S.walker], perLane: 4, stops: {x: [], z: []}}); S.systems.push((t, dt) => tr.update(dt)); tr.cars.forEach(c => thing(u.word, () => c.g.position.clone().setY(1), 2.2, z, '3js', c.g)) },
    drifter(u, z) { const m = BL.prop(u.model) || new THREE.Mesh(new THREE.BoxGeometry(4, 1, 1.6), std('#2f4f7a')); m.rotation.order = 'YXZ'; S.scene.add(m); const d = new PFM.Drifter(m, u.path, {speed: u.speed || 3, y: .1});
      S.systems.push((t, dt) => d.update(dt)); thing(u.word, m.position, 2.4, z, '3js', m) },
    sea(u, z) {
      const g = new THREE.PlaneGeometry(700, 160, 140, 32); g.rotateX(-Math.PI / 2); const m = SEA_MAT(); const sea = new THREE.Mesh(g, m); sea.position.set(0, .55, u.z0 + 78); S.scene.add(sea);
      S.world.water(-330, 330, u.z0 + 3, 330, 4); S.systems.push(t => { m.uniforms.t.value = t });
      thing(u.word, () => new V3(S.camera.position.x, .4, u.z0 + 8), 6, z, '3js', sea); thing('wave', () => new V3(S.camera.position.x, .4, u.z0 + 3), 2, z, '3js', sea);
    },
    dunes(u, z, P) { const g = new THREE.PlaneGeometry(640, u.z1 - u.z0, 128, 16); g.rotateX(-Math.PI / 2); const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const x = p.getX(i), zz = p.getZ(i); p.setY(i, Math.max(0, Math.sin(x * .05) * Math.cos(zz * .2) * .35 + .12)) } g.computeVertexNormals();
      const m = new THREE.Mesh(g, std(P.pal.floor, {flatShading: P.flat})); m.position.set(0, 0, (u.z0 + u.z1) / 2); m.receiveShadow = true; S.scene.add(m);
      thing(u.word, () => new V3(S.camera.position.x, .1, Math.min(u.z1 - 2, S.camera.position.z + 2)), 1.5, z, '3js', m) },
    sunset(u, z) { const s = new THREE.Mesh(new THREE.CircleGeometry(30, 40), new THREE.MeshBasicMaterial({color: 0xffb04a, fog: false})); s.position.set(0, 26, 520); s.rotation.y = Math.PI; S.scene.add(s); thing(u.word, s.position, 40, z, '3js', s) },
    shells(u, z, P) { const inst = new THREE.InstancedMesh(new THREE.SphereGeometry(.12, 6, 4, 0, Math.PI), std('#f4e6dc'), u.n), m = new THREE.Matrix4(); for (let i = 0; i < u.n; i++) { m.makeRotationX(-Math.PI / 2).setPosition(rnd(-300, 300), .2, rnd(SEA_Z(S) - 14, SEA_Z(S) + 2)); inst.setMatrixAt(i, m) }
      S.scene.add(inst); thing(u.word, () => new V3(S.camera.position.x + 1, .2, SEA_Z(S) - 6), 1, z, '3js', inst) },
    landmark(u, z, P) { const g = landmark(S.city.landmark, P); g.position.set(u.x, u.y, u.z); S.scene.add(g); S.landmark = g; S.world.addBox(u.x, u.y, u.z, 8, 40, 8); thing(u.word, new V3(u.x, u.y + 16, u.z), 10, z, '3js', g) },
    grass(u, z, P) {   // tufts on whatever ground is there (terrace tops on the hill), swaying in the wind shader
      const n = u.n, spread = u.spread || 70, geo = new THREE.ConeGeometry(.08, .55, 3); geo.translate(0, .27, 0);
      const mat = std(P.pal.accent2 === '#2f6a3a' ? '#2f6a3a' : '#5f8a3a', {flatShading: true}); mat.onBeforeCompile = sh => { sh.uniforms.t = S.timeU; sh.vertexShader = 'uniform float t;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n float k = position.y; transformed.x += sin(t*2.0 + instanceMatrix[3].x*.3 + instanceMatrix[3].z*.2) * .12 * k;') };
      const inst = new THREE.InstancedMesh(geo, mat, n), m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new V3();
      for (let i = 0; i < n; i++) { const a = rnd(0, TAU), r = Math.sqrt(Math.random()) * spread, x = u.x + Math.cos(a) * r * 1.3, zz = u.z + Math.sin(a) * r, y = S.world.groundAt(x, zz, .1, 40);
        q.setFromAxisAngle(new V3(0, 1, 0), rnd(0, TAU)); sc.setScalar(rnd(.7, 1.5)); m.compose(new V3(x, y, zz), q, sc); inst.setMatrixAt(i, m) }
      inst.receiveShadow = true; S.scene.add(inst); thing(u.word, () => { const c = S.camera.position; return new V3(c.x - Math.sin(S.walker.yaw) * 2.5, S.walker.pos.y + .3, c.z - Math.cos(S.walker.yaw) * 2.5) }, .6, z, '3js', inst) },
    clouds(u, z) { for (let i = 0; i < u.n; i++) { const c = new THREE.Group(); for (let k = 0; k < 5; k++) { const s = new THREE.Mesh(new THREE.SphereGeometry(rnd(4, 8), 8, 6), new THREE.MeshLambertMaterial({color: 0xffffff, transparent: true, opacity: .9})); s.position.set(k * 6 - 12, rnd(-2, 2), rnd(-3, 3)); c.add(s) }
      c.position.set(rnd(-300, 300), rnd(70, 110), rnd(-240, 200)); S.scene.add(c); const v = rnd(1, 3); S.systems.push((t, dt) => { c.position.x += v * dt; if (c.position.x > 340) c.position.x = -340 }) } },
    river(u, z) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(640, u.z1 - u.z0, 160, 4), WATER_MAT('#2f6f8a')); m.rotation.x = -Math.PI / 2; m.position.set(0, .1, (u.z0 + u.z1) / 2); S.scene.add(m);
      let a = -330; for (const b of [...u.bridges].sort((p, q) => p - q)) { S.world.water(a, b - 5, u.z0, u.z1, 3); a = b + 5 } S.world.water(a, 330, u.z0, u.z1, 3);
      boxes([[0, 0, u.z0 - .4, 640, .5, .8, '#8a8070'], [0, 0, u.z1 + .4, 640, .5, .8, '#8a8070']], S.P(z).pal, {solid: false});
      thing(u.word, () => new V3(S.camera.position.x, .2, (u.z0 + u.z1) / 2), 5, z, '3js', m);
    },
    ducks(u, z) { for (let i = 0; i < u.n; i++) { const d = new THREE.Group(); const b = new THREE.Mesh(new THREE.SphereGeometry(.18, 8, 6), std(i % 3 ? '#6a5a3a' : '#f4f0e0')); b.scale.set(1, .7, 1.5); d.add(b); const h = new THREE.Mesh(new THREE.SphereGeometry(.09, 8, 6), std('#2f5f3a')); h.position.set(0, .14, .2); d.add(h); S.scene.add(d);
      const x0 = rnd(-300, 300), z0 = rnd(RIVER(S).z0 + 2, RIVER(S).z1 - 2), ph = rnd(0, 6); S.systems.push(t => { d.position.set(x0 + Math.sin(t * .1 + ph) * 8, .18, z0 + Math.cos(t * .13 + ph) * 2); d.rotation.y = t * .1 + ph }) } },
    trains(u, z) {
      u.tracks.forEach((tz, k) => { const g = new THREE.Group(), col = ['#c8202a', '#1f4fa8', '#f2c230'][k];
        for (let c = 0; c < 4; c++) { const car = new THREE.Mesh(new THREE.BoxGeometry(14, 3.4, 2.9), std(col, {roughness: .5})); car.position.set(c * 14.6, 2.1, 0); car.castShadow = true; g.add(car); const win = new THREE.Mesh(new THREE.BoxGeometry(12, .8, 2.95), std('#1b2430', {roughness: .1})); win.position.set(c * 14.6, 2.7, 0); g.add(win) }
        g.position.set(u.x0, 0, tz); S.scene.add(g); let x = u.x0 - 60 - k * 70, v = 0, wait = 0; const stop = (u.x0 + u.x1) / 2 - 10;
        S.systems.push((t, dt) => { dt = Math.min(dt, .05); if (wait > 0) { wait -= dt; if (wait <= 0) v = .1 } else { const d = stop - x; const target = d > 0 && d < 120 ? Math.max(1.5, Math.sqrt(2 * 1.0 * d)) : 18; v += Math.max(-1.2 * dt, Math.min(.8 * dt, target - v)); if (d > 0 && d < .8 && v < 2) { v = 0; wait = 12; x = stop + 1 } }
          x += v * dt; if (x > u.x1 + 80) { x = u.x0 - 120; v = 14 } g.position.x = x });
        thing(u.word, () => g.position.clone().add(new V3(22, 2, 0)), 8, z, '3js', g) });
    },
    lights(u, z) {
      const [x0, z0, x1, z1] = u.rect, L = new THREE.PointLight(u.warm ? 0xffd9a0 : 0xe8f0ff, 0, 60, 1.6); L.position.set((x0 + x1) / 2, 4.5, (z0 + z1) / 2); S.scene.add(L); S.zoneLights.push({L, zone: z.id, I: u.spots ? 1.6 : 1.2});
      for (let i = 0; i < u.n; i++) { const x = x0 + (i % 4 + .5) * (x1 - x0) / 4, zz = z0 + (Math.floor(i / 4) + .5) * (z1 - z0) / Math.ceil(u.n / 4);
        const b = new THREE.Mesh(new THREE.SphereGeometry(.22, 10, 8), new THREE.MeshBasicMaterial({color: u.warm ? 0xffe0a8 : 0xf0f4ff})); b.position.set(x, 4.4, zz); S.scene.add(b);
        const cord = new THREE.Mesh(new THREE.CylinderGeometry(.01, .01, 1, 4), std(0x222222)); cord.position.set(x, 4.9, zz); S.scene.add(cord); thing(u.word, b.position, .5, z, '3js', b) } },
    steam(u, z) { particles(new V3(u.x, 3.8, u.z), 60, 0xffffff, .5, 3, .35) },
    mirror(u, z) { const m = new THREE.Mesh(new THREE.PlaneGeometry(14, 2.6), new THREE.MeshStandardMaterial({color: 0x9fb0b8, metalness: .9, roughness: .08})); m.position.set(u.x, 3.4, u.z); S.scene.add(m) },
    statue(u, z, P) { const pts = []; for (let i = 0; i <= 20; i++) { const y = i / 20 * 2.4; pts.push(new THREE.Vector2(.25 + .25 * Math.sin(y * 2.2) + (y > 2 ? .15 * Math.sin((y - 2) * 7.8) : 0), y)) }
      const s = new THREE.Mesh(new THREE.LatheGeometry(pts, 24), std('#e8e2d6', {roughness: .5})); s.position.set(u.x, 1, u.z); const base = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1, 1.4), std(P.pal.dark)); base.position.set(u.x, .5, u.z);
      S.scene.add(s, base); S.world.addBox(u.x, 0, u.z, 1.4, 3.4, 1.4); thing(u.word, new V3(u.x, 2.2, u.z), 1.4, z, '3js', s) },
    orbits(u, z) {   // the painted planets of Painted Front's Explore, as a planetarium: Kepler ellipses, equal areas in equal times
      const c = new V3(u.x, 4.2, u.z), sun = new THREE.Mesh(new THREE.SphereGeometry(1.1, 24, 16), new THREE.MeshBasicMaterial({color: 0xffd25a})); sun.position.copy(c); S.scene.add(sun); thing('sun', sun.position, 1.4, z, '3js', sun);
      const sheets = ['kandinsky', 'mondrian', 'vangogh', 'monet', 'miro', 'matisse'];
      for (let k = 0; k < u.n; k++) {
        const a = 1.9 + .42 * k, e = .02 + .2 * ((k * 37) % 10) / 10, T = 16 * Math.pow(a / 1.9, 1.5), R = 1.3, w = k * .9;
        const tex = MC.texture(sheets[k % 6]), pl = new THREE.Mesh(new THREE.SphereGeometry(.28 + .04 * (k % 3), 20, 14), tex ? new THREE.MeshStandardMaterial({map: tex, roughness: .6}) : std('#88a')); S.scene.add(pl);
        const pts = []; for (let i = 0; i <= 96; i++) { const E = i / 96 * TAU; pts.push(new V3(R * a * (Math.cos(E) - e), 0, R * a * Math.sqrt(1 - e * e) * Math.sin(E)).applyAxisAngle(new V3(0, 1, 0), w).add(c)) }
        S.scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({color: 0x6a6a8a, transparent: true, opacity: .5})));
        S.systems.push(t => { const M = TAU * (t / T + k * .13); let E = M; for (let i = 0; i < 6; i++) E = M + e * Math.sin(E);   // Kepler's equation by iteration
          pl.position.set(R * a * (Math.cos(E) - e), 0, R * a * Math.sqrt(1 - e * e) * Math.sin(E)).applyAxisAngle(new V3(0, 1, 0), w).add(c); pl.rotation.y = t });
        thing(u.word, pl.position, .6, z, '3js', pl); if (k === 0) thing('orbit', () => pts[24], 1, z, '3js', null);
      }
    },
    globe(u, z) { const c = document.createElement('canvas'); c.width = 512; c.height = 256; const x = c.getContext('2d'); x.fillStyle = '#2f5f8a'; x.fillRect(0, 0, 512, 256); x.fillStyle = '#7fae6a';
      for (let i = 0; i < 90; i++) { x.beginPath(); x.arc(((i * 137) % 512), 40 + ((i * 59) % 176), 6 + (i * 13) % 22, 0, TAU); x.fill() }
      const r = u.small ? .5 : 1.4, g = new THREE.Mesh(new THREE.SphereGeometry(r, 32, 20), new THREE.MeshStandardMaterial({map: new THREE.CanvasTexture(c), roughness: .6})); g.position.set(u.x, u.small ? 1.4 : 2.2, u.z); g.rotation.z = .41; S.scene.add(g);
      const st = new THREE.Mesh(new THREE.CylinderGeometry(.1, .4, g.position.y - r, 10), std('#3a3530')); st.position.set(u.x, (g.position.y - r) / 2, u.z); S.scene.add(st); S.world.addBox(u.x, 0, u.z, .8, g.position.y, .8);
      S.systems.push(t => { g.rotation.y = t * .3 }); thing(u.word, g.position, r, z, '3js', g) },
    pendulum(u, z) { const pivot = new THREE.Group(); pivot.position.set(u.x, 7.5, u.z); S.scene.add(pivot); const wire = new THREE.Mesh(new THREE.CylinderGeometry(.01, .01, 7, 4), std('#888')); wire.position.y = -3.5; pivot.add(wire);
      const bob = new THREE.Mesh(new THREE.SphereGeometry(.3, 16, 12), std('#c9a040', {metalness: .8, roughness: .3})); bob.position.y = -7; pivot.add(bob);
      const ring = new THREE.Mesh(new THREE.RingGeometry(2.6, 2.8, 48), std('#c2362b', {side: THREE.DoubleSide})); ring.rotation.x = -Math.PI / 2; ring.position.set(u.x, .08, u.z); S.scene.add(ring);
      S.systems.push(t => { pivot.rotation.set(Math.sin(t * Math.sqrt(9.81 / 7)) * .3, t * .02, 0, 'YXZ') }) },
    tv(u, z) { const t = MC.texture('kandinsky'); const s = new THREE.Mesh(new THREE.PlaneGeometry(2, 1.2), new THREE.MeshBasicMaterial({map: t})); s.position.set(u.x, 1.6, u.z); s.rotation.y = -Math.PI / 2; S.scene.add(s); thing(u.word, s.position, 1, z, '3js', s) },
  };

  /* ---------- helpers for the systems ---------- */
  const SEA_Z = S0 => S0.data.seaZ, RIVER = S0 => S0.data.river;
  function zoneWorld(z, cx, cz, r, rect) {   // a view of the world limited to one zone, for crowds and flocks
    const [x0, z0, x1, z1] = rect || (cx != null ? [cx - r, cz - r, cx + r, cz + r] : z.rect), W = S.world;
    return {bounds: {x0, x1, z0, z1}, blocked: (...a) => W.blocked(...a), groundAt: (...a) => W.groundAt(...a), inside: (x, zz, p = 0) => x > x0 + p && x < x1 - p && zz > z0 + p && zz < z1 - p,
      spot: (a, b, c, d, rr = 1, rand) => W.spot(Math.max(a, x0), Math.min(b, x1), Math.max(c, z0), Math.min(d, z1), rr, rand), clearSpot: (...a) => W.clearSpot(...a)};
  }
  function particles(origin, n, color, size, height, spread = .6) {
    const g = new THREE.BufferGeometry(), p = new Float32Array(n * 3), s = []; for (let i = 0; i < n; i++) s.push([rnd(-spread, spread), rnd(0, height), rnd(-spread, spread), rnd(.4, 1.2)]);
    g.setAttribute('position', new THREE.BufferAttribute(p, 3)); const pts = new THREE.Points(g, new THREE.PointsMaterial({color, size: size * .2, transparent: true, opacity: .6, depthWrite: false})); S.scene.add(pts);
    S.systems.push((t, dt) => { for (let i = 0; i < n; i++) { const q = s[i]; q[1] += q[3] * dt; if (q[1] > height) q[1] = 0; p[i * 3] = origin.x + q[0] * (1 + q[1] * .3); p[i * 3 + 1] = origin.y + q[1]; p[i * 3 + 2] = origin.z + q[2] * (1 + q[1] * .3) } g.attributes.position.needsUpdate = true });
  }
  function clockFace(r, seg = 40) {
    const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'); const tex = new THREE.CanvasTexture(c);
    const draw = () => { const d = new Date(); x.fillStyle = '#f6f1e4'; x.beginPath(); x.arc(128, 128, 124, 0, TAU); x.fill(); x.strokeStyle = '#111'; x.lineWidth = 8; x.stroke();
      for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; x.fillStyle = '#111'; x.fillRect(128 + Math.sin(a) * 100 - 4, 128 - Math.cos(a) * 100 - 4, 8, 8) }
      const hand = (a, l, w) => { x.lineWidth = w; x.beginPath(); x.moveTo(128, 128); x.lineTo(128 + Math.sin(a) * l, 128 - Math.cos(a) * l); x.stroke() };
      hand((d.getHours() % 12 + d.getMinutes() / 60) / 12 * TAU, 60, 10); hand(d.getMinutes() / 60 * TAU, 92, 6); tex.needsUpdate = true };
    draw(); setInterval(draw, 20000);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 2, seg, seg), new THREE.MeshStandardMaterial({map: tex, transparent: true, alphaTest: .1, side: THREE.DoubleSide, roughness: .7}));
    x.globalCompositeOperation = 'source-over'; return m;
  }
  function personMesh(apron) { const g = new THREE.Group(), m = c => std(c); const body = new THREE.Mesh(new THREE.CylinderGeometry(.22, .2, 1.2, 10), m(apron)); body.position.y = 1.0; g.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(.14, 12, 10), m('#d8a07a')); head.position.y = 1.75; g.add(head); g.traverse(o => o.castShadow = true); return g }
  function landmark(kind, P) {
    const g = new THREE.Group(), M = c => std(c, {flatShading: true}), add = (geo, mat, x = 0, y = 0, zz = 0) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, zz); o.castShadow = true; g.add(o); return o };
    if (kind === 'spires') { add(new THREE.BoxGeometry(24, 14, 10), M('#efe6d8'), 0, 7); for (let i = -5; i <= 5; i++) add(new THREE.ConeGeometry(.6, 6 + (i % 2) * 3, 6), M('#efe6d8'), i * 2.2, 16 + (i % 2)); add(new THREE.ConeGeometry(1, 16, 8), M('#efe6d8'), 0, 22); add(new THREE.SphereGeometry(.7, 8, 6), M('#e0b030'), 0, 30.5) }
    else if (kind === 'lattice') { for (let k = 0; k < 4; k++) { const leg = add(new THREE.CylinderGeometry(.3, .9, 22, 4), M('#6a5a48'), Math.cos(k * TAU / 4 + .78) * 6, 9, Math.sin(k * TAU / 4 + .78) * 6); leg.lookAt(0, 30, 0); leg.rotateX(Math.PI / 2) }
      add(new THREE.CylinderGeometry(1.2, 4, 18, 4, 6, true), new THREE.MeshStandardMaterial({color: '#6a5a48', wireframe: true}), 0, 26); add(new THREE.CylinderGeometry(.3, 1.2, 10, 4), M('#6a5a48'), 0, 40) }
    else if (kind === 'needle') { add(new THREE.CylinderGeometry(1.4, 2.4, 34, 12), M('#d8d8d4'), 0, 17); add(new THREE.SphereGeometry(4.2, 20, 14), M('#9aa2aa'), 0, 36); add(new THREE.CylinderGeometry(.3, .5, 12, 6), M('#c8202a'), 0, 46) }
    else if (kind === 'basilica') { for (let i = 0; i < 6; i++) { const h = 22 + (i % 3) * 6; add(new THREE.CylinderGeometry(1, 1.6, h, 8), M('#d8b88a'), (i - 2.5) * 3.4, h / 2, (i % 2) * 3); add(new THREE.ConeGeometry(1.2, 5, 8), M(['#c8202a', '#2f7d3a', '#f2c230'][i % 3]), (i - 2.5) * 3.4, h + 2.5, (i % 2) * 3) } add(new THREE.BoxGeometry(22, 10, 8), M('#d8b88a'), 0, 5, -4) }
    else if (kind === 'minster') { add(new THREE.BoxGeometry(18, 12, 12), M('#b8483a'), 0, 6); for (const x of [-5, 5]) { add(new THREE.BoxGeometry(4.5, 26, 4.5), M('#b8483a'), x, 13, 5); add(new THREE.ConeGeometry(3.3, 9, 4), M('#2f5a4a'), x, 30.5, 5).rotation.y = .78 } }
    else if (kind === 'wheel') { const w = new THREE.Group(); w.position.y = 20; g.add(w); const rim = new THREE.Mesh(new THREE.TorusGeometry(16, .35, 6, 48), M('#c8202a')); w.add(rim);
      for (let i = 0; i < 15; i++) { const s = new THREE.Mesh(new THREE.BoxGeometry(.2, 32, .2), M('#c8202a')); s.rotation.z = i / 15 * Math.PI; w.add(s); const cab = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.8, 1.6), M('#b0302a')); cab.userData.a = i / 15 * TAU; w.add(cab) }
      for (const s of [-1, 1]) add(new THREE.BoxGeometry(.6, 22, .6), M('#c8202a'), s * 5, 10).rotation.z = s * .25;
      S.systems.push(t => { w.rotation.z = t * .05; w.children.forEach(c => { if (c.userData.a !== undefined) { const a = c.userData.a; c.position.set(Math.cos(a) * 16, Math.sin(a) * 16, 0); c.rotation.z = -w.rotation.z } }) }) }
    return g;
  }
  let WATER_MAT, SEA_MAT;
  function shaders() {
    WATER_MAT = col => { const m = new THREE.MeshStandardMaterial({color: col, roughness: .15, metalness: .2, transparent: true, opacity: .88});
      m.onBeforeCompile = sh => { sh.uniforms.t = S.timeU; sh.vertexShader = 'uniform float t;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed.z += sin(position.x*.35+t*1.7)*.05 + sin(position.y*.9+t*2.3)*.04;') }; return m };
    SEA_MAT = () => new THREE.ShaderMaterial({fog: true, transparent: true,
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {t: {value: 0}, seaZ: {value: S.data.seaZ}, c1: {value: hex('#1f5a8a')}, c2: {value: hex('#7fc8d8')}}]),
      vertexShader: [
        'uniform float t;', 'varying float h;', 'varying vec3 wp;', '#include <fog_pars_vertex>',
        'void main(){',
        '  vec3 p = position; wp = (modelMatrix * vec4(p, 1.)).xyz;',
        '  h = sin(wp.x*.08 + t*1.1)*.5 + sin(wp.z*.15 - t*1.6)*.35 + sin((wp.x+wp.z)*.3 + t*2.)*.12; p.y += h * .6;',
        '  vec4 mvPosition = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mvPosition;',
        '  #include <fog_vertex>', '}'].join('\n'),
      fragmentShader: [
        'uniform vec3 c1; uniform vec3 c2; uniform float t; uniform float seaZ;', 'varying float h;', 'varying vec3 wp;', '#include <fog_pars_fragment>',
        'void main(){',
        '  float shore = 1. - smoothstep(seaZ + 1., seaZ + 7., wp.z);',
        '  float foam = smoothstep(.55, .9, h) + shore * (.5 + .5 * sin(wp.x * .4 + t * 2.));',
        '  vec3 c = mix(c1, c2, clamp(h * .6 + .4, 0., 1.)); c = mix(c, vec3(1.), clamp(foam, 0., .8));',
        '  gl_FragColor = vec4(c, .95);', '  #include <fog_fragment>', '}'].join('\n')});
  }

  /* ---------- build everything ---------- */
  function build(ctx) {
    S = ctx; shaders();
    const D = S.data;
    // the ground: one canvas texture painted with each zone's ground colour, the roads and paths
    const W = D.bounds, PX = 2, c = document.createElement('canvas'); c.width = (W.x1 - W.x0) * PX; c.height = (W.z1 - W.z0) * PX; const g2 = c.getContext('2d');
    g2.fillStyle = '#8a9a6a'; g2.fillRect(0, 0, c.width, c.height);
    const R = ([x0, z0, x1, z1], col) => { g2.fillStyle = col; g2.fillRect((x0 - W.x0) * PX, (z0 - W.z0) * PX, (x1 - x0) * PX, (z1 - z0) * PX) };
    [...D.zones].sort((a, b) => area(b) - area(a)).forEach(z => R(z.rect, z.id === 'spiaggia' ? S.P(z).pal.path : S.P(z).pal.ground));
    for (const z of D.zones) if (z.indoor) R(z.rect, S.P(z).pal.path);
    for (let i = 0; i < 3000; i++) { g2.fillStyle = `rgba(${i % 2 ? '255,255,255' : '0,0,0'},.05)`; g2.fillRect(Math.random() * c.width, Math.random() * c.height, 3 + Math.random() * 8, 2 + Math.random() * 3) }   // brush grain
    for (const r of D.roads) R(r, '#4a4a50');
    const gt = new THREE.CanvasTexture(c); gt.encoding = THREE.sRGBEncoding; gt.anisotropy = 8;
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(W.x1 - W.x0 + 400, W.z1 - W.z0 + 400), std('#8a9a6a')); ground.rotation.x = -Math.PI / 2; ground.position.y = -.02; S.scene.add(ground);
    const field = new THREE.Mesh(new THREE.PlaneGeometry(W.x1 - W.x0, W.z1 - W.z0), new THREE.MeshStandardMaterial({map: gt, roughness: .95})); field.rotation.x = -Math.PI / 2; field.receiveShadow = true; S.scene.add(field);
    S.groundCanvas = c;
    for (const z of D.zones) for (const u of z.units) {
      const f = B[u.t]; if (!f) { console.warn('no builder for', u.t); continue }
      try { f(u, z, S.P(z)); count(z, u) } catch (e) { console.warn('build', z.id, u.t, e) }
    }
    return S;
  }
  const area = z => (z.rect[2] - z.rect[0]) * (z.rect[3] - z.rect[1]);
  function rebuildLandmark() { if (!S.landmark) return; const p = S.landmark.position.clone(); S.scene.remove(S.landmark); const z = S.data.zones.find(z => z.id === 'collina'); S.landmark = landmark(S.city.landmark, S.P(z)); S.landmark.position.copy(p); S.scene.add(S.landmark) }
  return {build, area, rebuildLandmark, signLines, board};
})();

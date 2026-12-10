/* ============ EXPLORE SITES — the cities' real Blender landmarks in place of the stand-in blocks ============
   Loads after host.js, explore.js, survey.js and pf-blender.js, and before after.js. ▶ on a city pin opens a walkable site
   built from that city's models (sites/<city>.zip, packed by tools/sites.py from pf-blender.zip): the named landmarks
   stand round a central plaza, each turned to face it, the street's own houses and blocks close the ring, its vehicles
   wait on the ring road and street furniture dots the plaza, and people and pigeons go about it. A planet opens its canvas centrepiece in its own palette.
   The sun is the real sun over the city now, the survey tools measure the real geometry, and the walls are the models'
   own colliders. The layout is a gathering of the city's sights, not its street plan: only Milan has a real-map zone,
   which ▶ opens in the Open World itself when Explore runs inside it.
   If a pack can't be loaded the kit's stand-in site opens instead. */
'use strict';
var SITE = {packs: {}, on: false, labels: [], post: null, life: []};

/* ---------- the packs ---------- */
function siteFetch(file) {
  if (SITE.packs[file]) return SITE.packs[file];
  return SITE.packs[file] = siteURL(file).then(u => fetch(u)).then(r => { if (!r.ok) throw new Error(file + ': ' + r.status); return r.arrayBuffer() }).then(async zip => {
    // a zip with one entry: read its local header, then inflate the entry in the browser
    const dv = new DataView(zip); if (dv.getUint32(0, true) !== 0x04034b50) throw new Error(file + ': not a zip');
    const method = dv.getUint16(8, true), size = dv.getUint32(18, true), at = 30 + dv.getUint16(26, true) + dv.getUint16(28, true), raw = new Uint8Array(zip, at, size);
    const ab = method === 0 ? raw.slice().buffer : await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer();
    const u = new Uint8Array(ab), n = new DataView(ab).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(u.subarray(4, 4 + n))), base = 4 + n + (-n & 3);
    return {models: head.models, buf: ab, base, geo: {}};
  }).catch(e => { delete SITE.packs[file]; throw e });
}
// where a pack lives: sites/<city>.zip, or the url sites/assets.json gives it (the published artifact keeps the packs as assets)
function siteURL(file) {
  SITE.map = SITE.map || fetch('sites/assets.json').then(r => r.ok ? r.json() : {}).catch(() => ({}));
  return SITE.map.then(m => m[file] || 'sites/' + file + '.zip');
}
function siteTables() { return SITE.tables || (SITE.tables = fetch('sites/materials.json').then(r => r.json()).then(t => { PFB.setTables(t); SITE.T = t; return t })) }
const pad4 = n => n + (-n & 3);
function siteGeo(pk, name, p) {   // one part: uint16 positions over its box, int8 normals, uint8 AO, indices
  const key = name + '.' + p[0]; if (pk.geo[key]) return pk.geo[key];
  const [part, v, ni, i32, off, lo, sz] = p; let o = pk.base + off;
  const q = new Uint16Array(pk.buf, o, v * 3); o += pad4(v * 6);
  const nr = new Int8Array(pk.buf, o, v * 3); o += pad4(v * 3);
  const ao = new Uint8Array(pk.buf, o, v); o += pad4(v);
  const ix = i32 ? new Uint32Array(pk.buf, o, ni) : new Uint16Array(pk.buf, o, ni);
  const pos = new Float32Array(v * 3), col = new Uint8Array(v * 3);
  for (let j = 0; j < v * 3; j++) pos[j] = lo[j % 3] + q[j] / 65535 * sz[j % 3];
  for (let j = 0; j < v; j++) col[j * 3] = col[j * 3 + 1] = col[j * 3 + 2] = ao[j];   // the AO baked in Blender, as a grey vertex colour
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(nr), 3, true));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3, true)); g.setIndex(new THREE.BufferAttribute(i32 ? new Uint32Array(ix) : new Uint16Array(ix), 1));
  g.computeBoundingSphere(); g.computeBoundingBox(); return pk.geo[key] = g;
}
function sitePlace(pk, name, o) {   // as PFB.place, from a pack
  const g = new THREE.Group(), prefix = name.split('.')[0], glow = ((SITE.T || {})[prefix] || {}).glow || {};
  for (const p of pk.models[name].parts) {
    const m = new THREE.Mesh(siteGeo(pk, name, p), PFB.material(prefix, p[0])); m.name = name + '.' + p[0];
    if (!/^glass/.test(p[0]) && !(p[0] in glow)) { m.castShadow = true; m.receiveShadow = true }
    g.add(m);
  }
  g.name = name; g.position.set(o.x, o.y || 0, o.z); g.rotation.y = o.ry || 0; g.scale.setScalar(o.s || 1); return g;
}
function siteWalls(pk, name, o, world) {   // as PFB.colliders: the fine voxel colliders where there are any, else the coarse walls
  const M = pk.models[name], V = M.vox || M.col || [], s = o.s || 1, c = Math.round(Math.cos(o.ry || 0)), sn = Math.round(Math.sin(o.ry || 0));
  const W = (lx, lz) => [o.x + (lx * c + lz * sn) * s, o.z + (-lx * sn + lz * c) * s];
  for (const [x0, x1, y0, y1, z0, z1] of V) { const a = W(x0, z0), b = W(x1, z1); if (y1 * s < .25) continue;   // flat paving: walk over it
    world.add(new THREE.Box3(new THREE.Vector3(Math.min(a[0], b[0]), y0 * s, Math.min(a[1], b[1])), new THREE.Vector3(Math.max(a[0], b[0]), y1 * s, Math.max(a[1], b[1])))) }
}
function siteBox(pk, name) {   // the model's extent in its own metres
  const b = [1e9, -1e9, 1e9, -1e9, 1e9, -1e9];
  for (const p of pk.models[name].parts) { const [, , , , , lo, sz] = p; for (let k = 0; k < 3; k++) { b[k * 2] = Math.min(b[k * 2], lo[k]); b[k * 2 + 1] = Math.max(b[k * 2 + 1], lo[k] + sz[k]) } }
  return {x0: b[0], x1: b[1], y1: b[3], z0: b[4], z1: b[5]};
}

/* ---------- the layout: sights round a plaza, the street's own buildings closing the ring ---------- */
const FILL = /\.(house|block|tower|shop|apt|hanok|haus|baixa|alfa|casa|pal|terrace|office|poly|siheyuan|ny|chh|yali|ringhiera|platte|stall_)\w*$/;
const RIDE = /\.(tram|cab|taxi|tuktuk|boat|dhoni|coach|colectivo|fiaker|bumboat|train|ferry|kiosk)$/;
function siteRect(b, ry) {   // the box a quarter-turned model covers, relative to its origin: [x0, x1, z0, z1]
  const q = Math.round(ry / (Math.PI / 2)) & 3;   // rotation.y maps local (x, z) to (x cos + z sin, -x sin + z cos)
  return [[b.x0, b.x1, b.z0, b.z1], [b.z0, b.z1, -b.x1, -b.x0], [-b.x1, -b.x0, -b.z1, -b.z0], [-b.z1, -b.z0, b.x0, b.x1]][q];
}
function siteLayout(pk, names) {
  const sights = [], fill = [], ride = [];
  for (const n of names) (SITE_NAMES[n] ? sights : FILL.test(n) ? fill : RIDE.test(n) ? ride : sights).push(n);
  const placed = [[-22, 22, -22, 22]], gap = 9, out = [];   // the plaza stays open
  const fits = r => placed.every(p => r[1] + gap < p[0] || r[0] - gap > p[1] || r[3] + gap < p[2] || r[2] - gap > p[3]);
  const face = (x, z) => { let best = 0, bd = -2; for (const ry of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) { const d = (Math.sin(ry) * -x + Math.cos(ry) * -z) / (Math.hypot(x, z) || 1); if (d > bd) { bd = d; best = ry } } return best };   // the model's +z (its front) towards the plaza
  const area = n => { const b = siteBox(pk, n); return (b.x1 - b.x0) * (b.z1 - b.z0) };
  sights.sort((a, b) => area(b) - area(a));
  sights.forEach((n, k) => {
    const b = siteBox(pk, n);
    for (let r = 30 + Math.max(b.x1 - b.x0, b.z1 - b.z0) / 2; r < 3000; r += 8) {
      const steps = Math.max(8, Math.round(r / 10)); let hit = null;
      for (let s = 0; s < steps && !hit; s++) {
        const a = (k * 2.39996 + s / steps * 6.2832) % 6.2832, x = Math.round(Math.sin(a) * r), z = Math.round(-Math.cos(a) * r), ry = face(x, z), rr = siteRect(b, ry);
        const R = [x + rr[0], x + rr[1], z + rr[2], z + rr[3]]; if (fits(R)) hit = {n, x, z, ry, b, R};
      }
      if (hit) { placed.push(hit.R); out.push(hit); break }
    }
  });
  // a square ring road round the sights, its vehicles parked on it, and the street's own buildings lining its far side
  let ext = 40; for (const p of placed) ext = Math.max(ext, -p[0], p[1], -p[2], p[3]);
  const road = Math.ceil(ext + 10), rides = [];
  ride.forEach((n, j) => { const side = j % 4, t = ((j >> 2) * .37 + .2) % 1 * 2 - 1, ry = [Math.PI / 2, 0, Math.PI / 2, 0][side];
    const x = [t * road * .8, road, -t * road * .8, -road][side], z = [-road, t * road * .8, road, -t * road * .8][side]; rides.push({n, x, z, ry, b: siteBox(pk, n)}) });
  const R0 = road + 9;
  if (fill.length) {
    let j = 0;
    for (let side = 0; side < 4; side++) {   // north, east, south, west; each house fronts the road (its +z inwards)
      const ry = [0, -Math.PI / 2, Math.PI, Math.PI / 2][side];
      for (let u = -R0; u < R0;) { const n = fill[j++ % fill.length], b = siteBox(pk, n), w = Math.max(4, b.x1 - b.x0), d = b.z1 - b.z0;
        if (u + w > R0 + 2) break; const c = u + w / 2 - (b.x0 + b.x1) / 2, o = R0 + b.z1;   // the front edge on the line R0
        const [x, z] = [[c, -o], [o, c], [-c, o], [-o, -c]][side]; out.push({n, x, z, ry, b, fill: true}); u += w + 2.5 }
    }
    ext = R0 + 45;
  } else ext = R0 + 10;
  return {out, rides, ext, road};
}

/* ---------- the site ---------- */
async function siteStart(i, file) {
  const s = SCENARIOS[i], city = TCITY[i], planet = i < 12, pal = s.card || [0xc8bca8, 0x8a7a60, 0x4a5a6a];
  toast(`LOADING ${s.name}…`); $('hudName').textContent = s.name;
  const [pk, urb] = await Promise.all([siteFetch(file), siteFetch('urban').catch(() => null), siteTables()]);
  levelIdx = i; scene = new THREE.Scene(); seed(4242 + i);
  let names = Object.keys(pk.models);
  if (planet) names = [names[i] || names[0]];   // a canvas: its own centrepiece alone
  const lay = planet ? {out: [{n: names[0], x: 0, z: -40, ry: 0, b: siteBox(pk, names[0])}], rides: [], ext: 160, road: 0} : siteLayout(pk, names);
  const E = Math.ceil(lay.ext / 10) * 10; BOUNDS = {x0: -E, x1: E, z0: -E, z1: E};
  const world = new PFM.World({bounds: BOUNDS});
  const skyC = planet ? pal[pal.length - 1] : 0x9cc4e4;
  const sky = new THREE.Mesh(new THREE.SphereGeometry(E * 3.2, 24, 16), new THREE.MeshBasicMaterial({color: skyC, side: THREE.BackSide, fog: false})); scene.add(sky);
  scene.fog = new THREE.Fog(skyC, E * .9, E * 3); scene.add(new THREE.HemisphereLight(0xdfefff, 0x8a7a60, .7));
  const sun = new THREE.DirectionalLight(0xfff1d8, 1.25); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, {left: -150, right: 150, top: 150, bottom: -150, near: 1, far: 700}); sun.shadow.bias = -.0005; scene.add(sun, sun.target);
  const sunDir = new THREE.Vector3(.5, .8, .3).normalize();
  if (city) { const p = xpSunPos(Date.now(), city.lat, city.lon), r = Math.PI / 180, alt = Math.max(8, p.alt) * r, az = p.az * r; sunDir.set(Math.sin(az) * Math.cos(alt), Math.sin(alt), -Math.cos(az) * Math.cos(alt)).normalize(); if (p.alt < 0) sun.intensity = .4 }
  const flat = c => new THREE.MeshStandardMaterial({color: c, roughness: .9});
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(E * 6, E * 6), flat(planet ? pal[0] : 0xa39883)); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
  if (!planet) {
    const plaza = new THREE.Mesh(new THREE.CircleGeometry(24, 48), flat(0xd8cdb6)); plaza.rotation.x = -Math.PI / 2; plaza.position.y = .02; plaza.receiveShadow = true; scene.add(plaza);
    const asph = flat(0x55524c), R = lay.road; for (const [x, z, w, d] of [[0, -R, 2 * R + 8, 8], [0, R, 2 * R + 8, 8], [-R, 0, 8, 2 * R - 8], [R, 0, 8, 2 * R - 8]]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), asph); m.rotation.x = -Math.PI / 2; m.position.set(x, .03, z); m.receiveShadow = true; scene.add(m) }
  }
  const marks = [];
  for (const m of lay.out) {
    scene.add(sitePlace(pk, m.n, m)); siteWalls(pk, m.n, m, world);
    const nm = SITE_NAMES[m.n]; if (nm) marks.push({n: nm, sub: m.n, x: m.x, z: m.z, y: Math.min(m.b.y1, 60) + 4});
  }
  for (const m of lay.rides) scene.add(sitePlace(pk, m.n, m));
  if (urb && !planet) {   // street furniture round the plaza
    const furn = Object.keys(urb.models).filter(n => !/manhole|pigeon/.test(n));
    for (let j = 0; j < 18; j++) { const a = j / 18 * 6.2832, n = furn[j % furn.length]; scene.add(sitePlace(urb, n, {x: Math.sin(a) * 25.5, z: -Math.cos(a) * 25.5, ry: -a})) }
  }
  L = {sky, sun, sunDir, marks, world};
  S = {name: planet ? s.name : `${s.name} · ${lay.out.filter(m => SITE_NAMES[m.n]).length} SIGHTS`};
  sun.position.copy(sunDir).multiplyScalar(220); sun.target.position.set(0, 0, 0);
  walker = new PFM.Walker(world, camera); walker.place(0, 0, planet ? 30 : 16, 0);
  if (!controls) controls = new PFM.Controls(renderer.domElement, walker, {layout: 'wasd'}); else controls.w = walker;
  SITE.life = planet ? [] : [new PFM.Crowd(scene, world, {n: 18, walkers: [walker], range: 45}), new PFM.Flock(scene, world, {flocks: 2, size: 10, walkers: [walker]})];   // people about, pigeons to scatter
  siteLabels(marks);
  $('menu').hidden = true; $('gl').hidden = false; $('hud').hidden = false; $('end').hidden = true;
  $('hudName').textContent = S.name;
  $('hudSun').textContent = city ? sunLine(city) + ' The sights are gathered round one plaza; this is not the street plan.' : 'A canvas: no place on Earth, so a fixed painted light.';
  if (!SITE.post && typeof PFB.Post === 'function') try { SITE.post = new PFB.Post(renderer) } catch (e) { SITE.post = null }
  SITE.on = true; state = 'play'; clearTimeout(toastT); $('msg').style.opacity = 0;
}
function siteLabels(marks) {
  let box = $('siteLbl'); if (!box) { box = document.createElement('div'); box.id = 'siteLbl'; document.querySelector('.pf-explore-layer').append(box) }
  box.replaceChildren(); SITE.labels = marks.map(m => { const e = document.createElement('div'); e.className = 'slbl'; e.textContent = m.n; box.append(e); return {m, e, v: new THREE.Vector3(m.x, m.y, m.z)} });
}
(function () {
  const st = document.createElement('style');
  st.textContent = `#siteLbl{position:fixed;inset:0;pointer-events:none;z-index:52}#siteLbl .slbl{position:absolute;transform:translate(-50%,-100%);font:700 12px/1 var(--display,sans-serif);letter-spacing:.06em;
color:#fff;background:rgba(13,14,18,.62);border:1px solid rgba(242,194,48,.55);padding:4px 7px;white-space:nowrap}#gl[hidden]~#siteLbl{display:none}`;
  document.head.appendChild(st);
})();

/* ---------- hooks into the kit ---------- */
function siteFile(i) { if (i < 12) return 'canvas'; const t = TCITY[i]; return t && SITE_FILES[t.code] || null }
function siteParent() { try { return window.parent !== window && window.parent.openWorldExplore || null } catch (e) { return null } }
(function () {
  const standIn = startLevel;
  startLevel = function (i) {
    const t = TCITY[i], P = siteParent(), surveying = typeof SV !== 'undefined' && SV.pending === i;
    if (!surveying && t && P && P.hasZone && P.hasZone(t.code)) { P.play(i, t); return }   // Milan: the real-map zone in the Open World
    const file = siteFile(i); SITE.on = false;
    if (!file) return standIn(i);
    siteStart(i, file).catch(e => { console.warn(e); toast('SITE UNAVAILABLE · STAND-IN'); const C = window.EXPLORE_CONFIG || {}, f = C.onPlay; C.onPlay = null; try { standIn(i) } finally { C.onPlay = f } });
  };
  // xpPlay() asks for the pointer lock straight after startLevel(): skip it while a site is still loading or when ▶ went
  // to the Open World, so the mouse isn't captured by a page that isn't showing (click the view to look round)
  const grab = lock; lock = function () { if (state === 'play') grab() };
  const back = toMenu; toMenu = function () { SITE.on = false; const b = $('siteLbl'); if (b) b.replaceChildren(); return back.apply(this, arguments) };
  // the render: the game's finish on the real sites, and the labels over the sights
  frame = function (t) {
    requestAnimationFrame(frame); const dt = Math.min(.05, (t - last) / 1000); last = t;
    if (state === 'menu' || !walker) return;
    if (state === 'play') { walker.update(dt, controls.intent(dt)); if (SITE.on) for (const o of SITE.life || []) o.update(dt, t / 1000) }
    L.sun.position.copy(walker.pos).addScaledVector(L.sunDir, 220); L.sun.target.position.copy(walker.pos); L.sun.target.updateMatrixWorld();
    if (SITE.on && SITE.post) SITE.post.render(scene, camera); else renderer.render(scene, camera);
    if (SITE.on) { const w = innerWidth, h = innerHeight;
      for (const l of SITE.labels) { const d = camera.position.distanceTo(l.v), q = l.v.clone().project(camera), vis = q.z < 1 && d < 260 && Math.abs(q.x) < 1.1 && Math.abs(q.y) < 1.1;
        l.e.hidden = !vis; if (vis) { l.e.style.left = ((q.x + 1) / 2 * w) + 'px'; l.e.style.top = ((1 - q.y) / 2 * h) + 'px'; l.e.style.opacity = Math.max(.35, 1 - d / 260) } } }
  };
  // survey files: through the Open World's download permission when Explore runs inside it
  const save = svSave; svSave = function (name, data, type) {
    let c = null; try { c = !window.claude && window.parent !== window && window.parent.claude } catch (e) {}
    if (!c || !c.use) return save(name, data, type);
    const blob = typeof data === 'string' && data.startsWith('data:') ? (() => { const [hd, b] = data.split(','), bin = atob(b), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return new Blob([u], {type: hd.slice(5).split(';')[0]}) })() : new Blob([data], {type});
    c.use('downloads').then(d => d ? d.save({filename: name, data: blob}).catch(e => { if (e && e.code !== 'declined') toast('SAVE UNAVAILABLE HERE') }) : save(name, data, type)).catch(() => save(name, data, type));
  };
})();

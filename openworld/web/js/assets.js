/* ============ Assets: the Blender meshes and the Motion Canvas sprite sheets ============
   BL  loads Painted Front's Blender format (p float32 positions, n int8 normals, a uint8 baked AO, i indices),
       from both the foundation's props and openworld/blender/build_props.py.
   MC  plays the sprite sheets rendered from openworld/motion as animated textures. */
'use strict';
const BL = (() => {
  const models = {}, geo = {}, mats = {};
  const b64 = s => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u };
  // material colours by the key's last part (the Blender material name)
  const COL = {bark: 0x6a4a32, leaf: 0x4f7a3a, stone: 0x9a958a, glow: 0xfff2c0, metal: 0x50545a, wood: 0x9a6a42, body: 0x3f6f8f, dark: 0x2a2e36, iron: 0x3a3d42,
    green: 0x2f6a3a, gold: 0xc9a040, red: 0xb8302a, steel: 0x9aa0a8, bike1: 0x2f5fa8, bike2: 0xc8402a, bike3: 0xe0b030, soil: 0x5a4030, ad: 0xe8dcc0, glassp: 0x9fc8d8,
    mag1: 0xd8342b, mag2: 0x2f4fa8, mag3: 0xf2c230, cloth: 0xf4f1ea, awningA: 0xe2674a, awningB: 0xf4efe2, crate: 0xb88a5a, shelf: 0xe8e4dc, packA: 0xd8342b, packB: 0x2f6fa8,
    packC: 0xf2c230, packD: 0x3f8f5a, glass: 0x6f9f8a, ceramic: 0xf4f0e6, crust: 0xc8843a, crumb: 0xf0d8a8, canvas: 0xf7f3ea, hull: 0x2f4f7a, orange: 0xf08a24, yellow: 0xf2d040};
  async function load(url) { try { const r = await fetch(url); if (r.ok) Object.assign(models, await r.json()) } catch (e) { console.warn('BL', url, e) } }
  function geometry(key) {
    if (geo[key]) return geo[key]; const m = models[key]; if (!m) return null;
    const g = new THREE.BufferGeometry(), p = b64(m.p), n = b64(m.n), a = b64(m.a), ix = b64(m.i), c = new Uint8Array(m.v * 3);
    for (let i = 0; i < m.v; i++) c[i * 3] = c[i * 3 + 1] = c[i * 3 + 2] = a[i];
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p.buffer), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(n.buffer), 3, true));
    g.setAttribute('color', new THREE.BufferAttribute(c, 3, true));
    g.setIndex(new THREE.BufferAttribute(m.i32 ? new Uint32Array(ix.buffer) : new Uint16Array(ix.buffer), 1));
    g.computeBoundingBox(); g.computeBoundingSphere(); return geo[key] = g;
  }
  function material(part, flat) {
    const k = part + (flat ? '/f' : ''); if (mats[k]) return mats[k];
    const glow = part === 'glow', glass = part === 'glass' || part === 'glassp';
    return mats[k] = new THREE.MeshStandardMaterial({color: COL[part] ?? 0xb0a898, vertexColors: true, roughness: glass ? .15 : .8, metalness: part === 'steel' || part === 'iron' ? .3 : 0,
      emissive: glow ? 0xffe8a0 : 0, emissiveIntensity: glow ? .9 : 0, transparent: glass, opacity: glass ? .75 : 1, flatShading: !!flat});
  }
  /* a prop: every "<prefix>.<material>" mesh as one group; the foundation's keys are like prop.tree.bark, ours like table.wood */
  function prop(prefix, flat) {
    const g = new THREE.Group(); let n = 0;
    for (const key in models) if (key.startsWith(prefix + '.') && key.split('.').length === prefix.split('.').length + 1) {
      const mesh = new THREE.Mesh(geometry(key), material(key.split('.').pop(), flat)); mesh.castShadow = mesh.receiveShadow = true; mesh.userData.part = key.split('.').pop(); g.add(mesh); n++;
    }
    return n ? g : null;
  }
  return {load, prop, models, geometry};
})();

const MC = (() => {
  let man = null; const tex = {}, users = [];
  async function load(base) {
    try { man = await (await fetch(base + 'manifest.json')).json(); man.base = base } catch (e) { console.warn('MC', e); return }
    const L = new THREE.TextureLoader();   // wait for every sheet, so each clone made later already has its image
    await Promise.all(Object.entries(man.sheets).map(([n, f]) => new Promise(r => L.load(base + f, t => { t.encoding = THREE.sRGBEncoding; tex[n] = t; r() }, undefined, () => r()))));
  }
  /* one texture per use, all sharing the image: each canvas can run at its own phase */
  function texture(name) {
    if (!man || !man.sheets[name]) return null;
    if (!tex[name]) return null;
    const t = tex[name].clone(); t.needsUpdate = true; t.repeat.set(1 / man.cols, 1 / Math.ceil(man.frames / man.cols));
    const u = {t, ph: Math.random() * man.frames}; users.push(u);
    return t;
  }
  function tick(time) {
    if (!man) return; const rows = Math.ceil(man.frames / man.cols);
    for (const u of users) { const f = Math.floor(time * man.fps + u.ph) % man.frames; u.t.offset.set((f % man.cols) / man.cols, 1 - (Math.floor(f / man.cols) + 1) / rows)}
  }
  const sheetURL = name => man && man.sheets[name] ? man.base + man.sheets[name] : null;
  return {load, texture, tick, sheetURL, get manifest() { return man }};
})();

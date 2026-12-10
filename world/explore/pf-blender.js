/* ============ PF BLENDER — Painted Front's Blender → three.js pipeline as one reusable module (three.js r128) ============
   The game's Blender scripts (blender/build_*.py) model every landmark, airport, prop and street object, bake ambient
   occlusion into the vertices, and export them as JSON. This module turns that JSON back into three.js meshes exactly as
   the game does, and adds the game's render finish.

   Model file format: one JSON object, key → entry.
     "<prefix>.<model>.<part>"  a mesh. {v: vertex count, p: base64 Float32 xyz, n: base64 Int8 normals (normalised),
                                a: base64 Uint8 ambient occlusion per vertex, i: base64 indices (Uint16, or Uint32 if i32)}
                                <part> names the material, looked up in materials.json under <prefix>.
     "<prefix>.<model>.col"     coarse walls: [[x0, x1, y0, y1, z0, z1], ...] in the model's own metres
     "<prefix>.<model>.vox"     fine colliders from the real geometry (blender/voxcols.py), same layout
     "<prefix>.<model>.meta"    anything else the model needs (e.g. a weapon's length)
   Units are metres; +y is up; north is -z.

   PFB.load(url)                        fetch a model file and merge it in (returns a promise)
   PFB.add(json)                        merge an object you already have
   PFB.models() / PFB.parts(name)       what is loaded: model names ("mil.duomo") / their part keys
   PFB.geometry(key)                    the decoded BufferGeometry for one part (cached)
   PFB.material(prefix, part, o)        the game's material for that part (glows are unlit, glass is clear, the rest
                                        keep their baked AO through vertex colours); o.pbr adds the stone/metal detail
   PFB.place(name, o)                   a THREE.Group with every part of the model: o = {x, y, z, ry, s, tint: {part: colour}}
   PFB.colliders(name, o)               the model's colliders as THREE.Box3 in world space (same o; ry in quarter turns)
   PFB.setTables(json)                  the material tables (runtime/materials.json); PFB.loadTables(url) fetches them
   PFB.setDetail({stoneA, stoneN, metalA, metalN})   urls of the tiling detail textures (textures/)
   new PFB.Post(renderer)               bloom, filmic grading, vignette, grain, MSAA or FXAA; .render(scene, camera);
                                        .mode = 'cinematic' | 'clean' | 'off'; .grade(fogColour, sunColour) */
var PFB = (function () {
  'use strict';
  const M = {}, G = {}, MAT = {}; let TAB = {}, DETAIL = null, detailTex = null;
  const u8 = s => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u };

  function add(j) { Object.assign(M, j); return api }
  function load(url) { return fetch(url).then(r => { if (!r.ok) throw new Error(url + ': ' + r.status); return r.json() }).then(add) }
  function setTables(t) { TAB = t; return api }
  function loadTables(url) { return fetch(url).then(r => r.json()).then(setTables) }
  function setDetail(urls) { DETAIL = urls; detailTex = null; return api }
  const isMesh = k => !/\.(col|vox|meta)$/.test(k) && M[k] && M[k].p;
  function models() { const s = new Set(); for (const k in M) if (isMesh(k)) s.add(k.slice(0, k.lastIndexOf('.'))); return [...s].sort() }
  function parts(name) { return Object.keys(M).filter(k => k.startsWith(name + '.') && isMesh(k) && k.indexOf('.', name.length + 1) < 0) }

  function geometry(key) {
    if (G[key]) return G[key]; const m = M[key]; if (!m) return null;
    const g = new THREE.BufferGeometry(), v = +m.v, p = u8(m.p), n = u8(m.n), a = u8(m.a), ix = u8(m.i), c = new Uint8Array(v * 3);
    for (let i = 0; i < v; i++) c[i * 3] = c[i * 3 + 1] = c[i * 3 + 2] = a[i];   // AO baked in Blender, carried as a grey vertex colour
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p.buffer), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(n.buffer), 3, true));
    g.setAttribute('color', new THREE.BufferAttribute(c, 3, true));
    const big = m.i32 === true || m.i32 === 'True' || m.i32 === 1;
    g.setIndex(new THREE.BufferAttribute(big ? new Uint32Array(ix.buffer) : new Uint16Array(ix.buffer), 1));
    g.computeBoundingSphere(); g.computeBoundingBox(); g.userData.key = key; return G[key] = g;
  }

  function detail() {
    if (detailTex || !DETAIL) return detailTex; const ld = new THREE.TextureLoader(); detailTex = {};
    for (const k in DETAIL) { const t = ld.load(DETAIL[k]); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; detailTex[k] = t }
    return detailTex;
  }
  // the same rules as the game's blMats(): glows unlit, glass clear and double-sided, everything else lit with its AO
  function material(prefix, part, o = {}) {
    const k = prefix + '.' + part + (o.pbr ? '+' : ''); if (MAT[k]) return MAT[k];
    const T = TAB[prefix] || {mat: {}, glow: {}}, tab = T.mat || {}, glow = T.glow || {};
    if (glow[part] !== undefined) return MAT[k] = new THREE.MeshBasicMaterial({color: glow[part]});
    if (part.startsWith('glass')) return MAT[k] = new THREE.MeshStandardMaterial({color: tab[part] ? tab[part][0] : 0xcfe0e8, roughness: .05, metalness: .3, transparent: true, opacity: tab[part] && tab[part][3] || .3, depthWrite: false, side: THREE.DoubleSide});
    const d = tab[part] || [0x999999, .8], flat = part === 'lawn' || part === 'gravel';
    const m = new THREE.MeshStandardMaterial({color: d[0], roughness: d[1], metalness: d[2] || 0, vertexColors: !flat, side: THREE.DoubleSide});
    const t = o.pbr && detail(); if (t && t.stoneA) { const metal = m.metalness > .45; m.map = metal ? t.metalA : t.stoneA; m.normalMap = metal ? t.metalN : t.stoneN; const s = metal ? .35 : .55; m.normalScale.set(s, s) }
    if (part === 'water' || part === 'pool') m.userData.water = true;
    return MAT[k] = m;
  }

  function place(name, o = {}) {
    const g = new THREE.Group(), prefix = name.split('.')[0], tint = o.tint || {}, glow = (TAB[prefix] || {}).glow || {};
    for (const key of parts(name)) {
      const part = key.slice(name.length + 1);
      const mat = tint[part] !== undefined ? new THREE.MeshStandardMaterial({color: tint[part], roughness: .8, vertexColors: true, side: THREE.DoubleSide}) : material(prefix, part, o);
      const m = new THREE.Mesh(geometry(key), mat); m.name = key;
      if (glow[part] === undefined && !part.startsWith('glass') && o.shadows !== false) { m.castShadow = true; m.receiveShadow = true }
      g.add(m);
    }
    g.name = name; g.position.set(o.x || 0, o.y || 0, o.z || 0); g.scale.setScalar(o.s || 1); g.rotation.y = o.ry || 0; return g;
  }

  function colliders(name, o = {}) {
    const V = M[name + '.vox'] || M[name + '.col'] || [], x = o.x || 0, y = o.y || 0, z = o.z || 0, s = o.s || 1, ry = o.ry || 0;
    const c = Math.round(Math.cos(ry)), sn = Math.round(Math.sin(ry)), W = (lx, lz) => [x + (lx * c + lz * sn) * s, z + (-lx * sn + lz * c) * s];
    return V.map(([x0, x1, y0, y1, z0, z1]) => { const a = W(x0, z0), b = W(x1, z1);
      return new THREE.Box3(new THREE.Vector3(Math.min(a[0], b[0]), y + y0 * s, Math.min(a[1], b[1])), new THREE.Vector3(Math.max(a[0], b[0]), y + y1 * s, Math.max(a[1], b[1]))) });
  }

  /* ---------- the render finish (the game's src/post.js, without its globals) ---------- */
  const VS = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';
  const pm = (fs, uniforms) => new THREE.ShaderMaterial({vertexShader: VS, fragmentShader: fs, uniforms, depthTest: false, depthWrite: false, toneMapped: false});
  class Post {
    constructor(renderer, o = {}) {
      this.r = renderer; this.mode = o.mode || 'cinematic'; this.w = 0; this.h = 0;
      try { const gl = renderer.getContext(), d = gl.getExtension('WEBGL_debug_renderer_info'), nm = d ? gl.getParameter(d.UNMASKED_RENDERER_WEBGL) : ''; if (!o.mode && /swiftshader|llvmpipe|software/i.test(nm)) this.mode = 'off' } catch (e) {}
      const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); q.frustumCulled = false; this.quad = q; this.scene = new THREE.Scene(); this.scene.add(q); this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
      this.ms = !!(renderer.capabilities.isWebGL2 && THREE.WebGLMultisampleRenderTarget);
      this.bright = pm(`uniform sampler2D tDiffuse;uniform float uTh;varying vec2 vUv;void main(){vec3 c=texture2D(tDiffuse,vUv).rgb;float l=dot(c,vec3(.2126,.7152,.0722));gl_FragColor=vec4(c*smoothstep(uTh,uTh+.15,l),1.);}`, {tDiffuse: {value: null}, uTh: {value: .8}});
      this.blur = pm(`uniform sampler2D tDiffuse;uniform vec2 uDir;varying vec2 vUv;void main(){vec3 s=texture2D(tDiffuse,vUv).rgb*.227;s+=(texture2D(tDiffuse,vUv+uDir*1.385).rgb+texture2D(tDiffuse,vUv-uDir*1.385).rgb)*.316;
        s+=(texture2D(tDiffuse,vUv+uDir*3.231).rgb+texture2D(tDiffuse,vUv-uDir*3.231).rgb)*.07;gl_FragColor=vec4(s,1.);}`, {tDiffuse: {value: null}, uDir: {value: new THREE.Vector2()}});
      this.comp = pm(`uniform sampler2D tDiffuse,tB1,tB2;uniform vec2 uPx;uniform float uBloom,uCon,uSat,uVig,uGrain,uTime,uFxaa;uniform vec3 uLo,uHi;varying vec2 vUv;
        float rnd(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
        vec3 fxaa(vec2 uv){vec3 nw=texture2D(tDiffuse,uv+vec2(-1.,-1.)*uPx).rgb,ne=texture2D(tDiffuse,uv+vec2(1.,-1.)*uPx).rgb,sw=texture2D(tDiffuse,uv+vec2(-1.,1.)*uPx).rgb,se=texture2D(tDiffuse,uv+vec2(1.,1.)*uPx).rgb,m=texture2D(tDiffuse,uv).rgb;
          vec3 L=vec3(.299,.587,.114);float a=dot(nw,L),b=dot(ne,L),c=dot(sw,L),d=dot(se,L),e=dot(m,L),lo=min(e,min(min(a,b),min(c,d))),hi=max(e,max(max(a,b),max(c,d)));
          vec2 dir=vec2(-((a+b)-(c+d)),((a+c)-(b+d)));float r=1./(min(abs(dir.x),abs(dir.y))+max((a+b+c+d)*.03125,1./128.));dir=clamp(dir*r,-8.,8.)*uPx;
          vec3 A=.5*(texture2D(tDiffuse,uv+dir*(1./3.-.5)).rgb+texture2D(tDiffuse,uv+dir*(2./3.-.5)).rgb),B=A*.5+.25*(texture2D(tDiffuse,uv-dir*.5).rgb+texture2D(tDiffuse,uv+dir*.5).rgb);
          float lb=dot(B,L);return (lb<lo||lb>hi)?A:B;}
        void main(){vec3 c=uFxaa>.5?fxaa(vUv):texture2D(tDiffuse,vUv).rgb;
          float l0=dot(c,vec3(.2126,.7152,.0722));c+=(texture2D(tB1,vUv).rgb*.6+texture2D(tB2,vUv).rgb*.5)*uBloom*(1.-l0)*(1.-l0);
          c=clamp(c,0.,1.);c=mix(c,c*c*(3.-2.*c),uCon);float l=dot(c,vec3(.2126,.7152,.0722));c=mix(vec3(l),c,uSat);
          c+=(uLo-l)*.05*(1.-l)+(uHi-.5)*.05*l;float d=distance(vUv,vec2(.5));c*=1.-uVig*smoothstep(.38,.9,d);
          c+=(rnd(vUv*vec2(1731.,977.)+uTime)-.5)*uGrain;gl_FragColor=vec4(c,1.);}`,
        {tDiffuse: {value: null}, tB1: {value: null}, tB2: {value: null}, uPx: {value: new THREE.Vector2()}, uBloom: {value: .5}, uCon: {value: .22}, uSat: {value: 1.08}, uVig: {value: .28}, uGrain: {value: .014},
          uTime: {value: 0}, uFxaa: {value: 0}, uLo: {value: new THREE.Vector3(.5, .5, .5)}, uHi: {value: new THREE.Vector3(.5, .5, .5)}});
    }
    grade(fog, sun) { const c = new THREE.Color(), u = this.comp.uniforms; if (fog !== undefined) { c.set(fog); u.uLo.value.set(c.r, c.g, c.b) } if (sun !== undefined) { c.set(sun); u.uHi.value.set(c.r, c.g, c.b) } return this }
    targets() {
      const v = this.r.getDrawingBufferSize(new THREE.Vector2()), w = v.x, h = v.y; if (this.rt && w === this.w && h === this.h) return; this.w = w; this.h = h;
      for (const k of ['rt', 'b1', 'b1t', 'b2', 'b2t']) if (this[k]) this[k].dispose();
      const o = {minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, format: THREE.RGBAFormat};
      this.rt = this.ms ? new THREE.WebGLMultisampleRenderTarget(w, h, Object.assign({samples: 4}, o)) : new THREE.WebGLRenderTarget(w, h, o);
      const q = d => new THREE.WebGLRenderTarget(Math.max(1, w >> d), Math.max(1, h >> d), Object.assign({depthBuffer: false}, o));
      this.b1 = q(2); this.b1t = q(2); this.b2 = q(3); this.b2t = q(3);
    }
    pass(mat, target) { this.quad.material = mat; this.r.setRenderTarget(target); this.r.render(this.scene, this.cam) }
    render(scene, camera) {
      const r = this.r; if (this.mode === 'off') { r.setRenderTarget(null); r.render(scene, camera); return }
      this.targets(); const u = this.comp.uniforms, cine = this.mode === 'cinematic';
      r.setRenderTarget(this.rt); r.clear(); r.render(scene, camera);
      this.bright.uniforms.tDiffuse.value = this.rt.texture; this.pass(this.bright, this.b1);
      for (const [a, t, s] of [[this.b1, this.b1t, 2], [this.b2, this.b2t, 3]]) {
        if (s === 3) { this.blur.uniforms.tDiffuse.value = this.b1.texture; this.blur.uniforms.uDir.value.set(0, 0); this.pass(this.blur, this.b2) }
        const W = Math.max(1, this.w >> s), H = Math.max(1, this.h >> s);
        this.blur.uniforms.tDiffuse.value = a.texture; this.blur.uniforms.uDir.value.set(1 / W, 0); this.pass(this.blur, t);
        this.blur.uniforms.tDiffuse.value = t.texture; this.blur.uniforms.uDir.value.set(0, 1 / H); this.pass(this.blur, a);
      }
      u.tDiffuse.value = this.rt.texture; u.tB1.value = this.b1.texture; u.tB2.value = this.b2.texture; u.uPx.value.set(1 / this.w, 1 / this.h);
      u.uFxaa.value = this.ms ? 0 : 1; u.uBloom.value = cine ? .5 : .3; u.uVig.value = cine ? .28 : 0; u.uGrain.value = cine ? .014 : 0; u.uCon.value = cine ? .22 : .14; u.uTime.value = (u.uTime.value + .618) % 100;
      this.pass(this.comp, null);
    }
  }

  const api = {load, add, models, parts, geometry, material, place, colliders, setTables, loadTables, setDetail, Post, raw: M};
  return api;
})();
if (typeof module !== 'undefined') module.exports = PFB;

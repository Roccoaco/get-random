/* ============ PF MOVEMENT — Painted Front's playability and movement infrastructure, as one reusable module ============
   Extracted from the game (src/engine.js, src/life.js, src/nyc.js) and wrapped so it needs nothing but three.js (r128).

   World       axis-aligned box colliders in an 8 m spatial grid; blocked / groundAt / line of sight / free spots;
               water volumes that stop walkers but never count as ground
   steps       stairs, terraces, platforms and decks as one merged mesh plus their colliders
   Walker      the first-person body: walk 5 m/s, run 8.2, crouch 2.6, prone 1.15; gravity 19 m/s²; jump 6.6 m/s; climbs
               anything up to 0.5 m without jumping, sticks to the treads going down, eases the view over each step, bobs,
               widens the view when running, and remembers where it left solid ground so a long fall can be undone
   Controls    keyboard (the game's layout, or WASD), pointer-lock mouse look, arrow-key turning, a gamepad with dead zone
   Traffic     cars on lanes: real acceleration and braking limits, a following gap, signals, and braking for people in the road
   Crowd       pedestrians: a pendulum gait, wandering between free spots, stepping aside for the walker
   Flock       pigeons: hop and peck, burst into the air when approached, fly as a flock (boids), come home and land
   Drifter     boats and other movers that follow a closed path at a steady speed, bobbing on the water

   Units are metres and seconds. North is -z, east is +x. */
var PFM = (function () {
  'use strict';
  const V3 = THREE.Vector3;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t;
  const WALK = {STEP: .5, GRAV: 19, JUMP: 6.6, R: .38, SPEED: [5, 2.6, 1.15], SPRINT: 8.2, HEIGHT: [1.8, 1.15, .55], EYE: [1.62, 1.0, .38], FOV: 75};

  /* ---------- the world: colliders in a grid ---------- */
  class World {
    constructor(o = {}) { this.bounds = Object.assign({x0: -100, x1: 100, z0: -60, z1: 60}, o.bounds); this.cell = o.cell || 8; this.colliders = []; this.reserved = []; this._n = -1 }
    add(box, o = {}) { if (o.water) box.water = true; this.colliders.push(box); return box }
    addMesh(mesh) { mesh.updateMatrixWorld(true); return this.add(new THREE.Box3().setFromObject(mesh)) }
    addBox(x, y, z, w, h, d) { return this.add(new THREE.Box3(new V3(x - w / 2, y, z - d / 2), new V3(x + w / 2, y + h, z + d / 2))) }
    water(x0, x1, z0, z1, depth = 3) { return this.add(new THREE.Box3(new V3(x0, 0, z0), new V3(x1, depth, z1)), {water: true}) }   // stops walkers; never ground
    reserve(x, z, r) { this.reserved.push({x, z, r}) }
    grid() {
      if (this._n === this.colliders.length) return this._g; const g = new Map(), C = this.cell, big = [];
      for (const b of this.colliders) { const x0 = Math.floor(b.min.x / C), x1 = Math.floor(b.max.x / C), z0 = Math.floor(b.min.z / C), z1 = Math.floor(b.max.z / C);
        if ((x1 - x0 + 1) * (z1 - z0 + 1) > 400) { big.push(b); continue }
        for (let gx = x0; gx <= x1; gx++) for (let gz = z0; gz <= z1; gz++) { const k = gx * 4096 + gz; let a = g.get(k); if (!a) g.set(k, a = []); a.push(b) } }
      g.big = big; this._n = this.colliders.length; return this._g = g;
    }
    near(x0, x1, z0, z1, fn) {   // calls fn(box) for colliders in the cells the rectangle touches; stops when fn returns true
      const g = this.grid(), C = this.cell; for (const b of g.big) if (fn(b)) return true;
      for (let gx = Math.floor(x0 / C); gx <= Math.floor(x1 / C); gx++) for (let gz = Math.floor(z0 / C); gz <= Math.floor(z1 / C); gz++) { const a = g.get(gx * 4096 + gz); if (a) for (let i = 0; i < a.length; i++) if (fn(a[i])) return true }
      return false;
    }
    blocked(x, z, r, y0, y1) { return this.near(x - r, x + r, z - r, z + r, b => x + r > b.min.x && x - r < b.max.x && z + r > b.min.z && z - r < b.max.z && y1 > b.min.y && y0 < b.max.y) }
    groundAt(x, z, r, feet, step = WALK.STEP) { let g = 0; this.near(x - r, x + r, z - r, z + r, b => { if (!b.water && x + r > b.min.x && x - r < b.max.x && z + r > b.min.z && z - r < b.max.z && b.max.y <= feet + step && b.max.y > g) g = b.max.y; return false }); return g }
    los(a, b) { const d = new V3().subVectors(b, a), len = d.length(); if (len < .01) return true; const ray = new THREE.Ray(a.clone(), d.divideScalar(len)), t = new V3();
      return !this.near(Math.min(a.x, b.x), Math.max(a.x, b.x), Math.min(a.z, b.z), Math.max(a.z, b.z), c => !c.water && ray.intersectBox(c, t) !== null && t.distanceTo(a) < len - .1) }
    clearSpot(x, z, r) { if (this.blocked(x, z, r, .05, 4)) return false; for (const q of this.reserved) if (Math.hypot(x - q.x, z - q.z) < q.r + r) return false; return true }
    spot(x0, x1, z0, z1, r = 1, rand = Math.random) { for (let i = 0; i < 60; i++) { const x = x0 + rand() * (x1 - x0), z = z0 + rand() * (z1 - z0); if (this.clearSpot(x, z, r)) return {x, z} } return {x: (x0 + x1) / 2, z: (z0 + z1) / 2} }
    inside(x, z, pad = 0) { const B = this.bounds; return x > B.x0 + pad && x < B.x1 - pad && z > B.z0 + pad && z < B.z1 - pad }
  }

  /* ---------- stairs, terraces, platforms: one merged mesh, one collider per block ---------- */
  function steps(scene, world, list, material) {   // list of [cx, y0, cz, w, h, d]
    const pos = [], nor = [], g0 = new THREE.BoxGeometry(1, 1, 1).toNonIndexed(), P = g0.attributes.position.array, N = g0.attributes.normal.array;
    for (const [cx, y0, cz, w, h, d] of list) {
      for (let i = 0; i < P.length; i += 3) { pos.push(cx + P[i] * w, y0 + h / 2 + P[i + 1] * h, cz + P[i + 2] * d); nor.push(N[i], N[i + 1], N[i + 2]) }
      world.addBox(cx, y0, cz, w, h, d);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    const m = new THREE.Mesh(g, material || new THREE.MeshStandardMaterial({color: 0xc8bca8, roughness: .85})); m.castShadow = m.receiveShadow = true; scene.add(m); return m;
  }
  // a straight flight from (x, z) climbing `rise` metres toward `dir` ('n', 's', 'e' or 'w'); each step is a solid block from the ground up
  function stair(scene, world, o) {
    const n = o.steps || Math.ceil(o.rise / .4), run = o.run || .5, w = o.width || 4, y0 = o.y0 || 0, list = [];
    const [dx, dz] = {n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0]}[o.dir || 'n'];
    for (let k = 0; k < n; k++) { const c = (k + .5) * run, h = (k + 1) * o.rise / n; list.push(dx ? [o.x + dx * c, y0, o.z, run + .02, h, w] : [o.x, y0, o.z + dz * c, w, h, run + .02]) }
    return steps(scene, world, list, o.material);
  }

  /* ---------- the walker ---------- */
  class Walker {
    constructor(world, camera, o = {}) {
      this.world = world; this.camera = camera; camera.rotation.order = 'YXZ';
      this.pos = new V3(); this.vel = new V3(); this.yaw = 0; this.pitch = 0; this.stance = 0; this.eyeH = WALK.EYE[0];
      this.onGround = true; this.sprinting = false; this.bobT = 0; this.stepD = 0; this.walked = 0; this.time = 0; this.camY = undefined;
      this.trapPos = null; this.leftFrom = null; this.wasGround = true;
      this.on = Object.assign({step() {}, trapped() {}, unstuck() {}}, o.on);
      this.gravity = o.gravity || WALK.GRAV;
    }
    place(x, y, z, yaw = 0) { this.pos.set(x, y, z); this.vel.set(0, 0, 0); this.yaw = yaw; this.pitch = 0; this.camY = y; this.trapPos = null }
    jump() { if (this.stance > 0) this.stance = 0; else if (this.onGround) { this.vel.y = WALK.JUMP; this.onGround = false } }
    setStance(s) { this.stance = s }
    unstick() { if (!this.trapPos) return false; this.pos.set(...this.trapPos); this.vel.set(0, 0, 0); this.camY = this.pos.y; this.trapPos = null; this.on.unstuck(); return true }
    // intent: {f: -1..1 forward, s: -1..1 right, turn: radians to add to yaw, look: radians to add to pitch, sprint: bool}
    update(dt, it = {}) {
      const W = this.world, B = W.bounds; this.time += dt;
      this.yaw += it.turn || 0; this.pitch = clamp(this.pitch + (it.look || 0), -1.5, 1.5);
      const H = WALK.HEIGHT[this.stance]; this.eyeH = lerp(this.eyeH, WALK.EYE[this.stance], 1 - Math.exp(-dt * 10));
      const f = clamp(it.f || 0, -1, 1), s = clamp(it.s || 0, -1, 1);
      this.sprinting = !!it.sprint && f > .5 && this.stance === 0;
      const sp = this.sprinting ? WALK.SPRINT : WALK.SPEED[this.stance];
      const sn = Math.sin(this.yaw), cs = Math.cos(this.yaw); let vx = -sn * f + cs * s, vz = -cs * f - sn * s; const l = Math.hypot(vx, vz); if (l > 1) { vx /= l; vz /= l }
      const acc = 1 - Math.exp(-dt * (this.onGround ? 12 : 2.5)); this.vel.x = lerp(this.vel.x, vx * sp, acc); this.vel.z = lerp(this.vel.z, vz * sp, acc);
      const r = WALK.R, p = this.pos, ox = p.x, oz = p.z, nx = clamp(p.x + this.vel.x * dt, B.x0, B.x1), nz = clamp(p.z + this.vel.z * dt, B.z0, B.z1);
      if (!W.blocked(nx, p.z, r, p.y + WALK.STEP, p.y + H)) p.x = nx; else this.vel.x = 0;   // each axis on its own, so walls are slid along
      if (!W.blocked(p.x, nz, r, p.y + WALK.STEP, p.y + H)) p.z = nz; else this.vel.z = 0;
      this.walked += Math.hypot(p.x - ox, p.z - oz);
      this.vel.y -= this.gravity * dt; p.y += this.vel.y * dt; const g = W.groundAt(p.x, p.z, r, p.y);
      if (p.y <= g || (this.onGround && this.vel.y <= 0 && g - p.y < .45 && p.y - g < WALK.STEP + .02)) { p.y = g; this.vel.y = 0; this.onGround = true } else this.onGround = false;   // stay on the treads going down
      // the safety net: where we left solid ground; after a fall of more than 3.5 m, unstick() returns there
      if (this.wasGround && !this.onGround) this.leftFrom = [p.x, p.y, p.z];
      if (!this.wasGround && this.onGround && this.leftFrom && this.leftFrom[1] - p.y > 3.5) { this.trapPos = this.leftFrom; this.on.trapped(this.trapPos) }
      this.wasGround = this.onGround; if (this.trapPos && p.y > this.trapPos[1] - 1.5) this.trapPos = null;
      if (this.camY === undefined || Math.abs(p.y - this.camY) > 1.2 || !this.onGround) this.camY = p.y; else this.camY += (p.y - this.camY) * (1 - Math.exp(-dt * 14));   // ease the view over each step
      const hs = Math.hypot(this.vel.x, this.vel.z); if (this.onGround && hs > 1) { this.bobT += hs * dt * 1.5; this.stepD += hs * dt; if (this.stepD > (this.sprinting ? 2.6 : 2.1)) { this.stepD = 0; if (this.stance < 2) this.on.step(this) } }
      const c = this.camera; c.position.set(p.x, this.camY + this.eyeH + (this.onGround ? Math.abs(Math.sin(this.bobT)) * .035 * Math.min(1, hs / 5) : 0), p.z); c.rotation.set(this.pitch, this.yaw, 0);
      const tf = WALK.FOV + (this.sprinting ? 4 : 0); if (Math.abs(c.fov - tf) > .05) { c.fov = lerp(c.fov, tf, 1 - Math.exp(-dt * 22)); c.updateProjectionMatrix() }
    }
    heading() { return ((-this.yaw * 180 / Math.PI) % 360 + 360) % 360 }
    speed() { return Math.hypot(this.vel.x, this.vel.z) }
  }

  /* ---------- controls: keyboard, pointer-lock mouse, gamepad ---------- */
  // layout 'painted' is the game's own: E/↑ forward, S/↓ back, A/D sideways, W or Space jump, C crouch, Z prone, Shift run, U unstick.
  // layout 'wasd' moves with W/A/S/D and jumps with Space.
  class Controls {
    constructor(dom, walker, o = {}) {
      this.dom = dom; this.w = walker; this.layout = o.layout || 'painted'; this.mouse = o.mouse || 1; this.padSens = o.pad || 1; this.dead = o.dead ?? .15; this.invY = !!o.invY;
      this.K = {}; this.locked = false; this.enabled = true; this.dx = 0; this.dy = 0; this.padSprint = false; this.prev = [];
      const fwd = () => this.layout === 'wasd' ? 'KeyW' : 'KeyE', jumps = () => this.layout === 'wasd' ? ['Space'] : ['Space', 'KeyW'];
      addEventListener('keydown', e => { if (!this.enabled || /INPUT|SELECT|TEXTAREA/.test((document.activeElement || {}).tagName || '')) return;
        if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
        this.K[e.code] = true; if (e.repeat) return;
        if (jumps().includes(e.code)) this.w.jump(); else if (e.code === 'KeyC') this.w.setStance(this.w.stance === 1 ? 0 : 1); else if (e.code === 'KeyZ') this.w.setStance(this.w.stance === 2 ? 0 : 2); else if (e.code === 'KeyU') this.w.unstick() });
      addEventListener('keyup', e => { this.K[e.code] = false }); addEventListener('blur', () => { this.K = {} });
      this._fwd = fwd;
      dom.addEventListener('mousedown', () => { if (this.enabled && !this.locked && dom.requestPointerLock) { try { const r = dom.requestPointerLock(); if (r && r.catch) r.catch(() => {}) } catch (e) {} } });
      document.addEventListener('pointerlockchange', () => { this.locked = document.pointerLockElement === dom });
      addEventListener('mousemove', e => { if (this.enabled && this.locked) { this.dx += e.movementX; this.dy += e.movementY } });
    }
    pad(i, raw) { const v = raw[i] || 0, d = this.dead; return Math.abs(v) < d ? 0 : (v - Math.sign(v) * d) / (1 - d) }
    intent(dt) {   // read everything once per frame
      const K = this.K, s = .0022 * this.mouse * this.w.camera.fov / 75, it = {f: (K[this._fwd()] || K.ArrowUp ? 1 : 0) - (K.KeyS || K.ArrowDown ? 1 : 0), s: (K.KeyD ? 1 : 0) - (K.KeyA ? 1 : 0),
        turn: -this.dx * s + ((K.ArrowLeft ? 1 : 0) - (K.ArrowRight ? 1 : 0)) * 2.1 * dt, look: -this.dy * s, sprint: !!(K.ShiftLeft || K.ShiftRight)};
      this.dx = this.dy = 0;
      let gp = null; try { gp = [...(navigator.getGamepads ? navigator.getGamepads() : [])].find(g => g && g.connected) || null } catch (e) {}
      if (gp && this.enabled) {
        const raw = [0, 1, 2, 3].map(i => gp.axes[i] || 0), B = i => !!(gp.buttons[i] && (gp.buttons[i].pressed || gp.buttons[i].value > .4)), now = gp.buttons.map((_, i) => B(i)), edge = i => now[i] && !this.prev[i];
        it.s = clamp(it.s + this.pad(0, raw), -1, 1); it.f = clamp(it.f - this.pad(1, raw), -1, 1);
        const k = 2.9 * this.padSens * dt * this.w.camera.fov / 75, rx = this.pad(2, raw), ry = this.pad(3, raw); it.turn -= rx * (.4 + .6 * Math.abs(rx)) * k; it.look -= (this.invY ? -1 : 1) * ry * (.4 + .6 * Math.abs(ry)) * k * .7;
        if (edge(10)) this.padSprint = !this.padSprint; if (it.f < .5) this.padSprint = false; it.sprint = it.sprint || this.padSprint;
        if (edge(0)) this.w.jump(); if (edge(1)) this.w.setStance(this.w.stance === 1 ? 0 : 1); if (edge(13)) this.w.setStance(this.w.stance === 2 ? 0 : 2);
        this.prev = now;
      }
      if (!this.enabled) { it.f = it.s = it.turn = it.look = 0; it.sprint = false }
      return it;
    }
  }

  /* ---------- traffic: cars on lanes, signals, a following gap, braking for people ---------- */
  // lanes: [{ax: 'x'|'z', c: the lane's centre line on the other axis, dir: +1|-1, a: entry, b: exit}]
  // stops: {x: [stop positions along x-lanes], z: [...]}; cycle: signal period in seconds (x-lanes green first, amber gaps)
  // make(): returns an Object3D for a car (nose toward +z); walkers: walkers to brake for
  class Traffic {
    constructor(scene, o) {
      this.lanes = o.lanes; this.stops = o.stops || {x: [], z: []}; this.cycle = o.cycle || 24; this.walkers = o.walkers || []; this.cars = []; this.t = 0;
      const make = o.make || Traffic.car;
      this.lanes.forEach((ln, li) => { for (let k = 0; k < (o.perLane || 3); k++) { const g = make(k); scene.add(g); this.cars.push({g, ln, s: ln.a + ln.dir * (k * 60 + li * 13), v: 6 + Math.random() * 4, vmax: 10 + Math.random() * 3, pitch: 0}) } });
    }
    green(ax, t) { const ph = (t % this.cycle) / this.cycle; return ax === 'x' ? ph < .45 : ph >= .5 && ph < .95 }
    update(dt) {
      dt = Math.min(dt, .05); this.t += dt; const t = this.t;
      for (const c of this.cars) {
        const ln = c.ln, ahead = this.cars.filter(o => o !== c && o.ln === ln && (o.s - c.s) * ln.dir > 0).reduce((m, o) => Math.min(m, Math.abs(o.s - c.s)), 999);
        let target = Math.min(c.vmax, Math.max(0, (ahead - 8) * .9));                                                  // keep a two-second-ish gap
        for (const w of this.walkers) { const along = ln.ax === 'x' ? (w.pos.x - c.s) * ln.dir : (w.pos.z - c.s) * ln.dir, across = Math.abs((ln.ax === 'x' ? w.pos.z : w.pos.x) - ln.c);
          if (across < 2.2 && along > 0 && along < 16) target = Math.min(target, Math.max(0, (along - 4) * .8)) }    // someone in the road: brake
        for (const sx of this.stops[ln.ax] || []) { const d = (sx - 6 * ln.dir - c.s) * ln.dir; if (d > 0 && d < 30 && !this.green(ln.ax, t)) target = Math.min(target, Math.max(0, (d - .5) * .7)) }
        const dv = target - c.v; c.v = Math.max(0, c.v + Math.max(-7.5 * dt, Math.min(2.6 * dt, dv)));                // 2.6 m/s² pulling away, up to 7.5 braking
        c.s += c.v * ln.dir * dt; if ((c.s - ln.b) * ln.dir > 0) { c.s = ln.a; c.v = 6 }
        const x = ln.ax === 'x' ? c.s : ln.c, z = ln.ax === 'x' ? ln.c : c.s; c.g.position.set(x, 0, z);
        c.g.rotation.set(0, ln.ax === 'x' ? (ln.dir > 0 ? Math.PI / 2 : -Math.PI / 2) : (ln.dir > 0 ? 0 : Math.PI), 0);
        const want = dv < -1 && c.v > .5 ? -.03 : dv > 1 ? .015 : 0; c.pitch += (want - c.pitch) * Math.min(1, dt * 6); c.g.rotateX(c.pitch);   // the nose dips braking, lifts pulling away
      }
    }
    static car() {   // a plain painted car, nose toward +z
      const g = new THREE.Group(), col = [0xf2c230, 0xd9342b, 0x2f4fa8, 0xece6d6, 0x2a2e36][Math.floor(Math.random() * 5)];
      const body = new THREE.Mesh(new THREE.BoxGeometry(1.8, .7, 4.2), new THREE.MeshStandardMaterial({color: col, roughness: .4, metalness: .3})); body.position.y = .65; g.add(body);
      const cab = new THREE.Mesh(new THREE.BoxGeometry(1.6, .6, 2.2), new THREE.MeshStandardMaterial({color: 0x223040, roughness: .15, metalness: .5})); cab.position.set(0, 1.25, -.2); g.add(cab);
      for (const [x, z] of [[-.85, 1.4], [.85, 1.4], [-.85, -1.4], [.85, -1.4]]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(.34, .34, .25, 14), new THREE.MeshStandardMaterial({color: 0x151515, roughness: .9})); w.rotation.z = Math.PI / 2; w.position.set(x, .34, z); g.add(w) }
      g.traverse(o => { o.castShadow = true }); return g;
    }
  }

  /* ---------- the crowd: pedestrians with a pendulum gait ---------- */
  const SKIN = [0xf0c8a8, 0xd8a07a, 0xb07850, 0x7a5236, 0x5a3a24], CLOTH = [0x2a3a5a, 0x8a2a2a, 0x3a5a3a, 0xc8b898, 0x2a2a2a, 0xd8d8d0, 0x6a4a8a, 0xc87a2a, 0x3a6a8a];
  const any = a => a[Math.floor(Math.random() * a.length)];
  function person(scene) {
    const m = c => new THREE.MeshStandardMaterial({color: c, roughness: .85}), g = new THREE.Group(), cl = m(any(CLOTH)), pa = m(any([0x1e2430, 0x3a3a3a, 0x4a3a2a, 0x2a3a4a])), sk = m(any(SKIN)), hr = m(any([0x1a1410, 0x3a2414, 0x8a6a3a, 0x5a5a5a]));
    const add = (geo, mat, x, y, z, par = g) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.castShadow = true; par.add(o); return o };
    add(new THREE.CylinderGeometry(.2, .17, .62, 8), cl, 0, 1.2, 0); add(new THREE.SphereGeometry(.13, 10, 8), sk, 0, 1.66, 0); add(new THREE.SphereGeometry(.135, 10, 6, 0, 6.283, 0, 1.4), hr, 0, 1.7, -.01);
    const limb = (x, y, len, w, mat) => { const p = new THREE.Group(); p.position.set(x, y, 0); g.add(p); add(new THREE.CylinderGeometry(w, w * .85, len, 6), mat, 0, -len / 2, 0, p); return p };
    const legs = [limb(-.09, .9, .88, .075, pa), limb(.09, .9, .88, .075, pa)], arms = [limb(-.25, 1.46, .6, .05, cl), limb(.25, 1.46, .6, .05, cl)];
    g.scale.setScalar(.9 + Math.random() * .16); scene.add(g); return {g, legs, arms, ph: Math.random() * 6, v: 0, tgt: null, wait: Math.random() * 3};
  }
  class Crowd {
    constructor(scene, world, o = {}) { this.world = world; this.walkers = o.walkers || []; this.people = []; this.range = o.range || 35;
      for (let i = 0; i < (o.n || 12); i++) { const B = world.bounds, s = world.spot(B.x0 + 6, B.x1 - 6, B.z0 + 6, B.z1 - 6, 1), c = person(scene); c.g.position.set(s.x, 0, s.z); this.people.push(c) } }
    update(dt) {
      dt = Math.min(dt, .05); const W = this.world, B = W.bounds;
      for (const c of this.people) {
        const g = c.g, p = g.position;
        if (!c.tgt || (c.wait <= 0 && Math.hypot(c.tgt.x - p.x, c.tgt.z - p.z) < 1)) { c.wait -= dt; if (c.wait <= 0 || !c.tgt) { c.tgt = W.spot(Math.max(B.x0 + 4, p.x - this.range), Math.min(B.x1 - 4, p.x + this.range), Math.max(B.z0 + 4, p.z - this.range), Math.min(B.z1 - 4, p.z + this.range), .6); c.wait = 1 + Math.random() * 5 } }
        let dx = c.tgt.x - p.x, dz = c.tgt.z - p.z; const d = Math.hypot(dx, dz) || 1; dx /= d; dz /= d;
        for (const w of this.walkers) { const px = w.pos.x - p.x, pz = w.pos.z - p.z, pd = Math.hypot(px, pz); if (pd < 1.6 && pd > 0) { dx -= px / pd * 1.4; dz -= pz / pd * 1.4 } }   // step aside
        const want = d > 1 ? 1.35 : 0, acc = want > c.v ? 2.5 : -4; c.v = Math.max(0, Math.min(want, c.v + acc * dt));   // human acceleration limits
        const l = Math.hypot(dx, dz) || 1, nx = p.x + dx / l * c.v * dt, nz = p.z + dz / l * c.v * dt;
        if (c.v > .05 && !W.blocked(nx, nz, .3, .45, 1.7) && W.inside(nx, nz)) { p.x = nx; p.z = nz; const ry = Math.atan2(dx, dz); g.rotation.y += ((ry - g.rotation.y + Math.PI * 3) % (Math.PI * 2) - Math.PI) * Math.min(1, dt * 6) }
        else if (c.v > .05) { c.tgt = null; c.v = 0 }
        p.y = W.groundAt(p.x, p.z, .25, p.y + .2);
        // the pendulum gait: a stride of about 0.7 m, legs and arms counter-swing, the body rises twice per stride
        c.ph += c.v / .7 * Math.PI * dt; const a = Math.sin(c.ph) * Math.min(.55, c.v * .32);
        c.legs[0].rotation.x = a; c.legs[1].rotation.x = -a; c.arms[0].rotation.x = -a * .8; c.arms[1].rotation.x = a * .8; g.children[0].position.y = 1.2 + Math.abs(Math.cos(c.ph)) * .03 * Math.min(1, c.v);
      }
    }
  }

  /* ---------- the flock: pigeons that hop, burst up when approached, fly as boids and come home ---------- */
  class Flock {
    constructor(scene, world, o = {}) {
      this.walkers = o.walkers || []; this.birds = []; const B = world.bounds;
      for (let f = 0; f < (o.flocks || 2); f++) {
        const c = world.spot(B.x0 + 10, B.x1 - 10, B.z0 + 10, B.z1 - 10, 4), home = {x: c.x, z: c.z};
        for (let i = 0; i < (o.size || 12); i++) {
          const g = new THREE.Group(), grey = new THREE.MeshStandardMaterial({color: 0x7a7c84, roughness: .8});
          const body = new THREE.Mesh(new THREE.SphereGeometry(.12, 8, 6), grey); body.scale.set(1, .85, 1.5); body.position.y = .13; g.add(body);
          const head = new THREE.Mesh(new THREE.SphereGeometry(.06, 8, 6), new THREE.MeshStandardMaterial({color: 0x4a5a6a, roughness: .7})); head.position.set(0, .24, .14); g.add(head);
          const wings = [-1, 1].map(s => { const w = new THREE.Mesh(new THREE.BoxGeometry(.22, .015, .12), grey); w.position.set(s * .1, .17, 0); g.add(w); return w });
          g.position.set(c.x + (Math.random() - .5) * 6, 0, c.z + (Math.random() - .5) * 6); g.rotation.y = Math.random() * 6; scene.add(g);
          this.birds.push({g, wings, home, st: 'ground', vx: 0, vy: 0, vz: 0, hop: Math.random() * 2, air: 0, f});
        }
      }
    }
    scare(x, z, r) { for (const b of this.birds) if (b.st === 'ground' && Math.hypot(b.g.position.x - x, b.g.position.z - z) < r) { b.st = 'air'; b.vy = 3.5 + Math.random() * 2; b.vx = (Math.random() - .5) * 4; b.vz = (Math.random() - .5) * 4; b.air = 5 + Math.random() * 4 } }
    update(dt, t) {
      dt = Math.min(dt, .05); for (const w of this.walkers) this.scare(w.pos.x, w.pos.z, w.sprinting ? 7 : 4.5);
      for (const b of this.birds) {
        const p = b.g.position;
        if (b.st === 'ground') {
          b.hop -= dt; if (b.hop <= 0) { b.vy = 1.6; b.hop = 1.5 + Math.random() * 2.5; b.g.rotation.y += Math.random() * 2 - 1; b.vx = Math.sin(b.g.rotation.y) * .5; b.vz = Math.cos(b.g.rotation.y) * .5 }
          b.vy -= 9.8 * dt; p.y = Math.max(0, p.y + b.vy * dt); p.x += b.vx * dt; p.z += b.vz * dt; if (p.y <= 0) { b.vx *= .8; b.vz *= .8; b.vy = 0 }
          b.g.rotation.x = Math.max(0, Math.sin(t * 6 + p.x * 3)) * .4; b.wings.forEach(w => w.rotation.z = 0);   // pecking
        } else {
          // boids: cohesion and alignment with the flock, separation from neighbours, lift toward a cruising height, a pull home
          let cx = 0, cy = 0, cz = 0, ax = 0, az = 0, sx = 0, sz = 0, n = 0;
          for (const o of this.birds) if (o !== b && o.f === b.f && o.st === 'air') { cx += o.g.position.x; cy += o.g.position.y; cz += o.g.position.z; ax += o.vx; az += o.vz; n++; const dx = p.x - o.g.position.x, dz = p.z - o.g.position.z; if (dx * dx + dz * dz < 1) { sx += dx; sz += dz } }
          if (n) { b.vx += ((cx / n - p.x) * .4 + (ax / n - b.vx) * .6 + sx * 2) * dt; b.vz += ((cz / n - p.z) * .4 + (az / n - b.vz) * .6 + sz * 2) * dt; b.vy += (cy / n - p.y) * .3 * dt }
          b.air -= dt; const alt = b.air > 0 ? 9 : 0; b.vx += (b.home.x - p.x) * .08 * dt; b.vz += (b.home.z - p.z) * .08 * dt; b.vy += ((alt - p.y) * 1.2 - b.vy) * dt;
          const sp = Math.hypot(b.vx, b.vz); if (sp > 7) { b.vx *= 7 / sp; b.vz *= 7 / sp } if (sp < 2.5 && b.air > 0) { b.vx *= 1.04; b.vz *= 1.04 }
          p.x += b.vx * dt; p.y = Math.max(0, p.y + b.vy * dt); p.z += b.vz * dt; b.g.rotation.y = Math.atan2(b.vx, b.vz); b.g.rotation.x = -b.vy * .05;
          const flap = Math.sin(t * (b.vy > 0 ? 28 : 14)) * .9; b.wings[0].rotation.z = flap; b.wings[1].rotation.z = -flap;
          if (b.air <= 0 && p.y < .05) { b.st = 'ground'; b.vx = b.vz = b.vy = 0 }
        }
      }
    }
  }

  /* ---------- drifters: boats and other movers on a closed path ---------- */
  class Drifter {
    constructor(obj, pts, o = {}) { this.o = obj; this.curve = new THREE.CatmullRomCurve3(pts.map(p => new V3(p[0], p[1] || 0, p[2])), true); this.len = this.curve.getLength(); this.speed = o.speed || 3; this.s = (o.start || 0) * this.len; this.bob = o.bob ?? .06; this.y0 = o.y || 0; this.t = Math.random() * 6 }
    update(dt) { this.t += dt; this.s = (this.s + this.speed * dt) % this.len; const u = this.s / this.len, p = this.curve.getPointAt(u), q = this.curve.getTangentAt(u);
      this.o.position.set(p.x, this.y0 + Math.sin(this.t * 1.3) * this.bob, p.z); this.o.rotation.set(Math.sin(this.t * .9) * this.bob * .5, Math.atan2(q.x, q.z), Math.sin(this.t * 1.1) * this.bob * .7) }
  }

  return {WALK, World, steps, stair, Walker, Controls, Traffic, Crowd, Flock, Drifter, clamp, lerp};
})();
if (typeof module !== 'undefined') module.exports = PFM;

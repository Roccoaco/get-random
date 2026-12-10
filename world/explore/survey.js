/* ============ SURVEY — site and terrain tools inside a map (Explore → Survey, or the pause menu) ============ */
// Everything here is measured from the map you are standing in, not from real-world survey data:
//   plan & layers   a top-down orthographic render of the arena (clean base imagery), plus layers as SVG and JSON:
//                   the bounds, the labelled sights, and contour lines every 2 m from a height field
//   height field    one orthographic depth render from above, read back as heights (top surfaces: roofs, terraces, ground)
//   section         the height field cut along your line of sight, 240 m ahead
//   heights         the distance to what's under the crosshair, its height, and the top of whatever stands there; A–B ruler
//   solar study     the sun moved to its real position for the city's latitude and longitude at a chosen date and hour.
//                   Real-time shadows follow it; the baked light doesn't.
// The street-level view is the game's own first-person view. There's no historical imagery: the game has no archive.
var SV = {open: false, hf: null, A: null};
(function () {
  const st = document.createElement('style');
  st.textContent = `#svPanel{position:fixed;right:14px;top:14px;bottom:14px;width:min(420px,calc(100vw - 28px));z-index:70;overflow:auto;background:rgba(13,14,18,.95);border:1px solid var(--line);padding:12px 14px;color:var(--paper,#ece6d6);font-size:12px;line-height:1.5}
#svPanel[hidden]{display:none}#svPanel h3{font:900 24px/1 var(--display,sans-serif);letter-spacing:.05em;margin:0 0 2px}#svPanel h4{font:700 13px/1 var(--display,sans-serif);letter-spacing:.12em;color:var(--amber,#f2c230);margin:14px 0 6px}
#svPanel canvas{width:100%;display:block;background:#07080c;border:1px solid rgba(255,255,255,.08)}#svPanel .row{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0}#svPanel small{color:var(--dim)}#svPanel input[type=range]{width:100%}`;
  document.head.appendChild(st);
  const p = document.createElement('div'); p.id = 'svPanel'; p.hidden = true; document.body.appendChild(p);
})();
function svCity() { return typeof TCITY !== 'undefined' ? TCITY[levelIdx] : null }
function svHide(fn) {   // render without the sky, labels, particles and effects, then put them back
  const off = []; scene.traverse(o => { if (o.visible && (o === L.sky || o.isSprite || o.isPoints || o.isLine && !o.userData.keep)) { off.push(o); o.visible = false } });
  const fog = scene.fog; scene.fog = null; try { return fn() } finally { off.forEach(o => o.visible = true); scene.fog = fog }
}
function svOrtho(pad = 0) { const b = BOUNDS, cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2, hw = (b.x1 - b.x0) / 2 + pad, hh = (b.z1 - b.z0) / 2 + pad;
  const cam = new THREE.OrthographicCamera(-hw, hw, hh, -hh, 1, 420); cam.up.set(0, 0, -1); cam.position.set(cx, 300, cz); cam.lookAt(cx, 0, cz); cam.updateMatrixWorld(); return cam }
// the height field: one depth render from straight above, unpacked to metres
function svHeights(N = 384) {
  const cam = svOrtho(), rt = new THREE.WebGLRenderTarget(N, Math.round(N * (BOUNDS.z1 - BOUNDS.z0) / (BOUNDS.x1 - BOUNDS.x0)));
  const mat = new THREE.MeshDepthMaterial({depthPacking: THREE.RGBADepthPacking}); const was = scene.overrideMaterial, bg = scene.background;
  scene.overrideMaterial = mat; scene.background = null; const cc = renderer.getClearColor(new THREE.Color()), ca = renderer.getClearAlpha();
  const buf = new Uint8Array(rt.width * rt.height * 4);
  svHide(() => { renderer.setRenderTarget(rt); renderer.setClearColor(0xffffff, 1); renderer.clear(); renderer.render(scene, cam); renderer.readRenderTargetPixels(rt, 0, 0, rt.width, rt.height, buf); renderer.setRenderTarget(null) });
  scene.overrideMaterial = was; scene.background = bg; renderer.setClearColor(cc, ca); rt.dispose(); mat.dispose();
  const h = new Float32Array(rt.width * rt.height);
  for (let j = 0; j < rt.height; j++) for (let i = 0; i < rt.width; i++) {   // row 0 of the read-back is the south edge
    const k = (j * rt.width + i) * 4, d = (255 / 256) * (buf[k] / 255 / 16777216 + buf[k + 1] / 255 / 65536 + buf[k + 2] / 255 / 256 + buf[k + 3] / 255);
    h[(rt.height - 1 - j) * rt.width + i] = d > .999 ? 0 : 300 - (1 + d * 419);
  }
  return SV.hf = {w: rt.width, h: rt.height, d: h, at(x, z) { const b = BOUNDS, u = (x - b.x0) / (b.x1 - b.x0) * (this.w - 1), v = (z - b.z0) / (b.z1 - b.z0) * (this.h - 1); if (u < 0 || v < 0 || u > this.w - 1 || v > this.h - 1) return null;
    const i = Math.floor(u), j = Math.floor(v), fu = u - i, fv = v - j, g = (a, b) => this.d[Math.min(this.h - 1, b) * this.w + Math.min(this.w - 1, a)]; return g(i, j) * (1 - fu) * (1 - fv) + g(i + 1, j) * fu * (1 - fv) + g(i, j + 1) * (1 - fu) * fv + g(i + 1, j + 1) * fu * fv }};
}
// contours by marching squares on the height field, as polylines in world metres
function svContours(step = 2) {
  const hf = SV.hf || svHeights(), b = BOUNDS, W = hf.w, H = hf.h, sx = (b.x1 - b.x0) / (W - 1), sz = (b.z1 - b.z0) / (H - 1), segs = [];
  let lo = 1e9, hi = -1e9; for (const v of hf.d) { lo = Math.min(lo, v); hi = Math.max(hi, v) }
  for (let lv = Math.ceil(lo / step) * step + step; lv < hi; lv += step) {
    for (let j = 0; j < H - 1; j++) for (let i = 0; i < W - 1; i++) {
      const a = hf.d[j * W + i], bb = hf.d[j * W + i + 1], c = hf.d[(j + 1) * W + i + 1], d = hf.d[(j + 1) * W + i];
      const pts = [], e = (p, q, x0, z0, x1, z1) => { if ((p < lv) !== (q < lv)) { const t = (lv - p) / (q - p); pts.push([b.x0 + (x0 + (x1 - x0) * t) * sx, b.z0 + (z0 + (z1 - z0) * t) * sz]) } };
      e(a, bb, i, j, i + 1, j); e(bb, c, i + 1, j, i + 1, j + 1); e(d, c, i, j + 1, i + 1, j + 1); e(a, d, i, j, i, j + 1);
      if (pts.length >= 2) segs.push([lv, pts[0], pts[1]]); if (pts.length === 4) segs.push([lv, pts[2], pts[3]]);
    }
  }
  return {segs, lo, hi};
}
// the base image: the arena drawn from straight above, at the screen's own lighting and tone
function svPlan(px = 1600) {
  const b = BOUNDS, ar = (b.x1 - b.x0) / (b.z1 - b.z0), cv = renderer.domElement, sw = cv.width, sh = cv.height, sar = sw / sh;
  const cam = svOrtho(); let hw = (b.x1 - b.x0) / 2, hh = (b.z1 - b.z0) / 2; if (sar > ar) hw = hh * sar; else hh = hw / sar;
  Object.assign(cam, {left: -hw, right: hw, top: hh, bottom: -hh}); cam.updateProjectionMatrix();
  const out = document.createElement('canvas'); out.width = px; out.height = Math.round(px / ar);
  svHide(() => { renderer.render(scene, cam); const fw = (b.x1 - b.x0) / (2 * hw) * sw, fh = (b.z1 - b.z0) / (2 * hh) * sh; out.getContext('2d').drawImage(cv, (sw - fw) / 2, (sh - fh) / 2, fw, fh, 0, 0, out.width, out.height) });
  return out;
}
function svLayersSVG(con, W, H) {
  const b = BOUNDS, X = x => ((x - b.x0) / (b.x1 - b.x0) * W).toFixed(1), Z = z => ((z - b.z0) / (b.z1 - b.z0) * H).toFixed(1);
  const lines = {}; for (const [lv, p, q] of con.segs) (lines[lv] = lines[lv] || []).push(`M${X(p[0])} ${Z(p[1])}L${X(q[0])} ${Z(q[1])}`);
  const marks = (L.marks || []).map(m => `<g><circle cx="${X(m.x)}" cy="${Z(m.z)}" r="5"/><text x="${+X(m.x) + 8}" y="${+Z(m.z) + 4}">${m.n.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</text></g>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<g id="bounds" fill="none" stroke="#000" stroke-width="2"><rect x="0" y="0" width="${W}" height="${H}"/></g>
<g id="contours" fill="none" stroke="#a0522d" stroke-width=".8">${Object.entries(lines).map(([lv, d]) => `<path data-height="${lv}" d="${d.join('')}"${+lv % 10 === 0 ? ' stroke-width="1.6"' : ''}/>`).join('')}</g>
<g id="landmarks" fill="#d9342b" font-family="sans-serif" font-size="13">${marks}</g>
<g id="north"><path d="M${W - 30} 50 L${W - 22} 20 L${W - 14} 50 Z" fill="#000"/><text x="${W - 27}" y="66" font-size="13" font-family="sans-serif">N</text></g>
<g id="scale"><rect x="20" y="${H - 26}" width="${(50 / (b.x1 - b.x0) * W).toFixed(1)}" height="6" fill="#000"/><text x="20" y="${H - 32}" font-size="12" font-family="sans-serif">50 m</text></g></svg>`;
}
// files go through the viewer's download permission when the page runs on claude.ai, else a plain download link
function svSave(name, data, type) {
  const blob = typeof data === 'string' && data.startsWith('data:') ? (() => { const [h, b] = data.split(','), bin = atob(b), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return new Blob([u], {type: h.slice(5).split(';')[0]}) })() : new Blob([data], {type});
  const plain = () => { const a = document.createElement('a'); a.download = name; a.href = URL.createObjectURL(blob); document.body.append(a); a.click(); a.remove() };
  const use = window.claude && window.claude.use ? window.claude.use('downloads') : Promise.resolve(null);
  use.then(d => d ? d.save({filename: name, data: blob}).catch(e => { if (e && e.code !== 'declined') toast('SAVE UNAVAILABLE HERE') }) : plain()).catch(plain);
}
function svSlug() { return (S.name || 'map').toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-') }

function svOpen() {
  if (!L || !S) return; SV.open = true; SV.hf = null; $('end').hidden = true; $('hud').hidden = true; if (document.pointerLockElement) document.exitPointerLock(); if (state === 'play') state = 'pause';
  const c = svCity(), p = $('svPanel'); p.hidden = false;
  p.innerHTML = `<h3>SURVEY · ${S.name}</h3><small>Measured from this map's own geometry (${Math.round(BOUNDS.x1 - BOUNDS.x0)} × ${Math.round(BOUNDS.z1 - BOUNDS.z0)} m arena). North is up.</small>
<h4>PLAN, CONTOURS AND LAYERS</h4><canvas id="svPlanC" width="800" height="600"></canvas><div class="row"><button class="chip" id="svPng">BASE IMAGE · PNG</button><button class="chip" id="svSvg">LAYERS · SVG</button><button class="chip" id="svJson">DATA · JSON</button></div><small id="svRange"></small>
<h4>ELEVATION SECTION</h4><small>Along your line of sight, 240 m from where you stand.</small><canvas id="svSecC" width="800" height="220"></canvas>
<h4>HEIGHT AND SCALE</h4><div id="svHt"></div><div class="row"><button class="chip" id="svA">SET POINT A</button><button class="chip" id="svB">MEASURE TO B</button></div>
<h4>SOLAR STUDY</h4>${c ? `<label><small>Day of the year: <b id="svDd"></b></small><input type="range" id="svDay" min="0" max="364"></label><label><small>Local solar time: <b id="svHh"></b></small><input type="range" id="svHr" min="4" max="21" step=".25"></label><div id="svSun"></div>` : '<small>The canvases have no place on Earth, so no real sun to place.</small>'}
<h4>STREET VIEW AND HISTORY</h4><small>The street-level view is the game itself: close this panel and walk. There's no historical imagery: the game has no archive of past views.</small>
<div class="row" style="margin-top:12px"><button class="chip go" id="svClose">CLOSE · BACK TO THE MAP</button></div>`;
  requestAnimationFrame(() => {
    const plan = SV.planImg = svPlan(1600), con = SV.con = svContours(2), pc = $('svPlanC'); pc.height = Math.round(pc.width * plan.height / plan.width); const x = pc.getContext('2d'); x.drawImage(plan, 0, 0, pc.width, pc.height);
    const b = BOUNDS, X = v => (v - b.x0) / (b.x1 - b.x0) * pc.width, Z = v => (v - b.z0) / (b.z1 - b.z0) * pc.height;
    x.lineWidth = 1; for (const [lv, p, q] of con.segs) { x.strokeStyle = lv % 10 === 0 ? 'rgba(255,240,180,.9)' : 'rgba(255,240,180,.45)'; x.beginPath(); x.moveTo(X(p[0]), Z(p[1])); x.lineTo(X(q[0]), Z(q[1])); x.stroke() }
    x.fillStyle = '#f2c230'; x.font = '11px sans-serif'; for (const m of L.marks || []) { x.beginPath(); x.arc(X(m.x), Z(m.z), 3, 0, 6.283); x.fill() }
    x.fillStyle = '#d9342b'; x.beginPath(); x.arc(X(camera.position.x), Z(camera.position.z), 5, 0, 6.283); x.fill();
    $('svRange').textContent = `Heights from ${con.lo.toFixed(1)} m to ${con.hi.toFixed(1)} m · contours every 2 m (bold every 10 m) · red dot: you`;
    svSection(); svMeasure();
  });
  $('svPng').onclick = () => svSave(svSlug() + '-plan.png', SV.planImg.toDataURL('image/png'));
  $('svSvg').onclick = () => svSave(svSlug() + '-layers.svg', svLayersSVG(SV.con, SV.planImg.width, SV.planImg.height), 'image/svg+xml');
  $('svJson').onclick = () => svSave(svSlug() + '-survey.json', JSON.stringify({map: S.name, city: c ? {lat: c.lat, lon: c.lon} : null, bounds: BOUNDS, north: '-z', units: 'm', landmarks: (L.marks || []).map(m => ({name: m.n, note: m.sub, x: m.x, z: m.z, labelHeight: m.y})),
    heightField: {w: SV.hf.w, h: SV.hf.h, note: 'row-major from the north-west corner, metres', heights: Array.from(SV.hf.d, v => Math.round(v * 10) / 10)}}), 'application/json');
  $('svA').onclick = () => { SV.A = svHit(); svMeasure() }; $('svB').onclick = () => svMeasure(true);
  $('svClose').onclick = svClose;
  if (c) { const now = new Date(), d0 = Date.UTC(now.getUTCFullYear(), 0, 1); $('svDay').value = Math.floor((now - d0) / 864e5); $('svHr').value = 12; $('svDay').oninput = $('svHr').oninput = svSun; SV.sun0 = SV.sun0 && SV.sun0.L === L ? SV.sun0 : {L, dir: L.sunDir.clone(), i: L.sun.intensity}; svSun() }
}
function svClose() { SV.open = false; $('svPanel').hidden = true; if (state === 'pause') { state = 'play'; pause() } }
resume = (function (orig) { return function () { if (SV.open) { SV.open = false; $('svPanel').hidden = true } return orig.apply(this, arguments) } })(resume);
function svHit() {   // what the crosshair rests on
  const ray = new THREE.Raycaster(); ray.setFromCamera(new THREE.Vector2(0, 0), camera); ray.camera = camera;
  for (const h of ray.intersectObjects(scene.children, true)) { const o = h.object; if (!o.visible || o === L.sky || o.isSprite || o.isPoints || o.isLine) continue; let v = true; for (let q = o; q; q = q.parent) if (!q.visible) v = false; if (v) return h.point.clone() }
  return null;
}
function svMeasure(toB) {
  const p = svHit(), hf = SV.hf || svHeights(), o = $('svHt'); if (!o) return;
  if (!p) { o.innerHTML = '<small>Nothing under the crosshair (open sky). Aim at something, press Esc, and open the survey again.</small>'; return }
  const gnd = (() => { let m = 1e9; for (let dx = -6; dx <= 6; dx += 3) for (let dz = -6; dz <= 6; dz += 3) { const v = hf.at(p.x + dx, p.z + dz); if (v !== null) m = Math.min(m, v) } return m === 1e9 ? 0 : m })(), top = hf.at(p.x, p.z);
  let html = `<small>Under the crosshair: <b>${camera.position.distanceTo(p).toFixed(1)} m</b> away, at <b>${(p.y - gnd).toFixed(1)} m</b> above the ground there. The top of what stands at that spot: <b>${top === null ? '—' : (top - gnd).toFixed(1) + ' m'}</b> high. Your eye: ${(camera.position.y - gnd).toFixed(1)} m.</small>`;
  if (toB && SV.A) { const d = SV.A.distanceTo(p), hz = Math.hypot(SV.A.x - p.x, SV.A.z - p.z); html += `<br><small>A → B: <b>${d.toFixed(1)} m</b> straight line, ${hz.toFixed(1)} m on the plan, ${(p.y - SV.A.y).toFixed(1)} m rise.</small>` }
  else if (SV.A) html += `<br><small>Point A set at ${SV.A.x.toFixed(0)}, ${SV.A.y.toFixed(1)}, ${SV.A.z.toFixed(0)}. Look at another point and press MEASURE TO B (Esc, aim, reopen).</small>`;
  o.innerHTML = html;
}
function svSection() {
  const cv = $('svSecC'), c = cv.getContext('2d'), W = cv.width, H = cv.height, hf = SV.hf || svHeights(), dir = new THREE.Vector3(); camera.getWorldDirection(dir); dir.y = 0; dir.normalize();
  const n = 240, prof = []; for (let k = 0; k <= n; k++) { const v = hf.at(camera.position.x + dir.x * k, camera.position.z + dir.z * k); prof.push(v) }
  const vals = prof.filter(v => v !== null), lo = Math.min(0, ...vals) - 2, hi = Math.max(10, ...vals) + 4, X = k => 30 + k / n * (W - 40), Y = v => H - 20 - (v - lo) / (hi - lo) * (H - 34);
  c.fillStyle = '#07080c'; c.fillRect(0, 0, W, H); c.strokeStyle = 'rgba(236,230,214,.15)'; c.fillStyle = 'rgba(236,230,214,.6)'; c.font = '10px monospace';
  for (let v = Math.ceil(lo / 10) * 10; v <= hi; v += 10) { c.beginPath(); c.moveTo(30, Y(v)); c.lineTo(W - 10, Y(v)); c.stroke(); c.fillText(v + 'm', 2, Y(v) + 3) } for (let k = 0; k <= n; k += 40) c.fillText(k + 'm', X(k) - 8, H - 6);
  c.fillStyle = 'rgba(242,194,48,.35)'; c.strokeStyle = '#f2c230'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(X(0), Y(lo)); prof.forEach((v, k) => c.lineTo(X(k), Y(v === null ? lo : v))); c.lineTo(X(n), Y(lo)); c.closePath(); c.fill(); c.stroke();
  c.fillStyle = '#d9342b'; c.beginPath(); c.arc(X(0), Y(camera.position.y), 4, 0, 6.283); c.fill();
}
function svSun() {
  const c = svCity(); if (!c || !$('svDay')) return; const yr = new Date().getUTCFullYear(), day = +$('svDay').value, hr = +$('svHr').value;
  const t = Date.UTC(yr, 0, 1) + day * 864e5 + (hr - c.lon / 15) * 36e5, s = xpSunPos(t, c.lat, c.lon), r = Math.PI / 180;
  $('svDd').textContent = new Date(t).toUTCString().slice(5, 11); $('svHh').textContent = String(Math.floor(hr)).padStart(2, '0') + ':' + String(Math.round(hr % 1 * 60)).padStart(2, '0');
  const alt = Math.max(3, s.alt) * r, az = s.az * r;   // scene north is -z, east is +x
  L.sunDir.set(Math.sin(az) * Math.cos(alt), Math.sin(alt), -Math.cos(az) * Math.cos(alt)).normalize(); L.sun.intensity = SV.sun0.i * (s.alt < 0 ? .15 : Math.min(1, .35 + s.alt / 30));
  L.sun.position.copy(camera.position).addScaledVector(L.sunDir, 150); L.sun.target.position.copy(camera.position); L.sun.target.updateMatrixWorld();
  const len = s.alt > 0 ? 10 / Math.tan(s.alt * r) : Infinity;
  $('svSun').innerHTML = `<small>Sun ${s.alt.toFixed(1)}° high, bearing ${s.az.toFixed(0)}° (${['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(s.az / 45) % 8]}). ${s.alt > 0 ? `A 10 m wall casts a ${len > 999 ? 'very long' : len.toFixed(1) + ' m'} shadow.` : 'Below the horizon: night.'} Real-time shadows follow; the baked light stays as it was.</small><div class="row"><button class="chip" id="svSunR">RESET SUN</button></div>`;
  $('svSunR').onclick = () => { L.sunDir.copy(SV.sun0.dir); L.sun.intensity = SV.sun0.i; L.sun.position.copy(camera.position).addScaledVector(L.sunDir, 150) };
}
// open from Explore: start the city, then open the panel once you're in
function xpSurvey(i) { SV.pending = i; xpPlay(i) }
setInterval(() => { if (SV.pending !== undefined && state === 'play' && levelIdx === SV.pending && L) { SV.pending = undefined; svOpen() } if (SV.open && state === 'menu') { SV.open = false; $('svPanel').hidden = true } }, 300);
pause = (function (orig) { return function () { const was = state; orig.apply(this, arguments); if (was === 'play' && state === 'pause') { const b = document.createElement('button'); b.className = 'btn'; b.textContent = 'SURVEY TOOLS'; b.onclick = svOpen; $('eB').append(b) } } })(pause);

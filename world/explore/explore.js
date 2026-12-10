/* ============ EXPLORE — the world atlas: a draggable Earth, 198 flags, the cities and the painted planets ============ */
// The Earth is painted from Natural Earth outlines (world-atlas, 1:110m). A country is coloured only once Painted Front has a
// map in it: its whole flag is laid into its outline and its flag in the strip lights up. Every other country stays
// unpainted paper with a grey flag. Which countries are lit is worked out from the cities' own coordinates (TCITY), so a
// new city lights its flag with no other change ("flag live update").
// The twelve canvases circle the Earth as planets on Kepler orbits: ellipses with the Earth at one focus, swept by
// Kepler's equation (equal areas in equal times) with periods that grow as a^1.5. They're on a toy scale, and the planets
// don't pull on each other.
// The sun is placed for the real date and time, so day and night on the globe match the clock.
var XP = {on: false, built: false, raf: 0, tool: 'orbit', sel: null, hov: -1, ruler: [], sunT: null, filter: 'ALL', q: ''};
(function () {
  const st = document.createElement('style');
  st.textContent = `#xpWrap{position:relative;margin:0 0 16px;border:1px solid var(--line);background:#070a14;overflow:hidden}
#xpGlobe{display:block;width:100%;height:min(70vh,620px);touch-action:none;cursor:grab}#xpGlobe.drag{cursor:grabbing}
#xpLbl{position:absolute;inset:0;pointer-events:none;overflow:hidden}
#xpLbl .pin,#xpLbl .pl{position:absolute;transform:translate(-50%,-140%);font:700 11px/1 var(--display,sans-serif);letter-spacing:.08em;color:#fff;text-shadow:0 1px 3px #000,0 0 6px #000;white-space:nowrap;pointer-events:auto;cursor:pointer;padding:2px 3px}
#xpLbl .pin::after{content:'';position:absolute;left:50%;top:calc(100% + 2px);width:8px;height:8px;margin-left:-4px;border-radius:50%;background:var(--amber,#f2c230);box-shadow:0 0 0 2px #0d0e12}
#xpLbl .pl{transform:translate(-50%,-50%);font-size:10px;color:#d8d0ff;opacity:.85}#xpLbl .pin:hover,#xpLbl .pl:hover{color:var(--amber,#f2c230)}
#xpInfo{position:absolute;left:12px;top:12px;width:min(300px,calc(100% - 24px));background:rgba(13,14,18,.86);border:1px solid var(--line);padding:12px;font-size:12px;line-height:1.45;color:var(--paper,#ece6d6)}
#xpInfo[hidden]{display:none}#xpInfo img{width:84px;height:63px;object-fit:cover;border:1px solid rgba(255,255,255,.2);float:right;margin:0 0 6px 8px}
#xpInfo b{display:block;font:900 22px/1 var(--display,sans-serif);letter-spacing:.04em;margin-bottom:4px}#xpInfo small{color:var(--dim)}#xpInfo .row{clear:both;display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}
#xpTools{position:absolute;right:12px;top:12px;width:min(290px,calc(100% - 24px));background:rgba(13,14,18,.86);border:1px solid var(--line);padding:10px;font-size:12px;line-height:1.45;color:var(--paper,#ece6d6)}
#xpTools .tb{display:grid;grid-template-columns:repeat(4,1fr);gap:4px;margin-bottom:8px}#xpTools .tb button{all:unset;cursor:pointer;text-align:center;padding:6px 2px;border:1px solid var(--line);font:700 11px/1 var(--display,sans-serif);letter-spacing:.08em}
#xpTools .tb button[aria-pressed=true]{border-color:var(--amber);color:var(--amber);background:rgba(242,194,48,.12)}#xpTools canvas{width:100%;display:block;margin-top:6px;background:#0d0e12}
#xpTools input[type=range]{width:100%}#xpTools .cty{display:flex;flex-wrap:wrap;gap:4px;margin-top:6px}#xpTools .cty button{font-size:10px;padding:4px 6px}
#xpHint{position:absolute;left:12px;bottom:10px;font:10.5px/1.4 var(--mono,monospace);color:var(--dim);pointer-events:none}
#xpFlagBar{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:0 0 8px}#xpFlagBar input{background:var(--panel);border:1px solid var(--line);color:var(--paper);padding:6px 8px;font:inherit;min-width:0}
#xpFlagBar .chip[aria-pressed=true]{border-color:var(--amber);color:var(--amber);background:rgba(242,194,48,.12)}#xpCount{color:var(--dim);font-size:11.5px;margin-left:auto}
#xpFlags{display:grid;grid-auto-flow:column;grid-template-rows:repeat(2,auto);gap:6px;overflow-x:auto;padding:2px 2px 10px;margin:0 0 20px;scrollbar-width:thin}
#xpFlags button{all:unset;cursor:pointer;width:64px;display:flex;flex-direction:column;align-items:center;gap:3px;font:9.5px/1.15 var(--mono,monospace);color:var(--dim);text-align:center}
#xpFlags img{width:60px;height:45px;object-fit:cover;border:2px solid transparent;filter:grayscale(1) contrast(.85);opacity:.5;transition:filter .3s,opacity .3s}
#xpFlags button.live img{filter:none;opacity:1;border-color:var(--amber,#f2c230)}#xpFlags button.live{color:var(--paper)}
#xpFlags button:hover img,#xpFlags button.sel img{opacity:1;filter:none;border-color:#fff}#xpFlags span{max-width:64px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#xpFlags button.live span::before{content:'◆ ';color:var(--amber,#f2c230)}
#tabs{max-width:860px}#tabs button.art{padding:0 0 12px;overflow:hidden}#tabs button.art canvas{width:100%;height:auto;aspect-ratio:620/300;display:block;margin-bottom:6px;transition:transform .6s}#tabs button.art:hover canvas{transform:scale(1.04)}#tabs button.art b,#tabs button.art span{padding:0 14px}
@media (max-width:760px){#xpTools{position:static;width:auto;border-width:1px 0 0}#xpInfo{position:static;width:auto;border-width:1px 0 0}#xpGlobe{height:56vh}}`;
  document.head.appendChild(st);
})();

/* ---------- the data: outlines, flags, and which countries have a map ---------- */
const XP_W = 4096, XP_H = 2048, XP_PW = 2048, XP_PH = 1024;
function xpLL(lat, lon, r = 1) { const a = lat * Math.PI / 180, o = lon * Math.PI / 180; return new THREE.Vector3(r * Math.cos(a) * Math.cos(o), r * Math.sin(a), -r * Math.cos(a) * Math.sin(o)) }
function xpFlagURL(c) { XP.urls = XP.urls || {}; if (!XP.urls[c] && typeof XP_FLAGS !== 'undefined' && XP_FLAGS[c]) XP.urls[c] = URL.createObjectURL(new Blob([XP_FLAGS[c]], {type: 'image/svg+xml'})); return XP.urls[c] || '' }
// unwrap a ring's longitudes so a country across the date line stays in one piece, then draw it at -360/0/+360
function xpRings(e) {
  if (e._r) return e._r; const out = [];
  for (const f of e.s || []) { const r = []; let prev = null; for (let i = 0; i < f.length; i += 2) { let lo = f[i]; if (prev !== null) { while (lo - prev > 180) lo -= 360; while (lo - prev < -180) lo += 360 } prev = lo; r.push([lo, f[i + 1]]) } out.push(r) }
  return (e._r = out);
}
function xpPath(c, ring, W, H, off) { c.moveTo((ring[0][0] + off + 180) / 360 * W, (90 - ring[0][1]) / 180 * H); for (let i = 1; i < ring.length; i++) c.lineTo((ring[i][0] + off + 180) / 360 * W, (90 - ring[i][1]) / 180 * H); c.closePath() }
function xpEach(e, W, H, fn) {   // fn(ring, off) for every copy of every ring that lands on the canvas
  for (const r of xpRings(e)) { let lo = 1e9, hi = -1e9; for (const p of r) { lo = Math.min(lo, p[0]); hi = Math.max(hi, p[0]) } for (const off of [-360, 0, 360]) if (hi + off > -180 && lo + off < 180) fn(r, off, lo, hi) }
}
function xpCentre(e) {
  if (e.p) return e.p; let best = null, ba = -1;
  for (const r of xpRings(e)) { let a = 0, x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length]; a += p[0] * q[1] - q[0] * p[1]; x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]) } a = Math.abs(a); if (a > ba) { ba = a; best = [(y0 + y1) / 2, ((x0 + x1) / 2 + 540) % 360 - 180] } }
  return best || [0, 0];
}
function xpBuildPick() {   // an id map: country index + 1 in the red/green channels, read back once
  const cv = document.createElement('canvas'); cv.width = XP_PW; cv.height = XP_PH; const c = cv.getContext('2d'); c.imageSmoothingEnabled = false;
  const read = () => { const d = c.getImageData(0, 0, XP_PW, XP_PH).data, a = new Uint16Array(XP_PW * XP_PH); for (let i = 0, j = 0; i < d.length; i += 4, j++) { const v = d[i] | d[i + 1] << 8; a[j] = d[i + 3] === 255 && v <= XP_WORLD.c.length ? v : 0 } return a };
  for (const pass of [0, 1]) {   // pass 0: countries with outlines only (used to place the cities); pass 1: the small states on top
    XP_WORLD.c.forEach((e, k) => {
      c.fillStyle = `rgb(${(k + 1) & 255},${(k + 1) >> 8},0)`;
      if (e.p) { if (pass) { c.beginPath(); c.arc((e.p[1] + 180) / 360 * XP_PW, (90 - e.p[0]) / 180 * XP_PH, 2.5, 0, 6.283); c.fill() } return }
      if (!pass) { c.beginPath(); xpEach(e, XP_PW, XP_PH, (r, off) => xpPath(c, r, XP_PW, XP_PH, off)); c.fill('evenodd') }
    });
    if (!pass) XP.pickLand = read(); else XP.pick = read();
  }
}
function xpAt(lat, lon, land) {   // country index at a point, or -1 (looks a few pixels around for the small states)
  const x = Math.floor((lon + 180) / 360 * XP_PW), y = Math.floor((90 - lat) / 180 * XP_PH);
  for (let r = 0; r < 4; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const v = (land ? XP.pickLand : XP.pick)[Math.min(XP_PH - 1, Math.max(0, y + dy)) * XP_PW + ((x + dx + XP_PW) % XP_PW)]; if (v) return v - 1 }
  return -1;
}
function xpLive() {   // country index -> the game's cities in it, straight from TCITY's coordinates
  const live = {}; if (typeof TCITY === 'undefined') return live;
  for (const i in TCITY) { const t = TCITY[i], k = xpAt(t.lat, t.lon, true) >= 0 ? xpAt(t.lat, t.lon, true) : xpAt(t.lat, t.lon); if (k >= 0) (live[k] = live[k] || []).push(+i) }
  return live;
}

/* ---------- the Earth's texture: unpainted paper, with the flags laid into the countries that have a map ---------- */
function xpPaint(tex) {
  const cv = tex.image, c = cv.getContext('2d'), W = XP_W, H = XP_H;
  let g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#1c2a5a'); g.addColorStop(.5, '#2f4fa8'); g.addColorStop(1, '#1c2a5a'); c.fillStyle = g; c.fillRect(0, 0, W, H);
  seed(4242); for (let i = 0; i < 900; i++) { c.strokeStyle = `rgba(${pick(['143,199,217', '20,30,70', '242,194,48'])},${R(.03, .09)})`; c.lineWidth = R(2, 9); c.beginPath(); const x = R(W), y = R(H); c.moveTo(x, y); c.quadraticCurveTo(x + R(-60, 60), y + R(-30, 30), x + R(-140, 140), y + R(-20, 20)); c.stroke() }
  c.strokeStyle = 'rgba(236,230,214,.12)'; c.lineWidth = 1.5; for (let lo = -180; lo <= 180; lo += 15) { c.beginPath(); c.moveTo((lo + 180) / 360 * W, 0); c.lineTo((lo + 180) / 360 * W, H); c.stroke() } for (let la = -75; la <= 75; la += 15) { c.beginPath(); c.moveTo(0, (90 - la) / 180 * H); c.lineTo(W, (90 - la) / 180 * H); c.stroke() }
  c.fillStyle = '#e4ddcc'; c.beginPath(); for (const s of XP_WORLD.o) { const e = {s: [s]}; xpEach(e, W, H, (r, off) => xpPath(c, r, W, H, off)) } c.fill('evenodd');
  c.fillStyle = '#e4ddcc'; c.fillRect(0, H * .93, W, H * .07);   // the southern ice
  XP_WORLD.c.forEach((e, k) => {
    if (e.p) return; c.beginPath(); xpEach(e, W, H, (r, off) => xpPath(c, r, W, H, off)); c.fillStyle = XP.live[k] ? '#ffffff' : '#ddd5c2'; c.fill('evenodd');
  });
  const lit = Object.keys(XP.live).map(Number), jobs = lit.map(k => new Promise(res => { const im = new Image(); im.onload = () => res([k, im]); im.onerror = () => res([k, null]); im.src = xpFlagURL(XP_WORLD.c[k].c) }));
  const borders = () => {
    c.strokeStyle = 'rgba(20,20,24,.75)'; c.lineWidth = 1.6; XP_WORLD.c.forEach(e => { if (e.p) return; c.beginPath(); xpEach(e, W, H, (r, off) => xpPath(c, r, W, H, off)); c.stroke() });
    XP_WORLD.c.forEach((e, k) => { if (!e.p) return; c.beginPath(); c.arc((e.p[1] + 180) / 360 * W, (90 - e.p[0]) / 180 * H, 7, 0, 6.283); c.fillStyle = XP.live[k] ? '#f2c230' : '#ddd5c2'; c.fill(); c.lineWidth = 2; c.stroke() });
    tex.needsUpdate = true;
  };
  borders();
  Promise.all(jobs).then(list => {
    for (const [k, im] of list) {
      const e = XP_WORLD.c[k]; if (!im) continue;
      if (e.p) { const x = (e.p[1] + 180) / 360 * W, y = (90 - e.p[0]) / 180 * H; c.save(); c.beginPath(); c.arc(x, y, 14, 0, 6.283); c.clip(); c.drawImage(im, x - 18, y - 14, 36, 28); c.restore(); continue }
      // each piece of the country carries the whole flag, stretched over that piece's own extent
      xpEach(e, W, H, (r, off, lo, hi) => {
        let la0 = 90, la1 = -90; for (const p of r) { la0 = Math.min(la0, p[1]); la1 = Math.max(la1, p[1]) }
        const x0 = (lo + off + 180) / 360 * W, x1 = (hi + off + 180) / 360 * W, y0 = (90 - la1) / 180 * H, y1 = (90 - la0) / 180 * H;
        c.save(); c.beginPath(); xpPath(c, r, W, H, off); c.clip(); c.drawImage(im, x0, y0, Math.max(2, x1 - x0), Math.max(2, y1 - y0)); c.restore();
      });
    }
    borders();
  });
}
function xpPlanetTex(s) {   // each canvas as a banded world in its own palette
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 128; const c = cv.getContext('2d'); const cols = s.card || [0x888888];
  c.fillStyle = hex(cols[0]); c.fillRect(0, 0, 256, 128);
  for (let i = 0; i < 14; i++) { c.fillStyle = hex(cols[i % cols.length]); c.globalAlpha = R(.35, .85); const y = R(128), h = R(4, 18); c.beginPath(); c.moveTo(0, y); for (let x = 0; x <= 256; x += 16) c.lineTo(x, y + Math.sin(x * .05 + i) * 4); c.lineTo(256, y + h); c.lineTo(0, y + h); c.fill() }
  c.globalAlpha = 1; for (let i = 0; i < 8; i++) blot(c, R(256), R(128), R(8, 26), cols[(i + 1) % cols.length], .6);
  const t = new THREE.CanvasTexture(cv); return t;
}

/* ---------- the scene ---------- */
function xpBuild() {
  if (XP.built) return; XP.built = true;
  const wrap = document.createElement('div'); wrap.id = 'xpWrap';
  wrap.innerHTML = `<canvas id="xpGlobe" aria-label="The Earth: drag to turn, scroll or pinch to zoom"></canvas><div id="xpLbl"></div><div id="xpInfo" hidden></div>
<div id="xpTools"><div class="tb"><button type="button" data-t="orbit" aria-pressed="true">ORBIT</button><button type="button" data-t="ruler" aria-pressed="false">RULER</button><button type="button" data-t="sun" aria-pressed="false">SUN</button><button type="button" data-t="survey" aria-pressed="false">SURVEY</button></div><div id="xpTool"></div></div>
<div id="xpHint">DRAG TO TURN · SCROLL OR PINCH TO ZOOM · CLICK A COUNTRY, A CITY PIN OR A PLANET</div>`;
  const bar = document.createElement('div'); bar.id = 'xpFlagBar';
  bar.innerHTML = ['ALL', 'LIVE', 'Africa', 'Asia', 'Europe', 'North America', 'South America', 'Oceania'].map(f => `<button type="button" class="chip" data-f="${f}" aria-pressed="${f === 'ALL'}">${f.toUpperCase()}</button>`).join('') + '<input id="xpQ" placeholder="Find a country" aria-label="Find a country"><span id="xpCount"></span>';
  const flags = document.createElement('div'); flags.id = 'xpFlags';
  const sec = $('scrArcade'), top = sec.querySelector('.top'); top.after(wrap, bar, flags);
  XP.pickOK = (xpBuildPick(), true); XP.live = xpLive();
  // three.js: its own small renderer, separate from the game's
  const cv = $('xpGlobe'), r = XP.r = new THREE.WebGLRenderer({canvas: cv, antialias: true}); r.setPixelRatio(Math.min(2, devicePixelRatio || 1));
  if (THREE.sRGBEncoding) r.outputEncoding = THREE.sRGBEncoding;
  const sc = XP.scene = new THREE.Scene(), cam = XP.cam = new THREE.PerspectiveCamera(40, 2, .05, 400);
  XP.view = {az: .3, el: .45, d: 4.2, vaz: 0, vel: 0, goal: null};
  // stars
  { const n = 2400, p = new Float32Array(n * 3); seed(77); for (let i = 0; i < n; i++) { const v = new THREE.Vector3(R(-1, 1), R(-1, 1), R(-1, 1)).normalize().multiplyScalar(R(120, 200)); p.set([v.x, v.y, v.z], i * 3) } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); sc.add(new THREE.Points(g, new THREE.PointsMaterial({color: 0xe8e4ff, size: .5, sizeAttenuation: true}))) }
  const ec = document.createElement('canvas'); ec.width = XP_W; ec.height = XP_H; const et = XP.etex = new THREE.CanvasTexture(ec); et.anisotropy = 8; if (THREE.sRGBEncoding) et.encoding = THREE.sRGBEncoding; xpPaint(et);
  const earth = XP.earth = new THREE.Mesh(new THREE.SphereGeometry(1, 96, 64), new THREE.MeshLambertMaterial({map: et})); sc.add(earth);
  const hc = document.createElement('canvas'); hc.width = XP_PW; hc.height = XP_PH; XP.htex = new THREE.CanvasTexture(hc);
  sc.add(new THREE.Mesh(new THREE.SphereGeometry(1.003, 96, 64), new THREE.MeshBasicMaterial({map: XP.htex, transparent: true, depthWrite: false})));
  // the atmosphere: a back-faced shell, brighter at the limb
  sc.add(new THREE.Mesh(new THREE.SphereGeometry(1.08, 64, 48), new THREE.ShaderMaterial({side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec3 vN;varying vec3 vV;void main(){vN=normalize(normalMatrix*normal);vec4 mv=modelViewMatrix*vec4(position,1.);vV=normalize(-mv.xyz);gl_Position=projectionMatrix*mv;}',
    fragmentShader: 'varying vec3 vN;varying vec3 vV;void main(){float f=pow(clamp(1.0+dot(vN,vV)*1.6,0.,1.),2.);gl_FragColor=vec4(.45,.65,1.,f*.55);}'})));
  sc.add(new THREE.AmbientLight(0x8890b0, .55)); const sun = XP.sun = new THREE.DirectionalLight(0xfff4e0, 1.05); sc.add(sun);
  XP.sunMesh = new THREE.Mesh(new THREE.SphereGeometry(2.4, 24, 16), new THREE.MeshBasicMaterial({color: 0xffe6a0})); sc.add(XP.sunMesh);
  // the city pins
  XP.pins = []; const lbl = $('xpLbl');
  for (const i in (typeof TCITY !== 'undefined' ? TCITY : {})) {
    const t = TCITY[i], v = xpLL(t.lat, t.lon, 1.006), m = new THREE.Mesh(new THREE.SphereGeometry(.011, 12, 8), new THREE.MeshBasicMaterial({color: 0xf2c230})); m.position.copy(v); sc.add(m);
    const el = document.createElement('div'); el.className = 'pin'; el.textContent = SCENARIOS[i] ? SCENARIOS[i].name : t.n; el.onclick = () => xpSelectCity(+i); lbl.append(el);
    XP.pins.push({i: +i, v, el});
  }
  // the canvases on Kepler orbits
  XP.planets = []; seed(1912);
  SCENARIOS.forEach((s, i) => {
    if (i >= 12) return; const k = XP.planets.length;
    const a = 1.9 + k * .42, e = [.05, .12, .02, .18, .08, .22, .04, .15, .1, .03, .2, .07][k], inc = R(-.22, .22), node = R(6.283), w = R(6.283), M0 = R(6.283), T = 16 * Math.pow(a / 1.9, 1.5);
    const rad = .05 + (k % 4) * .018, m = new THREE.Mesh(new THREE.SphereGeometry(rad, 32, 24), new THREE.MeshLambertMaterial({map: xpPlanetTex(s)}));
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(inc, node, 0, 'YXZ')), b = a * Math.sqrt(1 - e * e);
    const orbitPt = E => new THREE.Vector3(a * (Math.cos(E) - e), 0, b * Math.sin(E)).applyAxisAngle(new THREE.Vector3(0, 1, 0), w).applyQuaternion(q);
    const pts = []; for (let j = 0; j <= 180; j++) pts.push(orbitPt(j / 180 * 6.2832));
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({color: s.card ? s.card[0] : 0x8888aa, transparent: true, opacity: .45})); sc.add(line, m);
    if (k === 5) { const ring = new THREE.Mesh(new THREE.RingGeometry(rad * 1.5, rad * 2.3, 48), new THREE.MeshBasicMaterial({color: s.card[2] || 0xffffff, side: THREE.DoubleSide, transparent: true, opacity: .6})); ring.rotation.x = 1.2; m.add(ring) }
    const el = document.createElement('div'); el.className = 'pl'; el.textContent = s.name; el.onclick = () => xpSelectPlanet(i); lbl.append(el);
    XP.planets.push({i, m, line, a, e, T, M0, orbitPt, el});
  });
  // the ruler's arc
  XP.rLine = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({color: 0xf2c230})); sc.add(XP.rLine);
  xpInput(cv); xpFlagsBuild(); xpToolUI();
  bar.querySelectorAll('[data-f]').forEach(b => b.onclick = () => { XP.filter = b.dataset.f; bar.querySelectorAll('[data-f]').forEach(x => x.setAttribute('aria-pressed', x === b)); xpFlagsFilter() });
  $('xpQ').oninput = e => { XP.q = e.target.value.trim().toLowerCase(); xpFlagsFilter() };
  $('xpTools').querySelectorAll('[data-t]').forEach(b => b.onclick = () => { XP.tool = b.dataset.t; $('xpTools').querySelectorAll('[data-t]').forEach(x => x.setAttribute('aria-pressed', x === b)); xpToolUI() });
}

/* ---------- the flags ---------- */
function xpFlagsBuild() {
  const box = $('xpFlags'); box.replaceChildren(); XP.tiles = [];
  const order = XP_WORLD.c.map((e, k) => k).sort((a, b) => (XP.live[b] ? 1 : 0) - (XP.live[a] ? 1 : 0) || XP_WORLD.c[a].n.localeCompare(XP_WORLD.c[b].n));
  for (const k of order) {
    const e = XP_WORLD.c[k], b = document.createElement('button'); b.type = 'button'; b.className = XP.live[k] ? 'live' : ''; b.title = e.n + (XP.live[k] ? ' · ' + XP.live[k].map(i => SCENARIOS[i].name).join(', ') : ' · no map yet');
    b.innerHTML = `<img alt="" loading="lazy" src="${xpFlagURL(e.c)}"><span>${e.n}</span>`; b.onclick = () => xpSelectCountry(k, true);
    b.onmouseenter = () => xpHover(k); b.onmouseleave = () => xpHover(-1); box.append(b); XP.tiles[k] = b;
  }
  xpFlagsFilter();
}
function xpFlagsFilter() {
  let n = 0; XP_WORLD.c.forEach((e, k) => { const ok = (XP.filter === 'ALL' || XP.filter === 'LIVE' && XP.live[k] || e.k === XP.filter) && (!XP.q || e.n.toLowerCase().includes(XP.q) || e.c.toLowerCase() === XP.q); XP.tiles[k].hidden = !ok; if (ok) n++ });
  const lit = Object.keys(XP.live).length; $('xpCount').textContent = `${n} of ${XP_WORLD.c.length} flags · ${lit} countries with a map`;
}

/* ---------- highlight, selection and the info card ---------- */
function xpHL() {
  const cv = XP.htex.image, c = cv.getContext('2d'); c.clearRect(0, 0, XP_PW, XP_PH);
  const draw = (k, fill, stroke) => { const e = XP_WORLD.c[k]; if (!e) return; c.beginPath(); if (e.p) c.arc((e.p[1] + 180) / 360 * XP_PW, (90 - e.p[0]) / 180 * XP_PH, 7, 0, 6.283); else xpEach(e, XP_PW, XP_PH, (r, off) => xpPath(c, r, XP_PW, XP_PH, off)); c.fillStyle = fill; c.fill('evenodd'); c.strokeStyle = stroke; c.lineWidth = 2.5; c.stroke() };
  if (XP.sel && XP.sel.k >= 0) draw(XP.sel.k, 'rgba(242,194,48,.18)', '#f2c230');
  if (XP.hov >= 0) draw(XP.hov, 'rgba(255,255,255,.22)', '#ffffff');
  XP.htex.needsUpdate = true;
}
function xpHover(k) { if (k === XP.hov) return; XP.hov = k; xpHL(); XP.tiles && XP.tiles.forEach((t, j) => t.classList.toggle('hov', j === k)) }
function xpFly(lat, lon) { XP.view.goal = {az: Math.atan2(-Math.cos(lat * Math.PI / 180) * Math.sin(lon * Math.PI / 180), Math.cos(lat * Math.PI / 180) * Math.cos(lon * Math.PI / 180)), el: lat * Math.PI / 180, d: Math.min(XP.view.d, 3)} }
function xpCityRow(list) { return list.map(i => `<button type="button" class="chip go" data-play="${i}">▶ ${SCENARIOS[i].name}</button><button type="button" class="chip" data-survey="${i}">SURVEY</button>`).join('') }
function xpInfo(html) { const b = $('xpInfo'); b.innerHTML = html + '<div class="row"><button type="button" class="chip" data-x="1">CLOSE</button></div>'; b.hidden = false;
  b.querySelectorAll('[data-play]').forEach(x => x.onclick = () => xpPlay(+x.dataset.play)); b.querySelectorAll('[data-survey]').forEach(x => x.onclick = () => xpSurvey(+x.dataset.survey)); b.querySelector('[data-x]').onclick = () => { b.hidden = true; XP.sel = null; xpHL() } }
function xpSelectCountry(k, fly) {
  const e = XP_WORLD.c[k], live = XP.live[k] || []; XP.sel = {k, lat: xpCentre(e)[0], lon: xpCentre(e)[1]}; xpHL(); if (fly) xpFly(XP.sel.lat, XP.sel.lon);
  XP.tiles.forEach((t, j) => t.classList.toggle('sel', j === k)); if (!fly && XP.tiles[k]) XP.tiles[k].scrollIntoView({block: 'nearest', inline: 'center', behavior: 'smooth'});
  xpInfo(`<img alt="Flag of ${e.n}" src="${xpFlagURL(e.c)}"><b>${e.n}</b>${e.cap ? 'Capital: ' + e.cap + '<br>' : ''}<small>${e.k} · ${e.c}</small><br>` + (live.length ? `<span style="color:var(--amber)">◆ Mapped in Painted Front</span><div class="row">${xpCityRow(live)}</div>` : '<small>No map here yet. Its flag colours in the day a city is added.</small>'));
  if (XP.tool === 'sun') xpToolUI();
}
function xpSelectCity(i) { const t = TCITY[i], k = xpAt(t.lat, t.lon, true); XP.sel = {k, lat: t.lat, lon: t.lon, city: i}; xpHL(); xpFly(t.lat, t.lon); const e = XP_WORLD.c[k];
  xpInfo(`${e ? `<img alt="" src="${xpFlagURL(e.c)}">` : ''}<b>${SCENARIOS[i].name}</b>${e ? e.n + '<br>' : ''}<small>${t.lat.toFixed(2)}°, ${t.lon.toFixed(2)}° · ${t.ap} (${t.iata})</small><br><small>${SCENARIOS[i].brief || ''}</small><div class="row">${xpCityRow([i])}</div>`); if (XP.tool === 'sun') xpToolUI() }
function xpSelectPlanet(i) { const s = SCENARIOS[i], p = XP.planets.find(p => p.i === i); XP.sel = {k: -1, planet: i}; xpHL();
  xpInfo(`<b>${s.name}</b><small>${s.art}</small><br>${s.brief}<br><small>Orbit: a = ${p.a.toFixed(2)} Earth radii (toy scale) · e = ${p.e} · period ${p.T.toFixed(1)} s</small><div class="row"><button type="button" class="chip go" data-play="${i}">▶ LAND AND PLAY</button></div>`) }
function xpPlay(i) { JR.on = false; initAudio(); startLevel(i); lock() }

/* ---------- input: drag to orbit, wheel or pinch to zoom, click to pick ---------- */
function xpInput(cv) {
  const pts = new Map(); let down = null, moved = 0, pinch = 0;
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const hit = ev => { const b = cv.getBoundingClientRect(); ndc.set((ev.clientX - b.left) / b.width * 2 - 1, -(ev.clientY - b.top) / b.height * 2 + 1); ray.setFromCamera(ndc, XP.cam);
    const pl = ray.intersectObjects(XP.planets.map(p => p.m))[0], h = ray.intersectObject(XP.earth)[0];
    if (pl && (!h || pl.distance < h.distance)) return {planet: XP.planets.find(p => p.m === pl.object).i};
    if (!h) return null; const n = h.point.clone().normalize(); return {lat: Math.asin(n.y) * 180 / Math.PI, lon: Math.atan2(-n.z, n.x) * 180 / Math.PI} };
  cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); down = [e.clientX, e.clientY]; moved = 0; XP.view.goal = null; if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = Math.hypot(a[0] - b[0], a[1] - b[1]) } });
  cv.addEventListener('pointermove', e => {
    if (pts.has(e.pointerId)) {
      const p = pts.get(e.pointerId), dx = e.clientX - p[0], dy = e.clientY - p[1]; pts.set(e.pointerId, [e.clientX, e.clientY]); moved += Math.abs(dx) + Math.abs(dy);
      if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) XP.view.d = Math.min(16, Math.max(1.35, XP.view.d * pinch / d)); pinch = d; return }
      const k = .005 * Math.min(1, (XP.view.d - .9) / 3); XP.view.vaz = -dx * k; XP.view.vel = dy * k; XP.view.az += XP.view.vaz; XP.view.el = Math.max(-1.45, Math.min(1.45, XP.view.el + XP.view.vel)); cv.classList.add('drag'); return;
    }
    const h = hit(e); xpHover(h && h.lat !== undefined ? xpAt(h.lat, h.lon) : -1);
  });
  const up = e => { pts.delete(e.pointerId); cv.classList.remove('drag'); if (pts.size < 2) pinch = 0;
    if (down && moved < 6 && pts.size === 0) { const h = hit(e); if (h && h.planet !== undefined) xpSelectPlanet(h.planet); else if (h) { if (XP.tool === 'ruler') xpRuler(h); else { const k = xpAt(h.lat, h.lon); if (k >= 0) xpSelectCountry(k, false); if (XP.tool === 'sun') { XP.sel = Object.assign(XP.sel || {}, {lat: h.lat, lon: h.lon}); xpToolUI() } } } } down = null };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up); cv.addEventListener('pointerleave', () => { if (!pts.size) xpHover(-1) });
  cv.addEventListener('wheel', e => { e.preventDefault(); XP.view.goal = null; XP.view.d = Math.min(16, Math.max(1.35, XP.view.d * Math.exp(e.deltaY * .0012))) }, {passive: false});
}

/* ---------- the sun (a compact solar position: good to a fraction of a degree) ---------- */
function xpSunPos(ms, lat, lon) {
  const d = ms / 864e5 - 10957.5, rad = Math.PI / 180, g = (357.529 + .98560028 * d) * rad, q = 280.459 + .98564736 * d, L = (q + 1.915 * Math.sin(g) + .02 * Math.sin(2 * g)) * rad, e = (23.439 - 3.6e-7 * d) * rad;
  const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L)), dec = Math.asin(Math.sin(e) * Math.sin(L)), gmst = ((18.697374558 + 24.06570982441908 * d) % 24 + 24) % 24;
  const sub = {lat: dec / rad, lon: ((ra / rad - gmst * 15) % 360 + 540) % 360 - 180};
  if (lat === undefined) return sub;
  const H = (gmst * 15 + lon) * rad - ra, la = lat * rad, alt = Math.asin(Math.sin(la) * Math.sin(dec) + Math.cos(la) * Math.cos(dec) * Math.cos(H));
  const az = Math.atan2(-Math.sin(H), Math.tan(dec) * Math.cos(la) - Math.sin(la) * Math.cos(H));
  return Object.assign(sub, {alt: alt / rad, az: ((az / rad) + 360) % 360});
}
function xpSunChart(cv, lat, lon, ms) {   // sun height through the day: today, the June and December solstices
  const c = cv.getContext('2d'), W = cv.width, H = cv.height; c.fillStyle = '#0d0e12'; c.fillRect(0, 0, W, H);
  const y0 = H * .62, ky = (H * .55) / 90; c.strokeStyle = 'rgba(236,230,214,.25)'; c.beginPath(); c.moveTo(0, y0); c.lineTo(W, y0); c.stroke();
  c.fillStyle = 'rgba(236,230,214,.5)'; c.font = '9px monospace'; for (let h = 0; h <= 24; h += 6) { const x = h / 24 * W; c.fillText(h + 'h', Math.min(W - 16, x + 2), H - 3) } c.fillText('90°', 2, y0 - 90 * ky + 9);
  const day0 = new Date(ms); day0.setUTCHours(0, 0, 0, 0); const yr = day0.getUTCFullYear(), off = -lon / 15 * 36e5;
  const runs = [[day0.getTime(), '#f2c230', 'today'], [Date.UTC(yr, 5, 21), '#d9342b', '21 Jun'], [Date.UTC(yr, 11, 21), '#8fc7d9', '21 Dec']];
  runs.forEach(([t0, col, nm], j) => { c.strokeStyle = col; c.lineWidth = j ? 1.2 : 2; c.beginPath(); for (let m = 0; m <= 24 * 60; m += 10) { const p = xpSunPos(t0 + off + m * 6e4, lat, lon), x = m / 1440 * W, y = y0 - p.alt * ky; m ? c.lineTo(x, y) : c.moveTo(x, y) } c.stroke(); c.fillStyle = col; c.fillText(nm, W - 44, 10 + j * 11) });
  const now = xpSunPos(ms, lat, lon), solar = ((ms / 36e5 + lon / 15) % 24 + 24) % 24; c.fillStyle = '#fff'; c.beginPath(); c.arc(solar / 24 * W, y0 - now.alt * ky, 3.5, 0, 6.283); c.fill();
  let rise = null, set = null, noon = -90; for (let m = 0; m <= 1440; m += 2) { const a = xpSunPos(day0.getTime() + off + m * 6e4, lat, lon).alt; if (a > noon) noon = a; const b = xpSunPos(day0.getTime() + off + (m + 2) * 6e4, lat, lon).alt; if (a < -.833 && b >= -.833) rise = m; if (a >= -.833 && b < -.833) set = m }
  const hm = m => m === null ? '—' : String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
  return {now, rise: hm(rise), set: hm(set), noon};
}

/* ---------- the tools panel ---------- */
function xpToolUI() {
  const b = $('xpTool'); XP.rLine.visible = XP.tool === 'ruler';
  if (XP.tool === 'orbit') { b.innerHTML = `<small>Drag to turn the Earth, scroll or pinch to zoom. The twelve canvases orbit as planets: ellipses with the Earth at one focus, faster near it, with periods growing as a<sup>1.5</sup> (Kepler). Sunlight follows today's real date and time.</small>`; return }
  if (XP.tool === 'ruler') { b.innerHTML = `<small>Click two points on the Earth. The ruler follows the great circle, the shortest path over the surface.</small><div id="xpRo" style="margin-top:6px"></div><div class="cty"><button type="button" class="chip" id="xpRc">CLEAR</button></div>`; $('xpRc').onclick = () => { XP.ruler = []; xpRuler() }; xpRuler(); return }
  if (XP.tool === 'sun') {
    const now = XP.sunT || Date.now(), d = new Date(now), doy = Math.floor((now - Date.UTC(d.getUTCFullYear(), 0, 1)) / 864e5), hr = d.getUTCHours() + d.getUTCMinutes() / 60;
    b.innerHTML = `<label><small>Day of the year: <b id="xpDd"></b></small><input type="range" id="xpDay" min="0" max="364" value="${doy}"></label><label><small>Time (UTC): <b id="xpHh"></b></small><input type="range" id="xpHr" min="0" max="24" step=".25" value="${hr.toFixed(2)}"></label>
<div class="cty"><button type="button" class="chip" id="xpNow">NOW</button></div><div id="xpSo"></div><canvas id="xpSc" width="540" height="200"></canvas>`;
    const upd = () => { const t0 = Date.UTC(d.getUTCFullYear(), 0, 1) + (+$('xpDay').value) * 864e5 + (+$('xpHr').value) * 36e5; XP.sunT = t0; const dd = new Date(t0);
      $('xpDd').textContent = dd.toUTCString().slice(5, 11); $('xpHh').textContent = dd.toUTCString().slice(17, 22);
      const s = XP.sel && XP.sel.lat !== undefined ? XP.sel : null;
      if (s) { const r = xpSunChart($('xpSc'), s.lat, s.lon, t0); $('xpSo').innerHTML = `<small>At ${s.lat.toFixed(1)}°, ${s.lon.toFixed(1)}° (solar time): sun ${r.now.alt.toFixed(1)}° high, bearing ${r.now.az.toFixed(0)}°. Sunrise ${r.rise}, sunset ${r.set}, noon height ${r.noon.toFixed(1)}°.</small>`; $('xpSc').hidden = false }
      else { $('xpSo').innerHTML = '<small>Pick a city pin or click the Earth for that spot\'s sun path.</small>'; $('xpSc').hidden = true } };
    $('xpDay').oninput = $('xpHr').oninput = upd; $('xpNow').onclick = () => { XP.sunT = null; xpToolUI() }; upd(); return;
  }
  b.innerHTML = `<small>Site, terrain, heights, sections, the solar study and plan export all run inside a city. Pick one to open it with the survey panel. The game's own first-person view is the street-level view. Historical imagery isn't available: no archive is bundled.</small><div class="cty">${Object.keys(TCITY).map(i => `<button type="button" class="chip" data-sv="${i}">${SCENARIOS[i].name}</button>`).join('')}</div>`;
  b.querySelectorAll('[data-sv]').forEach(x => x.onclick = () => xpSurvey(+x.dataset.sv));
}
function xpRuler(h) {
  if (h) { if (XP.ruler.length >= 2) XP.ruler = []; XP.ruler.push(h) }
  const o = $('xpRo'), P = XP.ruler.map(p => xpLL(p.lat, p.lon));
  if (P.length === 2) {
    const ang = P[0].angleTo(P[1]), km = ang * 6371, pts = []; for (let j = 0; j <= 96; j++) { const t = j / 96; pts.push(new THREE.Vector3().copy(P[0]).multiplyScalar(Math.sin((1 - t) * ang)).addScaledVector(P[1], Math.sin(t * ang)).divideScalar(Math.sin(ang) || 1).normalize().multiplyScalar(1.01 + Math.sin(t * Math.PI) * ang * .04)) }
    XP.rLine.geometry.dispose(); XP.rLine.geometry = new THREE.BufferGeometry().setFromPoints(pts);
    const [a, b] = XP.ruler, r = Math.PI / 180, y = Math.sin((b.lon - a.lon) * r) * Math.cos(b.lat * r), x = Math.cos(a.lat * r) * Math.sin(b.lat * r) - Math.sin(a.lat * r) * Math.cos(b.lat * r) * Math.cos((b.lon - a.lon) * r), brg = (Math.atan2(y, x) / r + 360) % 360;
    const ka = xpAt(a.lat, a.lon), kb = xpAt(b.lat, b.lon), nm = k => k >= 0 ? XP_WORLD.c[k].n : 'open water';
    if (o) o.innerHTML = `<b style="font:900 22px var(--display)">${Math.round(km).toLocaleString()} km</b><br><small>${Math.round(km * .621371).toLocaleString()} mi · ${Math.round(km / 1.852).toLocaleString()} nmi · initial bearing ${brg.toFixed(0)}°<br>${nm(ka)} → ${nm(kb)} · about ${(km / 850).toFixed(1)} h by jet at 850 km/h</small>`;
  } else { XP.rLine.geometry.dispose(); XP.rLine.geometry = new THREE.BufferGeometry(); if (o) o.innerHTML = P.length ? '<small>Now click the second point.</small>' : '' }
}

/* ---------- the loop ---------- */
function xpFrame(t) {
  if (!XP.on) return; XP.raf = requestAnimationFrame(xpFrame);
  const cv = XP.r.domElement, w = cv.clientWidth, h = cv.clientHeight; if (!w) return;
  if (cv.width !== Math.round(w * XP.r.getPixelRatio()) || cv.height !== Math.round(h * XP.r.getPixelRatio())) { XP.r.setSize(w, h, false); XP.cam.aspect = w / h; XP.cam.updateProjectionMatrix() }
  const V = XP.view, dt = Math.min(.05, (t - (XP.t || t)) / 1000); XP.t = t;
  if (V.goal) { let da = V.goal.az - V.az; da = Math.atan2(Math.sin(da), Math.cos(da)); V.az += da * Math.min(1, dt * 4); V.el += (V.goal.el - V.el) * Math.min(1, dt * 4); V.d += (V.goal.d - V.d) * Math.min(1, dt * 3); if (Math.abs(da) < .002 && Math.abs(V.goal.el - V.el) < .002) V.goal = null }
  else if (!$('xpGlobe').classList.contains('drag')) { V.az += V.vaz; V.el = Math.max(-1.45, Math.min(1.45, V.el + V.vel)); V.vaz *= .92; V.vel *= .92 }
  XP.cam.position.set(Math.cos(V.el) * Math.cos(V.az) * V.d, Math.sin(V.el) * V.d, Math.cos(V.el) * Math.sin(V.az) * V.d); XP.cam.lookAt(0, 0, 0);
  // planets on their orbits: solve Kepler's equation M = E - e sin E for the eccentric anomaly
  const now = performance.now() / 1000;
  for (const p of XP.planets) { const M = p.M0 + now / p.T * 6.2832; let E = M; for (let j = 0; j < 6; j++) E -= (E - p.e * Math.sin(E) - M) / (1 - p.e * Math.cos(E)); p.m.position.copy(p.orbitPt(E)); p.m.rotation.y += dt * .4 }
  const ss = xpSunPos(XP.sunT || Date.now()), sd = xpLL(ss.lat, ss.lon); XP.sun.position.copy(sd).multiplyScalar(10); XP.sunMesh.position.copy(sd).multiplyScalar(90);
  XP.r.render(XP.scene, XP.cam);
  // labels: pins on the near side of the Earth, planets unless the Earth hides them
  const cp = XP.cam.position, proj = v => { const q = v.clone().project(XP.cam); return [(q.x + 1) / 2 * w, (1 - q.y) / 2 * h, q.z] };
  const hidden = v => { const d = v.clone().sub(cp), L = d.length(); d.divideScalar(L); const b = cp.dot(d), c = cp.lengthSq() - 1, disc = b * b - c; if (disc < 0) return false; const tt = -b - Math.sqrt(disc); return tt > 0 && tt < L };
  for (const p of XP.pins) { const vis = p.v.dot(cp) > 1.02 && V.d < 9; p.el.hidden = !vis; if (vis) { const [x, y] = proj(p.v); p.el.style.left = x + 'px'; p.el.style.top = y + 'px' } }
  for (const p of XP.planets) { const vis = !hidden(p.m.position); p.el.hidden = !vis; if (vis) { const [x, y] = proj(p.m.position.clone().add(new THREE.Vector3(0, .12, 0))); p.el.style.left = x + 'px'; p.el.style.top = y + 'px' } }
}
function xpStart() { xpBuild(); if (XP.on) return; XP.on = true; XP.t = 0; XP.raf = requestAnimationFrame(xpFrame) }
function xpStop() { XP.on = false; cancelAnimationFrame(XP.raf) }
{ const _go = go; go = function (name) { _go(name); if (name === 'Arcade' && !$('scrArcade').hidden) xpStart(); else xpStop() } }
// keep the globe in step with whatever brought the menu back (a finished mission, Missions from pause, the end of a journey)
setInterval(() => { const show = !$('menu').hidden && !$('scrArcade').hidden && state === 'menu'; if (XP.on && !show) xpStop(); else if (!XP.on && show) xpStart() }, 250);

/* ---------- the Explore door: the world map in Kandinsky's yellow, blue and red ---------- */
function xpDoorArt() {
  const cv = $('artK'); if (!cv) return; const c = cv.getContext('2d'), W = cv.width, H = cv.height; seed(1926);
  let g = c.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#f6ecb6'); g.addColorStop(.6, '#e6dcc4'); g.addColorStop(1, '#cfd8e6'); c.fillStyle = g; c.fillRect(0, 0, W, H);
  for (let i = 0; i < 18; i++) blot(c, R(W), R(H), R(50, 160), pick([0xf2c230, 0x2f4fa8, 0xd9342b, 0xffffff]), R(.08, .22));
  // the three great discs behind the map
  c.fillStyle = '#2f4fa8'; c.beginPath(); c.arc(W * .68, H * .33, 150, 0, 6.283); c.fill(); c.fillStyle = '#f2c230'; c.beginPath(); c.arc(W * .3, H * .3, 110, 0, 6.283); c.fill(); c.fillStyle = '#d9342b'; c.beginPath(); c.arc(W * .52, H * .55, 70, 0, 6.283); c.fill();
  // the continents, equirectangular, each country a plane of yellow, blue or red
  const mx = 10, my = 100, mw = W - 20, mh = mw / 2, put = (lo, la) => [mx + (lo + 180) / 360 * mw, my + (90 - la) / 180 * mh];
  const cols = ['#f2c230', '#2f4fa8', '#d9342b', '#f4efe0', '#141418'];
  XP_WORLD.c.forEach((e, k) => { if (e.p) return; c.beginPath(); for (const r of xpRings(e)) { r.forEach((p, j) => { const [x, y] = put(Math.max(-180, Math.min(180, p[0])), p[1]); j ? c.lineTo(x, y) : c.moveTo(x, y) }); c.closePath() } c.fillStyle = cols[(k * 7 + (e.k || '').length) % 3]; c.globalAlpha = .92; c.fill('evenodd'); c.globalAlpha = 1; c.strokeStyle = '#141418'; c.lineWidth = .7; c.stroke() });
  c.beginPath(); for (const s of XP_WORLD.o) { for (let i = 0; i < s.length; i += 2) { const [x, y] = put(s[i], s[i + 1]); i ? c.lineTo(x, y) : c.moveTo(x, y) } c.closePath() } c.fillStyle = '#f4efe0'; c.fill(); c.stroke();
  // the meridians as Kandinsky's lines, and the black arcs
  c.strokeStyle = '#141418'; c.lineCap = 'round'; c.lineWidth = 3; c.beginPath(); c.arc(W * .5, my + mh * .5, mh * .62, 3.4, 6.0); c.stroke(); c.lineWidth = 2; for (let i = 0; i < 5; i++) { c.beginPath(); c.moveTo(30 + i * 110, 60); c.lineTo(60 + i * 104, my + mh + 50); c.stroke() }
  c.lineWidth = 8; c.beginPath(); c.moveTo(W * .1, my + mh + 90); c.bezierCurveTo(W * .3, my + mh + 30, W * .6, my + mh + 150, W * .92, my + mh + 70); c.stroke();
  c.fillStyle = '#141418'; c.beginPath(); c.arc(W * .82, my + mh + 130, 18, 0, 6.283); c.fill(); c.fillStyle = '#d9342b'; c.beginPath(); c.arc(W * .82, my + mh + 130, 9, 0, 6.283); c.fill();
  c.save(); c.translate(W * .12, 40); c.rotate(-.2); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { c.fillStyle = cols[(i + j * 2) % 5]; c.fillRect(i * 12, j * 12, 12, 12) } c.restore();
  // the cities as amber pins
  for (const i in (typeof TCITY !== 'undefined' ? TCITY : {})) { const [x, y] = put(TCITY[i].lon, TCITY[i].lat); c.fillStyle = '#141418'; c.beginPath(); c.arc(x, y, 5, 0, 6.283); c.fill(); c.fillStyle = '#f4efe0'; c.beginPath(); c.arc(x, y, 2.5, 0, 6.283); c.fill() }
}
{ const _dd = drawDoors; drawDoors = function () { _dd(); try { xpDoorArt(); mpArt() } catch (e) { console.warn(e) } } }

/* ---------- multiplayer: the two boxes ---------- */
function mpArt() {
  for (const [id, fn] of [['tabCanvas', mpArtCanvas], ['tabWorld', mpArtWorld]]) {
    const b = $(id); if (!b) continue; let cv = b.querySelector('canvas');
    if (!cv) { cv = document.createElement('canvas'); cv.width = 620; cv.height = 300; cv.setAttribute('aria-hidden', 'true'); b.prepend(cv); b.classList.add('art') }
    fn(cv.getContext('2d'), cv.width, cv.height);
  }
}
function mpArtCanvas(c, W, H) {   // Kandinsky's discs, Dalí's soft clock on his shore, Mondrian's grid, in one picture
  seed(1931); let g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#0c1e42'); g.addColorStop(.45, '#3f7fa0'); g.addColorStop(.62, '#e8d27a'); g.addColorStop(1, '#6a5430'); c.fillStyle = g; c.fillRect(0, 0, W, H);
  // Mondrian's grid takes the right third
  const gx = W * .64; c.fillStyle = '#f4efe0'; c.fillRect(gx, 0, W - gx, H); c.fillStyle = '#d9342b'; c.fillRect(gx, 0, 120, 130); c.fillStyle = '#2f4fa8'; c.fillRect(gx + 150, 200, W - gx - 150, H - 200); c.fillStyle = '#f2c230'; c.fillRect(W - 40, 0, 40, 90);
  c.fillStyle = '#141418'; for (const [x, y, w, h] of [[gx, 0, 9, H], [gx + 120, 0, 9, H], [gx + 150, 0, 7, H], [gx, 130, W - gx, 9], [gx + 120, 200, W - gx - 120, 8], [W - 40, 0, 6, 200]]) c.fillRect(x, y, w, h);
  // Kandinsky's discs and lines over the sky, spilling across the grid
  for (const [x, y, r, col] of [[150, 80, 60, '#f2c230'], [150, 80, 34, '#2f4fa8'], [150, 80, 14, '#141418'], [330, 60, 30, '#d9342b'], [420, 120, 44, '#33254f'], [430, 112, 16, '#f2c230'], [520, 40, 22, '#e6a0a8']]) { c.fillStyle = col; c.beginPath(); c.arc(x, y, r, 0, 6.283); c.fill() }
  c.strokeStyle = '#141418'; c.lineCap = 'round'; c.lineWidth = 4; c.beginPath(); c.moveTo(40, 170); c.lineTo(560, 30); c.stroke(); c.lineWidth = 2; c.beginPath(); c.arc(260, 160, 90, 3.6, 5.4); c.stroke(); c.beginPath(); c.moveTo(240, 20); c.lineTo(300, 140); c.stroke();
  // Dalí's ledge and a soft clock draped over it, and one hanging from a branch
  c.fillStyle = '#a8854a'; c.fillRect(0, 222, 230, 80); c.fillStyle = '#7a5e30'; c.beginPath(); c.moveTo(230, 222); c.lineTo(262, 244); c.lineTo(262, 300); c.lineTo(230, 300); c.fill();
  const soft = (x, y, s, sag) => { c.save(); c.translate(x, y); c.fillStyle = '#d9a640'; c.beginPath(); c.moveTo(-40 * s, 0); c.bezierCurveTo(-42 * s, -36 * s, 40 * s, -40 * s, 44 * s, -2 * s); c.bezierCurveTo(46 * s, 20 * s, 30 * s, sag * s, 12 * s, (sag + 18) * s); c.bezierCurveTo(-4 * s, (sag + 30) * s, -14 * s, sag * .6 * s, -40 * s, 0); c.fill();
    c.fillStyle = '#e8e2c8'; c.beginPath(); c.ellipse(2 * s, -4 * s, 34 * s, 26 * s, .1, 0, 6.283); c.fill(); c.strokeStyle = '#141418'; c.lineWidth = 2; c.beginPath(); c.moveTo(2 * s, -4 * s); c.lineTo(2 * s, -22 * s); c.moveTo(2 * s, -4 * s); c.lineTo(18 * s, 2 * s); c.stroke(); c.restore() };
  soft(150, 226, 1.1, 46); c.strokeStyle = '#5e4f3c'; c.lineWidth = 8; c.beginPath(); c.moveTo(30, 222); c.lineTo(38, 120); c.stroke(); c.lineWidth = 4; c.beginPath(); c.moveTo(36, 140); c.quadraticCurveTo(90, 120, 150, 132); c.stroke(); soft(120, 150, .6, 50);
  c.fillStyle = 'rgba(0,0,0,.3)'; c.beginPath(); c.ellipse(420, 270, 120, 14, 0, 0, 6.283); c.fill();
}
function mpArtWorld(c, W, H) {   // the shared world: the game's own Blender monuments, rendered together (see blender/collage), or a painted stand-in
  if (typeof MP_WORLD_ART !== 'undefined') { const im = new Image(); im.onload = () => { c.drawImage(im, 0, 0, W, H) }; im.src = MP_WORLD_ART; return }
  let g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#ff5a8a'); g.addColorStop(.5, '#ffb347'); g.addColorStop(1, '#2f4fa8'); c.fillStyle = g; c.fillRect(0, 0, W, H);
  c.fillStyle = '#141418'; c.fillRect(0, H - 40, W, 40);
}
try { if ($('artK') && typeof XP_WORLD !== 'undefined') { xpDoorArt(); mpArt() } } catch (e) { console.warn(e) }

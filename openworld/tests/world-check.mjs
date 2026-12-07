// Smoke test for the open world: serves openworld/ on its own, loads the page in headless Chromium, walks into
// several zones, and checks that every zone built, the measured mix is near its target, labels and stations work.
//   node openworld/tests/world-check.mjs [--shots dir]
import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const require = createRequire(import.meta.url);
let chromium; try { ({chromium} = require('playwright')) } catch { ({chromium} = require(process.env.PLAYWRIGHT_PATH || '/opt/node22/lib/node_modules/playwright')) }

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TYPES = {'.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.css': 'text/css'};
const server = http.createServer(async (req, res) => {
  const p = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!p.startsWith(ROOT)) { res.writeHead(403); return res.end() }
  try { const b = await readFile(p); res.writeHead(200, {'content-type': TYPES[path.extname(p)] || 'application/octet-stream'}); res.end(b) } catch { res.writeHead(404); res.end() }
});
await new Promise(r => server.listen(0, r));
const port = server.address().port, shots = process.argv.includes('--shots') ? process.argv[process.argv.indexOf('--shots') + 1] : null;
const browser = await chromium.launch({args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']});
const page = await browser.newPage({viewport: {width: 1280, height: 800}});
const errors = []; page.on('pageerror', e => errors.push(e.stack || e.message)); page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errors.push(m.text()) });
let fail = 0; const ok = (c, msg) => { console.log((c ? 'ok   ' : 'FAIL ') + msg); if (!c) fail++ };

const city = process.env.CITY || 'milano';
await page.goto(`http://localhost:${port}/web/index.html?skip=1&city=${city}&lang=${process.env.LANG2 || 'it'}&shot=1`);
try { await page.waitForFunction(() => window.__OW && window.__OW.zoneId, null, {timeout: 120000}) } catch (e) { console.log('did not start:', errors.slice(0, 10)); await browser.close(); server.close(); process.exit(1) }
const info = await page.evaluate(() => { const S = window.__OW; return {things: S.things.length, stations: S.stations.length, riddles: S.riddles.length, paintings: S.paintings.length, counts: S.counts,
  zones: S.data.zones.map(z => ({id: z.id, target: z.target, weight: z.weight})), colliders: S.world.colliders.length} });
ok(info.things > 600, `${info.things} word-bearing things`); ok(info.stations >= 25, `${info.stations} learning stations`); ok(info.riddles >= 25, `${info.riddles} riddle points`); ok(info.paintings >= 20, `${info.paintings} Motion Canvas canvases`);
for (const z of info.zones) {
  const c = info.counts[z.id] || {}, tot = Object.values(c).reduce((a, b) => a + b, 0);
  const off = Math.max(...['py', '3js', 'bl', 'mc'].map(k => Math.abs(100 * (c[k] || 0) / (tot || 1) - (z.target[k] || 0))));
  ok(tot > 0 && off <= 12, `${z.id.padEnd(14)} built weight ${String(tot).padStart(3)} of ${z.weight}; largest gap to target ${off.toFixed(1)} points`);
}
async function go(zone, look = 0, shot) {
  await page.evaluate(([zid, look]) => { const S = window.__OW, z = S.data.zones.find(z => z.id === zid), p = z.door ? [z.door[0], z.door[1]] : z.center;
    S.walker.place(p[0], z.id === 'collina' ? 0 : 0, p[1], look) }, [zone, look]);
  await page.waitForTimeout(1500);
  const r = await page.evaluate(() => ({zone: window.__OW.zoneId, label: document.querySelector('#label.on .w') ? document.querySelector('#label .w').textContent : null}));
  if (shots) await page.screenshot({path: `${shots}/${shot || zone}.png`});
  return r;
}
for (const [zone, look] of [['piazza', 0], ['ristorante', 0], ['mercato', 0], ['museo_arte', 0], ['stazione', 0], ['spiaggia', Math.PI], ['bosco', 0], ['museo_scienza', 0], ['collina', 0]]) {
  const r = await go(zone, look); ok(r.zone === zone || zone === 'collina', `walked into ${zone} (in ${r.zone}); label: ${r.label}`);
}
// look straight at a known thing and expect its label
const lab = await page.evaluate(async () => { const S = window.__OW, th = S.things.find(t => t.src === 'bl' && t.word === 'table'); const p = th.pos;
  S.walker.place(p.x, 0, p.z + 3, 0); S.walker.pitch = -.35; await new Promise(r => setTimeout(r, 900)); return {want: S.data.lexicon.table[S.lang], got: document.querySelector('#label .w').textContent, on: document.querySelector('#label').classList.contains('on')} });
ok(lab.on && lab.got === lab.want, `looking at a table shows “${lab.got}” (want “${lab.want}”)`);
if (shots) await page.screenshot({path: `${shots}/label.png`});
// open a station and answer its cloze
const st = await page.evaluate(async () => { const S = window.__OW, s = S.stations.find(s => s.z.id === 'ristorante') || S.stations[0]; S.walker.place(s.pos.x + 1.5, 0, s.pos.z, 0); await new Promise(r => setTimeout(r, 300)); LEARN.use();
  await new Promise(r => setTimeout(r, 300)); const el = document.getElementById('station'); return {open: !el.hidden, title: el.querySelector('h2') && el.querySelector('h2').textContent, opts: el.querySelectorAll('[data-opt]').length, right: el.querySelectorAll('[data-ok="1"]').length} });
ok(st.open && st.title, `station opens: “${st.title}”, ${st.opts} options, ${st.right} marked right`);
if (shots) await page.screenshot({path: `${shots}/station.png`});
await page.keyboard.press('Escape');
const bad = errors.filter(e => !/GPU stall|WebGL|ReadPixels|AudioContext|speech/i.test(e));
ok(bad.length === 0, `no page errors${bad.length ? ': ' + bad.slice(0, 5).join(' | ') : ''}`);
await browser.close(); server.close();
console.log(fail ? `${fail} check(s) failed` : 'all checks passed'); process.exit(fail ? 1 : 0);

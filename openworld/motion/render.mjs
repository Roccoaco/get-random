// Motion Canvas -> sprite sheets: serves the project with Vite, renders every scene in headless Chromium
// via src/capture.ts, and writes ../web/assets/mc/<scene>.(jpg|png) plus a manifest.
import {createServer} from 'vite';
import {createRequire} from 'node:module';
const require = createRequire(import.meta.url);
let chromium; try { ({chromium} = require('playwright')) } catch { ({chromium} = require(process.env.PLAYWRIGHT_PATH || 'playwright')) }
import {mkdirSync, writeFileSync} from 'node:fs';
const server = await createServer({configFile: './vite.config.ts', server: {port: 5177}});
await server.listen();
const browser = await chromium.launch();
const page = await browser.newPage();
page.on('console', m => console.log('[page]', m.text()));
page.on('pageerror', e => console.log('[error]', e.message));
await page.goto('http://localhost:5177/capture.html');
await page.waitForFunction(() => window.renderSheets, null, {timeout: 60000});
page.setDefaultTimeout(300000);
const sheets = await page.evaluate(() => window.renderSheets());
mkdirSync('../web/assets/mc', {recursive: true});
const manifest = {size: 192, cols: 6, frames: 36, fps: 12, sheets: {}};
for (const [name, url] of Object.entries(sheets)) {
  const ext = url.startsWith('data:image/png') ? 'png' : 'jpg', file = `${name}.${ext}`;
  writeFileSync(`../web/assets/mc/${file}`, Buffer.from(url.split(',')[1], 'base64'));
  manifest.sheets[name] = file; console.log('wrote', file);
}
writeFileSync('../web/assets/mc/manifest.json', JSON.stringify(manifest, null, 1));
await browser.close(); await server.close();

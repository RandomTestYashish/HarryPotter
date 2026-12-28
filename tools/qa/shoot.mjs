// node tools/qa/shoot.mjs <outDir> name:query:WxH[:seconds] ...   (expects the server on $URL or http://localhost:4173)
import { createRequire } from 'node:module'; const { chromium } = createRequire(import.meta.url)('playwright-core');
import fs from 'node:fs'; const [out, ...jobs] = process.argv.slice(2), base = process.env.URL ?? 'http://localhost:4173'; fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ executablePath: process.env.CHROME ?? '/opt/pw-browsers/chromium', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
await Promise.all(jobs.map(async (j) => {
  const [name, query, size, secs, scale] = j.split(':'), [width, height] = size.split('x').map(Number), p = await b.newPage({ viewport: { width, height }, deviceScaleFactor: +(scale || 1) });
  p.on('console', (m) => ['error', 'warning'].includes(m.type()) && !/GPU stall|swiftshader/i.test(m.text()) && console.log(name, m.type(), m.text().slice(0, 600))); p.on('pageerror', (e) => console.log(name, 'pageerror', e.message));
  await p.goto(`${base}/?${query}`); await p.waitForFunction(() => document.body.classList.contains('ready') || document.body.classList.contains('failed'), null, { timeout: 90000 });
  if (secs) await p.evaluate((t) => { const a = window.__castle; a.renderer.setAnimationLoop(null); a.motion = 1; a.time = +t; a.render(0.0001); }, secs);
  await p.addStyleTag({ content: '*{transition:none!important}' }); await p.waitForTimeout(400); await p.screenshot({ path: `${out}/${name}.png` });
  const o = await p.evaluate(() => { const r = window.__castle?.renderer; return { scroll: [document.documentElement.scrollWidth - innerWidth, document.documentElement.scrollHeight - innerHeight], tris: window.__castle?.castle.userData.triangles, leaves: window.__castle?.env.trees.userData.count, tex: r?.info.memory.textures }; }); console.log(name, JSON.stringify(o)); await p.close();
}));
await b.close();

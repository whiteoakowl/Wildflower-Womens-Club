// Draws one round patch for each badge in content/expansion, in the same style as the first 135: thin border, large picture, no lettering.
// Usage: npm run art:expansion [-- slug slug ...]     (needs Playwright + Chromium)
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { palettes } from './palettes.mjs';
import { c } from './lib.mjs';
const { chromium } = createRequire(import.meta.url)('playwright'), root = fileURLToPath(new URL('../../', import.meta.url)), only = process.argv.slice(2);
const art = {}; for (const f of ['one', 'two', 'three', 'four']) if (existsSync(`${root}scripts/art/expansion/${f}.mjs`)) Object.assign(art, (await import(`./expansion/${f}.mjs`)).art);
for (const d of ['patches', 'patches/print']) mkdirSync(`${root}public/${d}`, { recursive: true });
const build = `${root}content/expansion/build/`, read = (f) => JSON.parse(readFileSync(build + f, 'utf8')), jobs = read('manifest.json').flatMap(({ slug }) => { const j = read(slug + '.json'); return (j.badges ?? j).map((b) => ({ slug: b.slug, title: b.name, cat: slug })); });
const hash = (s) => [...s].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) | 0, 7);
const wrap = (a) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="900" height="900"><g stroke="${c.ink}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${a}</g></svg>`;
const known = new Set(jobs.map((j) => j.slug)), stray = Object.keys(art).filter((s) => !known.has(s)); if (stray.length) throw new Error('No badge for drawing: ' + stray.join(', '));
const todo = jobs.filter((e) => art[e.slug] && (!only.length || only.includes(e.slug) || only.includes(e.cat))), browser = await chromium.launch(); let next = 0;
await Promise.all(Array.from({ length: 4 }, async () => {
  const page = await browser.newPage(); await page.goto(new URL('./engine.html', import.meta.url).href);
  while (next < todo.length) {
    const e = todo[next++], pal = palettes[e.cat];
    const [w, p] = await page.evaluate(async (o) => { await patch(o); return [out(440, 'image/webp', .82), out(620, 'image/jpeg', .8, '#ffffff')]; }, { svg: wrap(art[e.slug]), bg: pal[0], border: pal[1], accent: pal[2], seed: hash(e.slug) });
    writeFileSync(`${root}public/patches/${e.slug}.webp`, Buffer.from(w.split(',')[1], 'base64')); writeFileSync(`${root}public/patches/print/${e.slug}.jpg`, Buffer.from(p.split(',')[1], 'base64'));
  }
  await page.close();
})); await browser.close(); const left = jobs.filter((j) => !art[j.slug]); console.log(`${todo.length} patches drawn, ${left.length} of ${jobs.length} still need a drawing`);

// Renders every patch motif to embroidered artwork. Usage: npm run art [-- slug slug ...]   (needs Playwright + Chromium)
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { motifs, palettes } from './motifs.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const only = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const root = fileURLToPath(new URL('../../', import.meta.url));
const list = Object.entries(motifs).filter(([s]) => !only.length || only.includes(s));
const browser = await chromium.launch();
const hash = (s) => [...s].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) | 0, 7);
let next = 0;
await Promise.all(Array.from({ length: 4 }, async () => {
  const page = await browser.newPage();
  await page.goto(new URL('./engine.html', import.meta.url).href);
  while (next < list.length) {
    const [slug, m] = list[next++];
    const [bg, border, accent] = palettes[m.p] ?? m.p;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="900" height="900"><defs><clipPath id="r"><circle cx="100" cy="100" r="86"/></clipPath></defs><g clip-path="url(#r)"><g transform="translate(100 100) scale(${m.s ?? 1.04}) translate(-100 -100)" stroke="#3a322b" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round">${m.a}</g></g></svg>`;
    const [web, print] = await page.evaluate(async (a) => { await patch(a); return [out(440, 'image/webp', 0.82), out(800, 'image/jpeg', 0.84, '#ffffff')]; }, { svg, bg: m.bg ?? bg, border, accent, seed: hash(slug) });
    const save = (f, d) => writeFileSync(root + 'public/patches/' + f, Buffer.from(d.split(',')[1], 'base64'));
    save(`${slug}.webp`, web); save(`print/${slug}.jpg`, print);
  }
  await page.close();
}));
await browser.close();
console.log(`Rendered ${list.length} patches`);

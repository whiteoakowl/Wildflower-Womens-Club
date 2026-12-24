// Makes what goes with the patches: a coloring page and a thread list for each new badge, and a small picture of every round patch for lists in PDFs.
// Usage: npm run art:extras     (run after npm run art:expansion, then npm run expansion:build)
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { palettes } from './palettes.mjs';
import { c } from './lib.mjs';
const { chromium } = createRequire(import.meta.url)('playwright'), root = fileURLToPath(new URL('../../', import.meta.url)), art = {};
for (const f of ['one', 'two', 'three', 'four']) Object.assign(art, (await import(`./expansion/${f}.mjs`)).art);
for (const d of ['color', 'small']) mkdirSync(`${root}public/patches/${d}`, { recursive: true });
const read = (f) => JSON.parse(readFileSync(`${root}content/expansion/build/${f}`, 'utf8')), jobs = read('manifest.json').flatMap(({ slug }) => read(slug + '.json').map((b) => ({ slug: b.slug, title: b.name, cat: slug })));
const NAMES = { ink: 'Dark brown (outlines)', forest: 'Forest green', leaf: 'Leaf green', sage: 'Sage green', moss: 'Moss green', cream: 'Cream', white: 'Warm white', gold: 'Gold', sun: 'Sunny yellow', amber: 'Amber', rust: 'Rust', red: 'Red', rose: 'Rose pink', blush: 'Blush pink', plum: 'Plum', violet: 'Violet', lav: 'Lavender', teal: 'Teal', sky: 'Sky blue', blue: 'Blue', navy: 'Navy', brown: 'Brown', tan: 'Tan', wheat: 'Wheat', stone: 'Stone gray', slate: 'Slate gray', char: 'Charcoal', steel: 'Silver gray', skin: 'Peach', skin2: 'Warm brown' };
const byHex = Object.fromEntries(Object.entries(c).map(([k, v]) => [v, NAMES[k]])), threads = {};
for (const j of jobs) { const seen = [...new Set([palettes[j.cat][1], palettes[j.cat][2], c.ink, ...(art[j.slug].match(/#[0-9a-f]{6}/g) ?? [])])];
  threads[j.slug] = { fabric: palettes[j.cat][0], list: seen.map((h, i) => `${['Border', 'Rope ring'][i] ?? byHex[h] ?? 'Accent'} ${h}`) }; }
writeFileSync(`${root}content/expansion/threads.json`, JSON.stringify(threads));

const browser = await chromium.launch(); let next = 0;
await Promise.all(Array.from({ length: 4 }, async () => {
  const page = await browser.newPage({ viewport: { width: 760, height: 760 } }); await page.setContent('<style>body{margin:0}svg{display:block}</style><div></div>');
  while (next < jobs.length) {
    const j = jobs[next++]; await page.evaluate(({ svg, ink }) => {
      document.querySelector('div').innerHTML = `<svg viewBox="0 0 200 200" width="760" height="760"><defs><clipPath id="r"><circle cx="100" cy="100" r="84"/></clipPath></defs><g clip-path="url(#r)"><g id="art" stroke="#222" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${svg}</g></g><g fill="none" stroke="#222"><circle cx="100" cy="100" r="98" stroke-width="1.4"/><circle cx="100" cy="100" r="91" stroke-width=".8" stroke-dasharray="2.500 2"/><circle cx="100" cy="100" r="84" stroke-width="1.4"/></g></svg>`;
      // Thread becomes line art: shapes are left white, and wide stitched lines become outlines to fill in.
      for (const e of document.querySelectorAll('#art *')) { const f = e.getAttribute('fill'), s = e.getAttribute('stroke'), w = +e.getAttribute('stroke-width') || 1.8; e.removeAttribute('opacity'); if (f && f !== 'none') e.setAttribute('fill', f === ink && s !== 'none' ? '#222' : f === ink ? '#222' : '#fff');
        if (s && s !== 'none') { if (w >= 4 && s !== ink) { const o = e.cloneNode(); o.setAttribute('stroke', '#222'); o.setAttribute('stroke-width', w + 1.2); e.before(o); e.setAttribute('stroke', '#fff'); e.setAttribute('stroke-width', w - 1.8); } else e.setAttribute('stroke', '#222'), w < 4 && e.setAttribute('stroke-width', Math.min(w, 1.8)); } }
    }, { svg: art[j.slug], ink: c.ink });
    writeFileSync(`${root}public/patches/color/${j.slug}.png`, await sharp(await page.screenshot()).greyscale().png({ palette: true, colours: 8, compressionLevel: 9 }).toBuffer());
  } await page.close();
})); await browser.close();
const print = readdirSync(`${root}public/patches/print`).filter((f) => f.endsWith('.jpg')); for (const f of print) writeFileSync(`${root}public/patches/small/${f}`, await sharp(`${root}public/patches/print/${f}`).resize(200, 200).jpeg({ quality: 74, mozjpeg: true }).toBuffer());
console.log(`${jobs.length} coloring pages and thread lists, ${print.length} small pictures`);

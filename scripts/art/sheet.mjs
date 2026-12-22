// Contact sheet for reviewing patches: node scripts/art/sheet.mjs out.png [slug...]
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { motifs } from './motifs.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const [out, ...only] = process.argv.slice(2);
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1500, height: 900 } });
await p.setContent(`<body style="margin:8px;background:#fbf5e9;font:13px sans-serif;display:flex;flex-wrap:wrap">` + (only.length ? only : Object.keys(motifs)).map((s) => `<div style="width:${only.length && only.length < 13 ? 240 : 134}px;text-align:center"><img width="98%" src="data:image/webp;base64,${readFileSync(new URL(`../../public/patches/${s}.webp`, import.meta.url)).toString('base64')}"><br>${s}</div>`).join(''));
await p.waitForTimeout(300); await p.screenshot({ path: out, fullPage: true }); await b.close();

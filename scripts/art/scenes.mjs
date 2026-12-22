// Stitched hero scene, botanical borders, certificate frame and merchandise illustrations. Usage: node scripts/art/scenes.mjs [name...]
import { createRequire } from 'node:module';
import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { c, P, C, E, R, L, T, Rot, rep, leaf, flower, daisy, tulip, stem, lavender, fern, pine, heart, star, peaks } from './lib.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
let sd = 11; const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
const cone = (x, y, h, col, a = 0) => T(x, y, h / 60, a, L('M0 0Q3 -30 0 -52', c.forest, 2.6), leaf(1, -14, 20, -35), leaf(1, -20, 20, 215), rep(7, (i) => Rot(-78 + i * 26, 0, -54, E(0, -42, 4, 11, col, { 'stroke-width': 1.2 }))).replace(/cy="-42"/g, 'cy="-43"'), E(0, -56, 8, 6, c.rust));
const plant = (x, y, h, k = (rnd() * 7) | 0) => { const a = (rnd() - .5) * 18, f = h / 100; const tall = (head) => T(x, y, f, a, stem(0, 0, 0, -78, 6), leaf(1, -26, 26, -35), leaf(1, -36, 26, 212), leaf(1, -52, 18, -40), head);
  return [() => tall(flower(0, -86, 22, 8, c.rose)), () => tall(daisy(0, -86, 21)), () => tall(flower(0, -86, 21, 9, c.sun, c.brown)), () => lavender(x, y, h, a), () => tall(flower(0, -86, 20, 6, c.violet)), () => fern(x, y, h * .8, a), () => cone(x, y, h, c.rose, a)][k](); };
const meadow = (w, y, n, min, max) => { const o = []; for (let i = 0; i < n; i++) o.push([w * (i + rnd() * .9) / n, min + rnd() * (max - min)]); return o.map(([x, h], i) => plant(x, y + rnd() * 14, h, (i * 3 + ((rnd() * 2) | 0)) % 7)).join(''); };
const mini = (x, y, r, bg, inner) => C(x, y, r, c.gold) + C(x, y, r * .8, bg) + inner;
const woman = () => T(1190, 610, 1.62, 0,
  P('M-92 130C-100 60 -84 10 -46 -6L46 -6C84 10 100 60 92 130L96 260H-96Z', c.cream) + L('M-70 60Q-78 120 -76 190M72 60Q80 120 78 190M-50 14Q-62 40 -64 70M52 14Q62 40 66 70', c.wheat, 4) +
  P('M-34 -74C-54 -40 -58 10 -48 44C-36 60 -20 48 -10 60C2 48 16 62 28 50C46 52 58 10 50 -20C46 -50 40 -66 34 -74Z', '#a4522b') + L('M-30 -50Q-42 0 -34 42M-12 -56Q-20 0 -12 50M8 -56Q6 0 14 48M26 -52Q38 -6 34 38', '#c9743d', 4) +
  E(0, -72, 86, 19, c.tan) + P('M-46 -76C-46 -122 -26 -128 0 -118C26 -128 46 -122 46 -76Q0 -64 -46 -76Z', c.wheat) + P('M-46 -88Q0 -74 46 -88V-75Q0 -61 -46 -75Z', c.brown) + flower(32, -84, 13, 6, c.violet) + daisy(16, -80, 9) + leaf(42, -84, 20, -40) +
  P('M-58 44C-58 26 -46 20 -30 20H30C46 20 58 26 58 44V180C58 196 48 200 36 200H-36C-48 200 -58 196 -58 180Z', '#6b7746') + L('M-22 22C-22 4 22 4 22 22', c.brown, 6) + P('M-58 48H58V84C30 100 -30 100 -58 84Z', '#566238') + R(-40, 118, 80, 64, '#7d8a55', 8) + L('M-26 84V116M26 84V116', c.brown, 7) + R(-31, 100, 10, 12, c.gold, 1) + R(21, 100, 10, 12, c.gold, 1) +
  mini(-27, 64, 17, c.sky, T(-27, 66, .16, 0, T(-100, -100, 1, 0, peaks()))) + mini(14, 64, 17, c.cream, flower(14, 64, 11, 6, c.rose)) + mini(-16, 150, 20, c.cream, heart(-16, 151, .5)) + mini(24, 146, 15, c.lav, daisy(24, 146, 10)));
const hero = () => {
  const W = 2000, sky = ['#e9b98f', '#efc79b', '#f3d5ab', '#f6e0bd', '#f5dfc0'];
  const ridge = (y, amp, col, k) => P(`M0 ${y}` + rep(21, (i) => `L${i * 100} ${(y - amp * (Math.sin(i * k) + Math.sin(i * k * 2.3 + 1) * .5)).toFixed(0)}`) + 'V900H0Z', col, { stroke: 'none' });
  return sky.map((s, i) => R(0, i * 90, W, 95, s, 0, { stroke: 'none' })).join('') + E(560, 96, 300, 14, '#f8e6c9', { stroke: 'none' }) + E(1500, 150, 260, 12, '#f8e6c9', { stroke: 'none' }) + E(1040, 220, 340, 11, '#fae9cd', { stroke: 'none' }) +
    C(880, 318, 62, '#fbe7a6', { stroke: 'none' }) + ridge(380, 34, '#b3a6c4', .7) + ridge(430, 38, '#8d93b8', .9) + ridge(490, 34, '#64809f', .55) + ridge(552, 34, '#46707a', .8) + ridge(620, 26, '#3b6650', .6) +
    rep(26, (i) => pine(i < 13 ? i * 48 + 10 : 1430 + (i - 13) * 46, 700 + ((i * 37) % 30), 1.5 + ((i * 7) % 5) * .22, i % 3 ? c.forest : '#3f7350')) + ridge(690, 14, '#5d8448', 1.1) + ridge(745, 12, '#4f7a40', .8) +
    woman() + `<g>${meadow(960, 890, 34, 90, 210)}</g>` + `<g transform="translate(1400 0)">${meadow(620, 890, 24, 100, 260)}</g>` + `<g transform="translate(960 10)">${meadow(440, 890, 14, 50, 95)}</g>`;
};
const corner = () => stem(10, 392, 150, 60, -60, c.forest, 4) + stem(10, 392, 330, 210, 0, c.forest, 4).replace('Q170 301', 'Q160 250') + rep(5, (i) => leaf(46 + i * 14, 300 - i * 48, 44, -10 - i * 8) + leaf(42 + i * 14, 310 - i * 48, 40, 215 - i * 6)) + rep(4, (i) => leaf(110 + i * 52, 300 - i * 24, 42, -75) + leaf(120 + i * 52, 306 - i * 24, 38, 25)) +
  flower(152, 52, 44, 8, c.rose) + flower(336, 204, 38, 6, c.violet) + daisy(76, 130, 32) + flower(200, 262, 30, 9, c.sun, c.brown) + lavender(60, 380, 150, -14) + lavender(90, 384, 130, 34) + fern(40, 390, 110, 62) + flower(262, 150, 22, 6, c.lav) + stem(262, 150, 226, 262, 8);
const paper = '#fbf3e0';
const cert = () => { const k = (tx, ty, sx, sy) => `<g transform="translate(${tx} ${ty}) scale(${sx * .8} ${sy * .8}) translate(0 -400)">${corner()}</g>`;
  return R(40, 40, 1570, 1195, 'none', 6, { stroke: c.gold, 'stroke-width': 5 }) + R(56, 56, 1538, 1163, 'none', 4, { stroke: c.sage, 'stroke-width': 3 }) + k(36, 1240, 1, 1) + k(1614, 1240, -1, 1) + k(36, 36, 1, -1) + k(1614, 36, -1, -1); };
const spray = (x, y, s = 1) => T(x, y, s, 0, stem(0, 40, 0, -20) + stem(0, 34, -26, -4, -6) + stem(0, 34, 26, -4, 6) + leaf(0, 14, 22, -30) + leaf(0, 18, 22, 210) + flower(0, -28, 17, 8, c.rose) + flower(-28, -8, 12, 6, c.violet) + flower(28, -8, 12, 7, c.sun, c.brown) + lavender(-10, 26, 34, -30) + lavender(10, 26, 34, 30));
const pat = (x, y, r = 13, i = 0) => mini(x, y, r, [c.sky, c.cream, c.lav, c.blush][i % 4], [heart(x, y, r / 30), flower(x, y, r * .7, 6, c.rose), star(x, y, r * .6), daisy(x, y, r * .7)][i % 4]);
const cover = (col, extra) => R(46, 30, 112, 142, c.brown, 4) + R(50, 34, 112, 138, c.cream, 2) + R(42, 26, 112, 142, col, 4) + R(42, 26, 12, 142, c.brown, 2) + extra;
const merch = {
  'badge-book': cover(c.plum, R(66, 42, 78, 110, c.cream, 3) + spray(105, 98, 1.05) + pat(105, 138, 11, 0)),
  'badge-guide': cover(c.cream, spray(104, 86, 1.2) + R(60, 128, 88, 20, c.plum, 2)), 'journal': cover(c.forest, C(104, 92, 32, c.cream) + spray(104, 90, .85) + L('M154 90H142', c.gold, 6)),
  'field-guide': cover(c.teal, fern(104, 134, 84) + R(70, 142, 68, 12, c.gold, 2)), 'adventure-book': cover(c.rust, T(44, 34, .58, 0, peaks()) + star(104, 60, 12) + R(70, 134, 68, 14, c.cream, 2)),
  'banner': R(26, 30, 148, 7, c.brown, 3) + P('M44 37H156V150L100 178L44 150Z', c.wheat) + rep(9, (i) => pat(68 + (i % 3) * 32, 64 + ((i / 3) | 0) * 32, 13, i)), 'blanket': P('M34 48H166V152H34Z', c.sage) + rep(12, (i) => pat(54 + (i % 4) * 31, 72 + ((i / 4) | 0) * 29, 12, i + 1)) + rep(16, (i) => L(`M${38 + i * 8.3} 152v10`, c.cream, 3)),
  'frame': R(34, 34, 132, 132, c.brown, 3) + R(46, 46, 108, 108, c.cream, 0) + rep(9, (i) => pat(68 + (i % 3) * 32, 68 + ((i / 3) | 0) * 32, 13, i + 2)), 'display-board': R(28, 50, 144, 100, c.tan, 3) + R(36, 58, 128, 84, c.lav, 1) + rep(8, (i) => pat(56 + (i % 4) * 30, 80 + ((i / 4) | 0) * 36, 13, i)),
  'vest': P('M66 34L88 30Q100 60 112 30L134 34L142 78Q132 88 138 104L144 168H104V60L100 56L96 60V168H56L62 104Q68 88 58 78Z', '#77844f') + L('M100 58V168', c.brown, 3) + R(64, 126, 26, 28, '#66733f', 2) + R(110, 126, 26, 28, '#66733f', 2) + pat(78, 72, 11, 1) + pat(122, 72, 11, 0) + pat(80, 102, 11, 3) + pat(122, 102, 11, 2) + spray(123, 150, .4) + spray(77, 150, .4),
  'field-jacket': P('M64 40L88 32Q100 50 112 32L136 40L166 128L146 138L136 98V168H64V98L54 138L34 128Z', '#8a6f45') + L('M100 48V168', c.brown, 3) + R(72, 112, 22, 26, '#775d36', 2) + R(106, 112, 22, 26, '#775d36', 2) + spray(82, 84, .55) + spray(118, 84, .55), 'shirt': P('M62 42L86 34Q100 48 114 34L138 42L168 82L148 96L136 84V166H64V84L52 96L32 82Z', c.blush) + L('M100 46V166', c.white, 3) + spray(80, 78, .6) + spray(120, 78, .6),
  'sweatshirt': P('M64 42L84 34Q100 46 116 34L136 42L168 142L148 148L136 104V164H64V104L52 148L32 142Z', c.cream) + spray(100, 104, 1.05), 'bandana': P('M22 56Q100 40 178 56L100 166Z', c.teal) + spray(100, 96, .95) + daisy(56, 70, 8) + daisy(144, 70, 8), 'tote': L('M74 74C72 14 128 14 126 74', c.brown, 7) + P('M52 70H148L156 170H44Z', c.wheat) + spray(100, 122, 1.35),
  'hat': E(100, 128, 82, 20, c.forest) + P('M52 124C48 60 80 48 100 52C120 48 152 60 148 124Q100 138 52 124Z', '#3f7350') + L('M54 112Q100 126 146 112', c.gold, 6) + spray(100, 88, .65), 'sash': P('M46 26L76 24L156 160L128 176Z', c.plum) + rep(4, (i) => pat(74 + i * 20, 58 + i * 32, 13, i)), 'patch-bundle': pat(74, 72, 34, 1) + pat(130, 82, 34, 0) + pat(82, 132, 34, 2) + pat(136, 140, 30, 3),
};
const scenes = { hero: { w: 2000, h: 900, u: .78, svg: hero, back: 'flat', q: .8 }, meadow: { w: 1800, h: 230, u: .62, svg: () => meadow(1800, 226, 64, 80, 205), q: .82 }, corner: { w: 400, h: 400, u: .5, svg: corner, q: .85 }, certificate: { w: 1650, h: 1275, u: .62, svg: cert, back: paper, jpg: 1 }, 'meadow-print': { w: 1800, h: 230, u: .62, svg: () => meadow(1800, 226, 64, 80, 205), back: '#ffffff', jpg: 1 } };
for (const [k, a] of Object.entries(merch)) scenes['shop/' + k] = { w: 640, h: 640, vb: '0 0 200 200', u: .72, svg: () => a, back: '#f6ecd8', q: .84 };
const root = fileURLToPath(new URL('../../public/art/', import.meta.url)); mkdirSync(root + 'shop', { recursive: true });
const only = process.argv.slice(2), list = Object.entries(scenes).filter(([k]) => !only.length || only.includes(k));
const b = await chromium.launch(); let next = 0;
await Promise.all([1, 2, 3].map(async () => { const p = await b.newPage(); await p.goto(new URL('./engine.html', import.meta.url).href);
  while (next < list.length) { const [name, s] = list[next++]; sd = 11;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${s.vb ?? `0 0 ${s.w} ${s.h}`}" width="${s.w}" height="${s.h}"><g stroke="#3a322b" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">${s.svg()}</g></svg>`;
    const d = await p.evaluate(async ([o, t, q]) => { await scene(o); return dump(t, q); }, [{ svg, w: s.w, h: s.h, u: s.u, seed: 5, back: s.back }, s.jpg ? 'image/jpeg' : 'image/webp', s.q ?? .88]);
    writeFileSync(`${root}${name}.${s.jpg ? 'jpg' : 'webp'}`, Buffer.from(d.split(',')[1], 'base64')); } }));
await b.close(); console.log(`Rendered ${list.length} scenes`);

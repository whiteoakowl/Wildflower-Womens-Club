// Turns the club's own badge pictures (scripts/art/source/*.png, several to a sheet) into patches that match the rest: each one is
// cut out, its picture is re-sewn with the same satin stitches, and its edge gets the same merrowed border. Usage: node scripts/art/import.mjs
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const root = fileURLToPath(new URL('../../', import.meta.url));
// Listed the way they appear on the sheet: left to right, then top to bottom.
const sheets = { challenges: ['the-collector', 'the-explorer', 'the-maker', 'the-homesteader', 'the-community-heart', 'the-well-rounded-wildflower'], seasonal: ['winter-wonders', 'spring-awakening', 'summer-adventures', 'autumn-traditions'] };
// The sheet says 2026, but spring, summer, and autumn run in 2027. Where each 6 sits (x, y, tilt).
const years = { seasonal: [[681, 335, .2], [1057, 332, .2], [1433, 332, .2]] };
const browser = await chromium.launch();
await Promise.all(Object.entries(sheets).map(async ([sheet, slugs]) => {
  const page = await browser.newPage(); page.on('pageerror', (e) => { throw e; }); await page.goto(new URL('./engine.html', import.meta.url).href);
  const files = await page.evaluate(async ({ src, slugs, years }) => {
    // Turns the 6 of "2026" into a 7 in the same thread: the 6 is unpicked by letting the cloth around it close in, then the 7 is drawn at the same tilt.
    const nextYear = (x, [cx, cy, tilt]) => {
      const X0 = cx - 17, Y0 = cy - 26, W = 34, H = 52, im = x.getImageData(X0, Y0, W, H), D = im.data, hole = new Uint8Array(W * H), c = Math.cos(tilt), s = Math.sin(tilt);
      for (let Y = 0; Y < H; Y++) for (let X = 0; X < W; X++) { const a = X - 17, b = Y - 26; if (a * c + b * s > -11.5 && a * c + b * s < 13 && Math.abs(-a * s + b * c) < 21) hole[Y * W + X] = 1; }
      // Only cloth-colored neighbors count, so the purple of the 2 next door does not bleed in.
      const cloth = (i) => hole[i] || (D[i * 4 + 1] > 165 && D[i * 4 + 2] > 110), K = [...hole.keys()].filter((i) => hole[i]); for (const i of K) D.set([238, 217, 180], i * 4);
      for (let pass = 0; pass < 700; pass++) for (const i of K) { const q = [i - 1, i + 1, i - W, i + W].filter((j) => j >= 0 && j < W * H && cloth(j)); for (let k = 0; k < 3; k++) D[i * 4 + k] = Math.round(q.reduce((a, j) => a + D[j * 4 + k], 0) / q.length); }
      x.putImageData(im, X0, Y0); x.save(); x.translate(cx + 1.5, cy); x.rotate(tilt); x.lineCap = x.lineJoin = 'round';
      const seven = (w, col) => { x.strokeStyle = col; x.lineWidth = w; x.beginPath(); x.moveTo(-7.6, -10.6); x.quadraticCurveTo(-7.4, -13.4, -4.5, -13.2); x.lineTo(7.4, -13.4); x.bezierCurveTo(3.4, -5, -1, 3, -2.6, 13.6); x.stroke(); };
      seven(6.8, '#2a0f40'); seven(4.4, '#451763'); x.restore();
    };
    const img = new Image(); img.src = src; await img.decode(); const w = img.width, h = img.height, k0 = new OffscreenCanvas(w, h), x0 = k0.getContext('2d'); x0.drawImage(img, 0, 0); for (const r of years) nextYear(x0, r); const d = x0.getImageData(0, 0, w, h).data;
    // Paper and its soft shadow: pale, colorless, and reachable from the edge of the sheet.
    const paper = (i) => { const r = d[i * 4], g = d[i * 4 + 1], b = d[i * 4 + 2]; return Math.max(r, g, b) - Math.min(r, g, b) < 75 && Math.max(r, g, b) > 165; };
    const lab = new Int32Array(w * h), fill = (s, id, ok) => { const q = [s]; lab[s] = id; let n = 0, box = [w, h, 0, 0]; while (q.length) { const i = q.pop(), X = i % w, Y = (i / w) | 0; n++; box = [Math.min(box[0], X), Math.min(box[1], Y), Math.max(box[2], X), Math.max(box[3], Y)]; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const x = X + a, y = Y + b, j = y * w + x; if (x >= 0 && y >= 0 && x < w && y < h && !lab[j] && ok(j)) { lab[j] = id; q.push(j); } } } return { id, n, box }; };
    for (let i = 0; i < w * h; i++) { const X = i % w, Y = (i / w) | 0; if ((!X || !Y || X === w - 1 || Y === h - 1) && !lab[i] && paper(i)) fill(i, -1, paper); }
    let found = []; for (let i = 0, id = 1; i < w * h; i++) if (!lab[i]) { const f = fill(i, id++, () => true); if (f.n > 20000) found.push(f); }
    if (found.length !== slugs.length) throw Error(`Found ${found.length} patches, expected ${slugs.length}`);
    const mid = (f) => (f.box[1] + f.box[3]) / 2; found.sort((a, b) => (Math.abs(mid(a) - mid(b)) > 200 ? mid(a) - mid(b) : a.box[0] - b.box[0]));
    const S = 900, res = [], kernel = []; for (let a = -3; a <= 3; a++) for (let c = -3; c <= 3; c++) if ((a || c) && Math.hypot(a, c) < 3.3) kernel.push([a, c]);
    for (const [n, f] of found.entries()) {
      const [x1, y1, x2, y2] = f.box, bw = x2 - x1 + 1, bh = y2 - y1 + 1, z = 872 / Math.max(bw, bh), ox = (S - bw * z) / 2, oy = (S - bh * z) / 2;
      // The cut-out, enlarged with smooth edges.
      const cut = new OffscreenCanvas(w, h), cx = cut.getContext('2d'), cd = cx.createImageData(w, h); for (let i = 0; i < w * h; i++) if (lab[i] === f.id) { cd.data.set(d.subarray(i * 4, i * 4 + 3), i * 4); cd.data[i * 4 + 3] = 255; } cx.putImageData(cd, 0, 0);
      const big = new OffscreenCanvas(S, S), bx = big.getContext('2d', { willReadFrequently: true }); bx.imageSmoothingQuality = 'high'; bx.drawImage(cut, x1, y1, bw, bh, ox, oy, bw * z, bh * z);
      const B = bx.getImageData(0, 0, S, S).data, inside = new Uint8Array(S * S); for (let i = 0; i < S * S; i++) inside[i] = B[i * 4 + 3] > 127 ? 1 : 0;
      // Distance in from the edge.
      const D = new Float32Array(S * S); for (let i = 0; i < S * S; i++) D[i] = inside[i] ? 1e4 : 0; const at = (X, Y) => (X < 0 || Y < 0 || X >= S || Y >= S ? 0 : D[Y * S + X]);
      for (let Y = 0; Y < S; Y++) for (let X = 0; X < S; X++) { const i = Y * S + X; if (D[i]) D[i] = Math.min(D[i], at(X - 1, Y) + 1, at(X, Y - 1) + 1, at(X - 1, Y - 1) + 1.414, at(X + 1, Y - 1) + 1.414); }
      for (let Y = S - 1; Y >= 0; Y--) for (let X = S - 1; X >= 0; X--) { const i = Y * S + X; if (D[i]) D[i] = Math.min(D[i], at(X + 1, Y) + 1, at(X, Y + 1) + 1, at(X + 1, Y + 1) + 1.414, at(X - 1, Y + 1) + 1.414); }
      // Quiet the painted-on texture (edge-keeping blur), so each shape is one thread color before it is sewn.
      let A = Float32Array.from(B); for (let pass = 0; pass < 3; pass++) { const O = new Float32Array(A); for (let Y = 0; Y < S; Y++) for (let X = 0; X < S; X++) { const i = (Y * S + X) * 4; if (!inside[i / 4]) continue; let t = 1, r = A[i], g = A[i + 1], b = A[i + 2]; for (const [a, c] of kernel) { const x = X + a, y = Y + c; if (x < 0 || y < 0 || x >= S || y >= S) continue; const j = (y * S + x) * 4; if (!inside[j / 4]) continue; const e = (A[j] - A[i]) ** 2 + (A[j + 1] - A[i + 1]) ** 2 + (A[j + 2] - A[i + 2]) ** 2, q = Math.exp(-e / 2600); t += q; r += A[j] * q; g += A[j + 1] * q; b += A[j + 2] * q; } O[i] = r / t; O[i + 1] = g / t; O[i + 2] = b / t; } A = O; }
      const flat = new OffscreenCanvas(S, S), fx = flat.getContext('2d', { willReadFrequently: true }), fd = fx.createImageData(S, S); for (let i = 0; i < S * S; i++) { fd.data[i * 4] = A[i * 4]; fd.data[i * 4 + 1] = A[i * 4 + 1]; fd.data[i * 4 + 2] = A[i * 4 + 2]; fd.data[i * 4 + 3] = inside[i] ? 255 : 0; } fx.putImageData(fd, 0, 0);
      const k = document.getElementById('k'); k.width = k.height = S; const x = k.getContext('2d'); x.clearRect(0, 0, S, S); const R = rng(n * 977 + 13);
      x.save(); x.shadowColor = 'rgba(60,40,20,.45)'; x.shadowBlur = 10; x.shadowOffsetY = 4; x.drawImage(flat, 0, 0); x.restore();
      const em = new OffscreenCanvas(S, S), ex = em.getContext('2d'); stitch(ex, flat, S, R, { w: 2.9, len: 21 }); ex.globalCompositeOperation = 'destination-in'; ex.drawImage(flat, 0, 0); x.drawImage(em, 0, 0);
      // The drawn outlines and lettering go back over the stitches, so small words stay easy to read.
      const ink = new OffscreenCanvas(S, S), ix = ink.getContext('2d'), id = ix.createImageData(S, S); for (let i = 0; i < S * S; i++) { const l = A[i * 4] * .3 + A[i * 4 + 1] * .59 + A[i * 4 + 2] * .11; if (inside[i] && D[i] > 30) { id.data.set([A[i * 4], A[i * 4 + 1], A[i * 4 + 2]], i * 4); id.data[i * 4 + 3] = Math.max(0, Math.min(1, (105 - l) / 45)) * 150; } } ix.putImageData(id, 0, 0); x.drawImage(ink, 0, 0);
      // Merrowed border: thread wrapped over the edge, all the way round.
      const BAND = 34, pts = [], sx = (X, Y) => [at(X + 3, Y) - at(X - 3, Y), at(X, Y + 3) - at(X, Y - 3)]; for (let Y = 1; Y < S; Y++) for (let X = 1; X < S; X++) if (Math.abs(D[Y * S + X] - BAND / 2) < .75) pts.push([X, Y]);
      const start = pts[0], used = new Uint8Array(pts.length), path = [start]; used[0] = 1; for (;;) { const p = path.at(-1); let best = -1, bd = 40; for (let i = 0; i < pts.length; i++) if (!used[i]) { const e = Math.hypot(pts[i][0] - p[0], pts[i][1] - p[1]); if (e < 3) { used[i] = 1; if (path.length > 2) continue; } if (e < bd) { bd = e; best = i; } } if (best < 0 || (path.length > 60 && Math.hypot(p[0] - start[0], p[1] - start[1]) < 4)) break; used[best] = 1; path.push(pts[best]); }
      const G = [214, 160, 32], smooth = path.map((p, i) => { let a = 0, b = 0, c = 0; for (let j = -3; j <= 3; j++) { const q = path[(i + j + path.length) % path.length]; a += q[0]; b += q[1]; c++; } return [a / c, b / c]; });
      let len = 0; const cum = smooth.map((p, i) => { const q = smooth[(i + 1) % smooth.length]; const o = len; len += Math.hypot(q[0] - p[0], q[1] - p[1]); return o; }); const count = Math.round(len / 7.2); x.lineCap = 'round';
      const pass = (from) => { for (let c = from, i = 0; c < count; c++) { const t = c / count * len; while (i < cum.length - 1 && cum[i + 1] <= t) i++; const p = smooth[i], q = smooth[(i + 1) % smooth.length], s = Math.min(1, (t - cum[i]) / (Math.hypot(q[0] - p[0], q[1] - p[1]) || 1)), X = p[0] + (q[0] - p[0]) * s, Y = p[1] + (q[1] - p[1]) * s, a = smooth[(i + 5) % smooth.length], b = smooth[(i - 4 + smooth.length) % smooth.length], tl = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, tx = (a[0] - b[0]) / tl, ty = (a[1] - b[1]) / tl; let nx = -ty, ny = tx; const g = sx(X | 0, Y | 0); if (nx * g[0] + ny * g[1] < 0) { nx = -nx; ny = -ny; }
        const L = BAND / 2 + (R() - .5) * 2, sl = 5, l = .92 - ny * -.22 + (R() - .5) * .12, P = [X - nx * L - tx * sl, Y - ny * L - ty * sl], Q = [X + nx * L + tx * sl, Y + ny * L + ty * sl];
        for (const [col, w, m, al] of [[.5, 9.6, 0, 1], [1, 6.6, 0, 1], [1.35, 2.7, .22, .7]]) { x.globalAlpha = al; x.strokeStyle = shade(...G, col * l); x.lineWidth = w; x.beginPath(); x.moveTo(P[0] + (Q[0] - P[0]) * m, P[1] + (Q[1] - P[1]) * m); x.lineTo(Q[0] - (Q[0] - P[0]) * m, Q[1] - (Q[1] - P[1]) * m); x.stroke(); } x.globalAlpha = 1; } };
      pass(0); res.push([out(560, 'image/webp', .84), out(800, 'image/jpeg', .85, '#ffffff'), out(800, 'image/png')]);
    } return res;
  }, { src: 'data:image/png;base64,' + readFileSync(new URL(`./source/${sheet}.png`, import.meta.url)).toString('base64'), slugs, years: years[sheet] ?? [] });
  files.forEach((f, i) => ['.webp', '.jpg', '.png'].forEach((e, j) => writeFileSync(`${root}public/patches/${j ? 'print/' : ''}${slugs[i]}${e}`, Buffer.from(f[j].split(',')[1], 'base64'))));
}));
await browser.close();
const sharp = createRequire(import.meta.url)('sharp'); await Promise.all(Object.values(sheets).flat().map(async (s) => { const f = `${root}public/patches/print/${s}.png`; writeFileSync(f, await sharp(readFileSync(f)).png({ palette: true, colours: 256, effort: 8 }).toBuffer()); }));
console.log('Sewed 10 patches');

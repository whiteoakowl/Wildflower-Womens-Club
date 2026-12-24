// Makes the website logo from the owner's artwork. The cream background becomes white, and the site blends it away, so the logo sits on any light color.
// Usage: node scripts/art/logo.mjs path/to/logo.png
import sharp from 'sharp';
const src = process.argv[2], { data, info } = await sharp(src).removeAlpha().raw().toBuffer({ resolveWithObject: true }), { width: w, height: h } = info;
const paper = [0, 1, 2].map((k) => { const v = []; for (let x = 0; x < w; x += 4) v.push(data[(5 * w + x) * 3 + k], data[((h - 6) * w + x) * 3 + k]); return v.sort((a, b) => a - b)[Math.floor(v.length * 0.1)]; });
let l = w, t = h, r = 0, b = 0;
for (let i = 0; i < w * h; i++) { let low = 255; for (let k = 0; k < 3; k++) { const v = Math.min(255, (data[i * 3 + k] / paper[k]) * 255 + 2); data[i * 3 + k] = v; low = Math.min(low, v); } if (low < 190) { const x = i % w, y = (i / w) | 0; l = Math.min(l, x); r = Math.max(r, x); t = Math.min(t, y); b = Math.max(b, y); } }
const crop = { left: Math.max(0, l - 6), top: Math.max(0, t - 6), width: Math.min(w, r + 7) - Math.max(0, l - 6), height: Math.min(h, b + 7) - Math.max(0, t - 6) };
const out = await sharp(data, { raw: { width: w, height: h, channels: 3 } }).extract(crop).resize({ width: 640 }).webp({ quality: 88 }).toFile('public/art/logo.webp'); console.log(paper, crop, out.width, out.height, out.size);

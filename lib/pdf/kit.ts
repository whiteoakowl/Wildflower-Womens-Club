import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { CLUB } from '../brand';
import { PDFDocument, PDFFont, PDFImage, PDFPage, BlendMode, appendBezierCurve, clip, closePath, endPath, moveTo, popGraphicsState, pushGraphicsState, rgb, type RGB } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';

/** US Letter in points, with margins wide enough for home printers and hole punching. */
export const W = 612, H = 792, M = 58;
export const hex = (h: string): RGB => rgb(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255);
const C = { ink: hex('#33302b'), soft: hex('#645d52'), forest: hex('#2f5d3a'), plum: hex('#6d3a75'), line: hex('#d8c8a8'), linen: hex('#f3e9d6'), sage: hex('#dfe8d3'), gold: hex('#c39236'), butter: hex('#f9ebc8'), white: rgb(1, 1, 1), black: rgb(0, 0, 0) };
export type Face = 'display' | 'body' | 'bold' | 'script' | 'italic';
const FACES: Record<Face, [string, string]> = { display: ['alegreya', '700-normal'], body: ['alegreya-sans', '400-normal'], bold: ['alegreya-sans', '700-normal'], italic: ['alegreya', '400-italic'], script: ['courgette', '400-normal'] };
const SUBSETS = ['latin', 'latin-ext', 'vietnamese', 'cyrillic', 'greek'];
const cache = new Map<string, Promise<Buffer | null>>();
const file = (face: Face, sub: string) => { const [f, w] = FACES[face], k = `${f}-${sub}-${w}`; if (!cache.has(k)) cache.set(k, readFile(path.join(process.cwd(), 'node_modules/@fontsource', f, 'files', `${k}.woff`)).catch(() => null)); return cache.get(k)!; };
type Loader = (src: string) => Promise<Uint8Array | null>;
type Face1 = { font: PDFFont; has: Set<number> };

/** Challenge patches come in many outlines. Their print files are see-through PNGs instead of round pictures on white. */
const SHAPED = /^\/patches\/(?:print\/)?(?:the-(?:collector|explorer|maker|homesteader|community-heart|well-rounded-wildflower)|(?:winter-wonders|spring-awakening|summer-adventures|autumn-traditions))\.\w+$/;
export class Kit {
  doc!: PDFDocument; page!: PDFPage; y = 0; ink = false; footer = ''; /** Printed at the top of each page. */ header = ''; number = false; n = 0; /** Page height, and how much larger to set type that will be shrunk to a half page. */ h = H; z = 1; private fonts = new Map<Face, Face1[]>(); private images = new Map<string, PDFImage | null>();
  private load: Loader; constructor(load: Loader) { this.load = load; }
  static async create(load: Loader, o: { title: string; footer?: string; ink?: boolean; text?: string }) {
    const k = new Kit(load); k.doc = await PDFDocument.create(); k.doc.registerFontkit(fontkit as any); k.ink = Boolean(o.ink); k.footer = o.footer ?? '';
    k.doc.setTitle(o.title, { showInWindowTitleBar: true }); k.doc.setAuthor(CLUB); k.doc.setCreator(CLUB); k.doc.setLanguage('en-US');
    const wide = /[^\u0000-\u00ff\u2010-\u2026]/.test(o.text ?? ''); // most documents only need the basic alphabet
    await Promise.all((Object.keys(FACES) as Face[]).map(async (face) => { const list: Face1[] = []; for (const s of wide ? SUBSETS : SUBSETS.slice(0, 1)) { const b = await file(face, s); if (b) { const font = await k.doc.embedFont(b, { subset: true, features: { liga: false, dlig: false } }); list.push({ font, has: new Set(font.getCharacterSet()) }); } } k.fonts.set(face, list); }));
    return k;
  }
  /** Splits text into runs that each font can draw. Characters nobody can draw become a plain letter or a question mark. */
  private runs(t: string, face: Face) {
    const fs = this.fonts.get(face)!, out: { font: PDFFont; s: string }[] = [];
    for (const raw of t.normalize('NFC').replace(/[\u00a0\t]/g, ' ').replace(/[\u200b-\u200f\ufe0f]/g, '')) {
      let ch = raw, f = fs.find((x) => x.has.has(ch.codePointAt(0)!)); if (!f) { ch = raw.normalize('NFD')[0]; f = fs.find((x) => x.has.has(ch.codePointAt(0)!)); } if (!f) { ch = /\p{Extended_Pictographic}/u.test(raw) ? '' : '?'; f = fs[0]; }
      const last = out[out.length - 1]; if (last && last.font === f.font) last.s += ch; else out.push({ font: f.font, s: ch });
    }
    return out.filter((r) => r.s);
  }
  width(t: string, face: Face, size: number) { return this.runs(t, face).reduce((n, r) => n + r.font.widthOfTextAtSize(r.s, size), 0); }
  col(c: RGB) { return this.ink ? C.black : c; }
  draw(t: string, x: number, y: number, size: number, face: Face = 'body', color: RGB = C.ink) { for (const r of this.runs(t, face)) { this.page.drawText(r.s, { x, y, size, font: r.font, color: this.col(color) }); x += r.font.widthOfTextAtSize(r.s, size); } }
  center(t: string, y: number, size: number, face: Face = 'body', color: RGB = C.ink, cx = this.page.getWidth() / 2, max = 1e4) { let s = size; while (s > 7 && this.width(t, face, s) > max) s -= 0.5; this.draw(t, cx - this.width(t, face, s) / 2, y, s, face, color); }
  private words = new Map<string, number>();
  /** Each word is measured once. Long stories repeat most of their words. */
  private span(w: string, face: Face, size: number) { const k = face + w; let n = this.words.get(k); if (n === undefined) this.words.set(k, n = this.width(w, face, 1000) / 1000); return n * size; }
  wrap(t: string, max: number, size: number, face: Face = 'body') {
    const lines: string[] = [], gap = this.span(' ', face, size); let wide = 0;
    for (const para of String(t ?? '').replace(/\r/g, '').split('\n')) {
      let cur = ''; for (let word of para.split(' ')) {
        while (this.span(word, face, size) > max) { let i = word.length - 1; while (i > 1 && this.width(word.slice(0, i), face, size) > max) i--; if (cur) { lines.push(cur); cur = ''; } lines.push(word.slice(0, i)); word = word.slice(i); }
        const w = this.span(word, face, size), next = cur ? wide + gap + w : w; if (next > max && cur) { lines.push(cur); cur = word; wide = w; } else { cur = cur ? cur + ' ' + word : word; wide = next; }
      } lines.push(cur);
    } return lines;
  }
  add(o: { bare?: boolean; w?: number; h?: number } = {}) {
    this.page = this.doc.addPage([o.w ?? W, o.h ?? this.h]); this.y = (o.h ?? this.h) - M; this.n++;
    if (!o.bare && this.header) this.draw(this.header, M, this.h - 38, 9.5, 'body', C.soft);
    if (!o.bare) { this.page.drawLine({ start: { x: M, y: 44 }, end: { x: (o.w ?? W) - M, y: 44 }, thickness: 0.6, color: this.ink ? hex('#999999') : C.line }); this.draw(this.footer, M, 30, 9.5, 'body', C.soft); const s = String(this.n); this.draw(s, (o.w ?? W) - M - this.width(s, 'bold', 9.5), 30, 9.5, 'bold', C.soft); }
    return this;
  }
  room(h: number) { if (this.y - h < 62) this.add(); return this; }
  text(t: string, o: { size?: number; face?: Face; color?: RGB; gap?: number; x?: number; max?: number; lead?: number } = {}) {
    const size = (o.size ?? 12.5) * this.z, face = o.face ?? 'body', x = o.x ?? M, lead = size * (o.lead ?? 1.36);
    for (const para of String(t ?? '').split(/\n{2,}/)) { if (!para.trim()) continue; for (const l of this.wrap(para.trim(), o.max ?? W - M - x, size, face)) { this.room(lead); this.y -= lead; this.draw(l, x, this.y + size * 0.25, size, face, o.color ?? C.ink); } this.y -= o.gap ?? size * 0.6; } return this;
  }
  heading(t: string, size = 25) { this.room(size * 3 * this.z); if (size < 25 && this.y < this.h - 140) this.y -= 10 * this.z; this.text(t, { size, face: 'display', color: C.forest, lead: 1.12, gap: 9 }); return this; }
  rules(count: number, gap = 25) { for (let i = 0; i < count; i++) { if (this.y - gap < 62) { if (i === 0) this.add(); else return this; } this.y -= gap; this.page.drawLine({ start: { x: M, y: this.y }, end: { x: W - M, y: this.y }, thickness: 0.7, color: this.ink ? hex('#aaaaaa') : C.line }); } this.y -= 10; return this; }
  list(items: string[], mark: 'dot' | 'box' = 'dot') {
    const z = this.z; for (const i of items) { const lines = this.wrap(i, W - M * 2 - 24, 12.5 * z); this.room(lines.length * 17 * z + 4); lines.forEach((l, n) => { this.y -= 17 * z; if (!n) { if (mark === 'box') this.page.drawRectangle({ x: M + 1, y: this.y, width: 12, height: 12, borderWidth: 1.1, borderColor: this.col(C.forest) }); else this.page.drawCircle({ x: M + 7, y: this.y + 6.5, size: 2.4, color: this.col(C.plum) }); } this.draw(l, M + 24, this.y + 2.5, 12.5 * z); }); this.y -= 7; } return this;
  }
  async image(src?: string | null) {
    if (!src) return null; if (!this.images.has(src)) { let img: PDFImage | null = null; try { const b = await this.load(src); if (b) img = b[0] === 0x89 ? await this.doc.embedPng(b) : b[0] === 0xff ? await this.doc.embedJpg(b) : null; } catch { img = null; } this.images.set(src, img); } return this.images.get(src)!;
  }
  async picture(src: string | null | undefined, maxW: number, maxH: number) { const i = await this.image(src); if (!i) return this; const k = Math.min(maxW / i.width, maxH / i.height), w = i.width * k, h = i.height * k; this.room(h + 10); this.y -= h; this.page.drawImage(i, { x: (W - w) / 2, y: this.y, width: w, height: h }); this.y -= 14; return this; }
  async art(src: string | null | undefined, x: number, y: number, size: number, opacity = 1) { const shaped = !!src && SHAPED.test(src); if (shaped) src = src!.replace(/(?:print\/)?([\w-]+)\.\w+$/, 'print/$1.png'); const i = await this.image(src); if (!i) return; const k = size / Math.max(i.width, i.height), w = i.width * k, h = i.height * k; 
    const round = src!.startsWith('/patches/') && !shaped; // bundled patches are round on a white square, so trim the corners away
    if (round) { const cx = x + size / 2, cy = y + size / 2, r = size * 0.493, q = r * 0.5523; this.page.pushOperators(pushGraphicsState(), moveTo(cx + r, cy), appendBezierCurve(cx + r, cy + q, cx + q, cy + r, cx, cy + r), appendBezierCurve(cx - q, cy + r, cx - r, cy + q, cx - r, cy), appendBezierCurve(cx - r, cy - q, cx - q, cy - r, cx, cy - r), appendBezierCurve(cx + q, cy - r, cx + r, cy - q, cx + r, cy), closePath(), clip(), endPath()); }
    this.page.drawImage(i, { x: x + (size - w) / 2, y: y + (size - h) / 2, width: w, height: h, opacity }); if (round) this.page.pushOperators(popGraphicsState());
  }
  async save() { return this.doc.save(); }
}
export { C, BlendMode };
/** Lays finished pages two-up on landscape Letter sheets, ordered for folding and stapling. */
export async function booklet(bytes: Uint8Array) {
  const src = await PDFDocument.load(bytes), out = await PDFDocument.create(), n = src.getPageCount(), total = Math.ceil(n / 4) * 4, em = await out.embedPdf(src, src.getPageIndices()), order: [number, number][] = [];
  for (let i = 0; i < total / 2; i++) order.push(i % 2 ? [i, total - 1 - i] : [total - 1 - i, i]);
  for (const [a, b] of order) { const p = out.addPage([H, W]); [a, b].forEach((x, i) => { if (x >= n) return; const e = em[x], k = Math.min(H / 2 / e.width, W / e.height); p.drawPage(e, { x: (i * H) / 2 + (H / 2 - e.width * k) / 2, y: (W - e.height * k) / 2, width: e.width * k, height: e.height * k }); }); }
  out.setTitle((src.getTitle() ?? 'Booklet') + ' (booklet: print double-sided, flip on short edge)'); return out.save();
}
/** The height of a page that keeps Letter width but shrinks to exactly half a sheet. */
export const HALF = (W * W) / (H / 2);
/** Shrinks finished pages to half a Letter sheet, one to a page. */
export async function half(bytes: Uint8Array) {
  const src = await PDFDocument.load(bytes), out = await PDFDocument.create(), em = await out.embedPdf(src, src.getPageIndices());
  for (const e of em) { const p = out.addPage([H / 2, W]), k = Math.min(H / 2 / e.width, W / e.height); p.drawPage(e, { x: (H / 2 - e.width * k) / 2, y: (W - e.height * k) / 2, width: e.width * k, height: e.height * k }); }
  out.setTitle(src.getTitle() ?? 'Half pages'); return out.save();
}

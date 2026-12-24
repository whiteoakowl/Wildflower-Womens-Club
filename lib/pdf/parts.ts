import { shuffled, wordBank } from '../worksheet';
import { C, Kit, M, W, hex } from './kit';
const IN = W - M * 2;
/** Draws the parts of a worksheet, one after another: writing lines, tables, matching, blanks, sketch boxes, checklists, and record cards. */
export async function drawPart(k: Kit, items: any[], title: string) {
  const z = k.z, line = () => (k.ink ? hex('#777777') : C.line), box = (x: number, y: number, w: number, h: number, fill?: any) => k.page.drawRectangle({ x, y, width: w, height: h, borderWidth: 0.9, borderColor: line(), ...(fill && !k.ink ? { color: fill } : {}) });
  const bank = wordBank(items); let blank = 0;
  if (bank.length) { const ls = k.wrap(bank.join('     '), IN - 28, 13 * z, 'bold'), h = ls.length * 19 * z + 16; k.room(h + 10); k.y -= h; box(M, k.y, IN, h, C.butter); ls.forEach((l, i) => k.center(l, k.y + h - (i + 1) * 19 * z + 1, 13 * z, 'bold')); k.y -= 14; }
  for (const x of items) {
    switch (x?.type) {
      case 'table': {
        const named = Array.isArray(x.rows), rows: string[] = named ? x.rows : Array.from({ length: x.rows }, () => ''), cols: string[] = x.columns, n = cols.length, first = named ? Math.min(0.36, 1.5 / n) : 1 / n, widths = cols.map((_, i) => (i ? (1 - first) / (n - 1) : first) * IN), size = (n > 5 ? 10 : 11) * z;
        const head = () => { const ls = cols.map((t, i) => k.wrap(t, widths[i] - 12, size, 'bold')), h = Math.max(...ls.map((l) => l.length)) * size * 1.25 + 12; k.y -= h; let px = M; ls.forEach((l, i) => { box(px, k.y, widths[i], h, C.sage); l.forEach((t, j) => k.draw(t, px + 6, k.y + h - 5 - (j + 1) * size * 1.2, size, 'bold')); px += widths[i]; }); };
        k.room(110 * z); head();
        // Spread the rows down a page that would otherwise be left half empty.
        const only = items.length === 1, h0 = only ? Math.min(named ? 64 : 46, Math.max(27 * z, (k.y - 80) / rows.length)) : 27 * z;
        for (const r of rows) { const ls = r ? k.wrap(r, widths[0] - 12, size) : [], h = Math.max(h0, ls.length * size * 1.25 + 12); if (k.y - h < 62) { k.add(); head(); } k.y -= h; let px = M; widths.forEach((w) => { box(px, k.y, w, h); px += w; }); ls.forEach((t, j) => k.draw(t, M + 6, k.y + h - 5 - (j + 1) * size * 1.2, size)); }
        k.y -= 18; break;
      }
      case 'match': {
        const right = shuffled(x.pairs as [string, string][]), mid = M + 205; x.pairs.forEach(([word]: [string, string], i: number) => { const a = k.wrap(`${i + 1}. ${word}`, 160, 13 * z, 'bold'), b = k.wrap(right[i][1], W - M - mid - 24, 12 * z), h = Math.max(a.length * 17 * z, b.length * 16 * z) + 13; k.room(h); const top = k.y; k.page.drawLine({ start: { x: M, y: top - 16 * z }, end: { x: M + 24, y: top - 16 * z }, thickness: 0.9, color: k.col(C.soft) }); a.forEach((t, j) => k.draw(t, M + 32, top - (j + 1) * 16 * z + 3, 13 * z, 'bold')); k.draw(String.fromCharCode(65 + i) + '.', mid, top - 16 * z + 3, 12.5 * z, 'bold', C.plum); b.forEach((t, j) => k.draw(t, mid + 22, top - (j + 1) * 16 * z + 3, 12 * z)); k.y -= h; }); k.y -= 6; break;
      }
      case 'fill': blank++; k.text(`${blank}. ${x.text.replace(/_{2,}/g, '________________')}`, { size: 13.5, lead: 1.7, gap: 10 }); break;
      case 'draw': { if (x.prompt) { k.room(80); k.text(x.prompt, { face: 'bold', size: 13.5, gap: 5 }); } let h = Math.min(k.h - 180, x.lines * 24); if (k.y - h < 66 && k.y > 230) h = k.y - 66; if (items.length === 1) h = Math.max(h, k.y - 90); k.room(h + 4); k.y -= h; box(M, k.y, IN, h); k.y -= 16; break; }
      case 'check': k.list(x.items, 'box'); k.y -= 4; break;
      case 'card': { const w = (IN - 16) / 2, rows = x.fields.map((f: string) => k.wrap(f, w - 24, 10.5 * z, 'bold')), h = rows.reduce((n: number, r: string[]) => n + r.length * 13 * z + 24, 0) + 16; const one = h > 330; for (let i = 0; i < x.count; i += one ? 1 : 2) { k.room(h + 12); k.y -= h; for (let j = 0; j < (one ? 1 : 2) && i + j < x.count; j++) { const px = M + j * (w + 16), pw = one ? IN : w; box(px, k.y, pw, h); let y = k.y + h - 8; for (const r of rows) { for (const t of r) { y -= 13 * z; k.draw(t, px + 12, y, 10.5 * z, 'bold', C.soft); } y -= 21; k.page.drawLine({ start: { x: px + 12, y }, end: { x: px + pw - 12, y }, thickness: 0.7, color: line() }); y -= 3; } } k.y -= 14; } break; }
      default: { const t = typeof x === 'string' ? x : x?.prompt; if (t && t !== title) { k.room(60); k.text(t, { face: 'bold', size: 13.5, gap: 2 }); } k.rules(Math.min(24, Number(x?.lines) || 10)); }
    }
  }
}
/** Multiple choice questions. */
export function drawQuestions(k: Kit, qs: { question: string; options: string[] }[]) { qs.forEach((q, i) => { const os = q.options ?? []; k.room((os.length * 18 + 44) * k.z); k.text(`${i + 1}. ${q.question}`, { face: 'bold', size: 13, gap: 3 }); os.forEach((x, n) => k.text(`${'ABCDEF'[n]}.  ${x}`, { x: M + 20, gap: 1 })); k.y -= 10; }); }
/** The badge's patch as an outline to color in. */
export async function drawColoring(k: Kit, badge: any) { const src = badge.art_path?.match(/^\/patches\/([\w-]+)\.webp$/)?.[1], pic = src && (await k.image(`/patches/color/${src}.png`)); if (pic) { if (k.y < 380) k.add(); const s = Math.min(W - M * 2, k.y - 160); k.y -= s; k.page.drawImage(pic, { x: (W - s) / 2, y: k.y, width: s, height: s }); k.y -= 14; } }

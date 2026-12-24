import { PDFString, type RGB } from 'pdf-lib';
import { COLORS, TINTS, TITLED, isPuzzle, partOf, plain, rowsOf, type Block, type Run } from '../page-doc';
import { SITE_URL } from '../env';
import { C, Kit, M, W, hex, type Face } from './kit';
import { drawColoring, drawPart, drawQuestions } from './parts';
const PT = { sm: 10.5, md: 12.5, lg: 17, xl: 24, xxl: 36 } as const, GAP = 9, PAD = 11;
/** One unbreakable slice of a block. `y` is its top edge. */
type Piece = { h: number; keep?: boolean; draw: (x: number, y: number) => void | Promise<void> };
type Seg = { t: string; face: Face; w: number; u?: boolean; a?: string };
/** Splits styled text into lines that fit. */
function wrap(k: Kit, runs: Run[], face: Face, size: number, max: number): Seg[][] {
  const lines: Seg[][] = [[]]; let x = 0;
  const put = (t: string, r: Run) => { const f: Face = face !== 'body' ? face : r.b ? 'bold' : r.i ? 'italic' : 'body', w = k.width(t, f, size), last = lines[lines.length - 1], p = last[last.length - 1]; if (p && p.face === f && p.u === r.u && p.a === r.a) { p.t += t; p.w += w; } else last.push({ t, face: f, w, u: r.u, a: r.a }); x += w; };
  for (const r of runs) for (const part of r.t.replace(/\r/g, '').split(/(\n| +)/)) {
    if (!part) continue; if (part === '\n') { lines.push([]); x = 0; continue; } const f: Face = face !== 'body' ? face : r.b ? 'bold' : r.i ? 'italic' : 'body';
    if (/^ +$/.test(part)) { if (x) put(' ', r); continue; } if (x && x + k.width(part, f, size) > max) { lines.push([]); x = 0; }
    let rest = part; while (k.width(rest, f, size) > max && rest.length > 1) { let i = rest.length - 1; while (i > 1 && k.width(rest.slice(0, i), f, size) > max) i--; put(rest.slice(0, i), r); lines.push([]); x = 0; rest = rest.slice(i); } put(rest, r);
  }
  for (const l of lines) { const e = l[l.length - 1]; if (e?.t.endsWith(' ')) { e.t = e.t.trimEnd(); e.w = k.width(e.t, e.face, size); } } return lines;
}
function link(k: Kit, url: string, x: number, y: number, w: number, h: number) {
  const c = k.doc.context, ref = c.register(c.obj({ Type: 'Annot', Subtype: 'Link', Rect: [x, y, x + w, y + h], Border: [0, 0, 0], A: { Type: 'Action', S: 'URI', URI: PDFString.of(encodeURI(decodeURI(url))) } })); k.page.node.addAnnot(ref);
}
function textPieces(k: Kit, runs: Run[], w: number, o: { face?: Face; size: number; color: RGB; align?: string; lead?: number }): Piece[] {
  const face = o.face ?? 'body', lead = o.size * (o.lead ?? (face === 'display' ? 1.14 : 1.36));
  return wrap(k, runs, face, o.size, w).map((l) => ({ h: lead, draw: (x, y) => { const full = l.reduce((n, s) => n + s.w, 0); let px = x + (o.align === 'center' ? (w - full) / 2 : o.align === 'right' ? w - full : 0); const base = y - lead + o.size * 0.27; for (const s of l) { const col = s.a ? C.plum : o.color; k.draw(s.t, px, base, o.size, s.face, col); if (s.u || s.a) k.page.drawLine({ start: { x: px, y: base - 1.8 }, end: { x: px + s.w, y: base - 1.8 }, thickness: 0.7, color: k.col(col) }); if (s.a) try { link(k, /^\//.test(s.a) ? new URL(s.a, SITE_URL).href : s.a, px, base - 3, s.w, lead); } catch { /* a broken address still prints as text */ } px += s.w; } } }));
}
const space = (h: number): Piece => ({ h, draw: () => {} });
async function lay(k: Kit, b: Block, w: number, art: string | null, s: number): Promise<Piece[]> {
  const z = k.z * s, size = PT[b.size ?? 'md'] * z, color = hex(COLORS[b.color ?? 'ink']), face = (b.font ?? 'body') as Face, rule = k.ink ? hex('#777777') : C.line, at = (x: number, inner: number) => x + (b.align === 'left' ? 0 : b.align === 'right' ? w - inner : (w - inner) / 2);
  switch (b.type) {
    case 'text': return plain(b.runs).trim() ? textPieces(k, b.runs, w, { face, size, color, align: b.align }).map((p) => ({ ...p, keep: b.head })) : [];
    case 'list': {
      const out: Piece[] = [], titled = TITLED.includes(b.mark), inset = b.mark === 'words' || b.mark === 'cards' ? 0 : b.mark === 'steps' ? 36 * z : 24 * z;
      b.items.filter((i) => plain(i.runs).trim() || i.title?.trim()).forEach((it, n) => {
        const ps: Piece[] = []; if (titled && it.title?.trim()) ps.push(...textPieces(k, [{ t: it.title }], w - inset, { face: 'display', size: size * (b.mark === 'words' ? 1.05 : 1.2), color: b.mark === 'steps' ? color : b.color ? color : C.plum }).map((p) => ({ ...p, keep: true })));
        if (plain(it.runs).trim()) ps.push(...textPieces(k, it.runs, w - inset, { face, size, color, align: inset ? 'left' : b.align }));
        if (b.mark === 'steps' && ps.length === 1) ps.push(space(8 * z));
        ps.forEach((p, j) => out.push({ h: p.h, keep: p.keep, draw: async (x, y) => {
          if (!j && inset) { const r = 12.5 * z, mid = y - p.h / 2 - 1;
            if (b.mark === 'steps') { const cy = y - r, t = String(n + 1); k.page.drawCircle({ x: x + r, y: cy, size: r, ...(k.ink ? { borderWidth: 1.2, borderColor: C.black } : { color: C.forest }) }); k.page.drawText(t, { x: x + r - k.width(t, 'bold', 14 * z) / 2, y: cy - 5 * z, size: 14 * z, color: k.ink ? C.black : C.white }); }
            else if (b.mark === 'check') k.page.drawRectangle({ x: x + 1, y: mid - 5.5 * z, width: 11.5 * z, height: 11.5 * z, borderWidth: 1.1, borderColor: k.col(C.forest) });
            else if (b.mark === 'number') k.draw(`${n + 1}.`, x + 1, y - p.h + size * 0.27, size, 'bold', C.plum); else k.page.drawCircle({ x: x + 7, y: mid + 1, size: 2.4 * z, color: k.col(C.plum) }); }
          await p.draw(x + inset, y); } })); out.push(space((b.mark === 'steps' ? 15 : titled ? 9 : 6) * z));
      }); if (out.length) out.pop(); return out;
    }
    case 'image': case 'patch': {
      const box = (w * b.width) / 100; if (b.type === 'patch') { const d = Math.min(box, 380 * s); return [{ h: d, draw: (x, y) => k.art(art, at(x, d), y - d, d) }]; }
      const pic = b.path ? await k.image(`guide-images:${b.path}`) : null; if (!pic) return []; const f = Math.min(box / pic.width, (k.h - 210) * s / pic.height), pw = pic.width * f, ph = pic.height * f; return [{ h: ph, draw: (x, y) => { k.page.drawImage(pic, { x: at(x, pw), y: y - ph, width: pw, height: ph }); } }];
    }
    case 'line': return [{ h: 10 * z, draw: (x, y) => { const one = (dy: number) => k.page.drawLine({ start: { x, y: y - 5 * z + dy }, end: { x: x + w, y: y - 5 * z + dy }, thickness: b.look === 'dotted' ? 2 : 1.2, color: k.col(hex(COLORS[b.color ?? 'gold'])), ...(b.look === 'dashed' ? { dashArray: [8, 5] } : b.look === 'dotted' ? { dashArray: [0.1, 5], lineCap: 1 } : {}) }); if (b.look === 'double') { one(1.6); one(-1.6); } else one(0); } }];
    case 'space': return [space(b.height * 0.75 * s)];
    case 'lines': return Array.from({ length: b.count }, () => ({ h: 25 * z, draw: (x: number, y: number) => k.page.drawLine({ start: { x, y: y - 24 * z }, end: { x: x + w, y: y - 24 * z }, thickness: 0.7, color: rule }) }));
    case 'sketch': { const h = Math.min(b.height * 0.75 * s, k.h - 160); return [{ h, draw: (x, y) => k.page.drawRectangle({ x, y: y - h, width: w, height: h, borderWidth: 0.9, borderColor: rule }) }]; }
    case 'table': {
      const n = b.columns.length, cw = w / n, fs = (n > 4 ? 10 : 11.5) * z, row = (cells: string[], head: boolean): Piece => { const ls = cells.map((c) => (c.trim() ? wrap(k, [{ t: c, b: head }], 'body', fs, cw - 12) : [])), h = Math.max(head ? 0 : (b.row ?? 27) * s, Math.max(1, ...ls.map((l) => l.length)) * fs * 1.28 + 13); return { h, keep: head, draw: (x, y) => ls.forEach((l, i) => { k.page.drawRectangle({ x: x + i * cw, y: y - h, width: cw, height: h, borderWidth: 0.9, borderColor: rule, ...(head && !k.ink ? { color: C.sage } : {}) }); l.forEach((segs, j) => { let px = x + i * cw + 6; for (const g of segs) { k.draw(g.t, px, y - 5 - (j + 1) * fs * 1.24, fs, g.face); px += g.w; } }); }) }; };
      return [...(b.columns.some((c) => c.trim()) ? [row(b.columns, true)] : []), ...b.rows.map((r) => row(b.columns.map((_, i) => r[i] ?? ''), false))];
    }
    default: return [];
  }
}
const total = (p: Piece[]) => p.reduce((n, x) => n + x.h, 0);
async function tinted(k: Kit, b: Block, w: number, art: string | null, s: number): Promise<Piece[]> {
  if (!b.tint) return lay(k, b, w, art, s); const inner = await lay(k, b, w - PAD * 2, art, s), fill = hex(TINTS[b.tint]); if (!inner.length) return [];
  return [{ ...space(PAD * 0.8), keep: true }, ...inner, space(PAD * 0.8)].map((p) => ({ ...p, draw: async (x: number, y: number) => { if (k.ink) k.page.drawLine({ start: { x: x + 1, y }, end: { x: x + 1, y: y - p.h }, thickness: 2, color: C.black }); else k.page.drawRectangle({ x, y: y - p.h - 0.3, width: w, height: p.h + 0.6, color: fill }); await p.draw(x + PAD, y); } }));
}
/** Draws blocks from the current position, moving to a new sheet when one runs out. With `fit`, everything is made smaller until it ends above that height. */
export async function drawBlocks(k: Kit, blocks: Block[], badge: any, art: string | null, o: { fit?: number; inset?: number } = {}) {
  const X = M + (o.inset ?? 0), IN = W - X * 2, rows = rowsOf(blocks), make = (s: number) => Promise.all(rows.map((r) => Promise.all(r.map((b) => tinted(k, b, r.length > 1 ? (IN - 20) / 2 : IN, art, s)))));
  let s = 1, laid = await make(s); if (o.fit) while (s > 0.45 && k.y - laid.reduce((n, r) => { const h = Math.max(...r.map(total)); return n + (h ? h + GAP * s : 0); }, 0) < o.fit) laid = await make((s -= 0.06));
  const gap = GAP * k.z * s, floor = 62;
  for (const [i, row] of laid.entries()) {
    const first = rows[i][0]; if (isPuzzle(first)) { await drawPart(k, rows[i].map(partOf), ''); continue; } if (first.type === 'question') { drawQuestions(k, rows[i] as any); continue; } if (first.type === 'coloring') { await drawColoring(k, badge); continue; }
    const tall = Math.max(...row.map(total)); if (!tall) continue;
    if (row.length > 1 && tall < k.h - 130) { if (k.y - tall < floor) k.add(); const y = k.y, w = (IN - 20) / 2; for (const [j, ps] of row.entries()) { let py = y; for (const p of ps) { await p.draw(X + j * (w + 20), py); py -= p.h; } } k.y = y - tall - gap; continue; }
    for (const ps of row) { const last = i < laid.length - 1; for (const [j, p] of ps.entries()) { const next = p.keep ? ps[j + 1]?.h ?? (last ? 34 * k.z : 0) : 0; if (k.y - p.h - next < floor && k.y < k.h - 90) k.add(); await p.draw(X, k.y); k.y -= p.h; } k.y -= gap; }
  }
}

import { z } from 'zod';
import { COLORS, FONTS, MARKS, SIZES, TINTS, type Doc } from './page-doc';
const keys = <T extends object>(o: T) => z.enum(Object.keys(o) as [keyof T & string, ...(keyof T & string)[]]), text = (n: number) => z.string().max(n), id = z.string().regex(/^[\w-]{1,40}$/);
/** Links go to a web page, an email address, or a page on this site. Anything else, such as a script, is dropped. */
export const safeLink = (v: unknown): string | undefined => { const s = typeof v === 'string' ? v.trim().slice(0, 500) : ''; return /^(https?:\/\/[^\s"<>]+|mailto:[^\s"<>]+@[^\s"<>]+|\/(?![/\\])[^\s"<>]*)$/i.test(s) ? s : undefined; };
const runs = z.array(z.object({ t: text(8000), b: z.boolean().optional(), i: z.boolean().optional(), u: z.boolean().optional(), a: z.unknown().transform(safeLink).optional() }).transform((r) => ({ t: r.t, ...(r.b ? { b: true } : {}), ...(r.i ? { i: true } : {}), ...(r.u ? { u: true } : {}), ...(r.a ? { a: r.a } : {}) }))).max(400);
const align = z.enum(['left', 'center', 'right']), num = (a: number, b: number) => z.number().min(a).max(b);
const look = { id, align: align.optional(), size: keys(SIZES).optional(), color: keys(COLORS).optional(), font: keys(FONTS).optional(), tint: keys(TINTS).optional(), half: z.boolean().optional() };
const block = z.discriminatedUnion('type', [
  z.object({ ...look, type: z.literal('text'), runs, head: z.boolean().optional() }),
  z.object({ ...look, type: z.literal('list'), mark: keys(MARKS), items: z.array(z.object({ id, title: text(400).optional(), runs })).max(80) }),
  z.object({ ...look, type: z.literal('image'), path: z.string().regex(/^([\w-]+\/)*[\w-]+\.(jpe?g|png|webp)$|^$/i).max(300), alt: text(300), width: num(10, 100) }),
  z.object({ ...look, type: z.literal('patch'), width: num(10, 100) }),
  z.object({ ...look, type: z.literal('line'), look: z.enum(['solid', 'dashed', 'dotted', 'double']) }),
  z.object({ ...look, type: z.literal('space'), height: num(8, 400) }),
  z.object({ ...look, type: z.literal('lines'), count: num(1, 24).int() }),
  z.object({ ...look, type: z.literal('sketch'), height: num(60, 800) }),
  z.object({ ...look, type: z.literal('table'), columns: z.array(text(300)).min(1).max(14), rows: z.array(z.array(text(1000)).max(14)).max(40), row: num(20, 80).optional() }),
  z.object({ ...look, type: z.literal('match'), pairs: z.array(z.tuple([text(200), text(400)])).max(20) }),
  z.object({ ...look, type: z.literal('fill'), text: text(1000), answer: text(100) }),
  z.object({ ...look, type: z.literal('card'), fields: z.array(text(200)).max(12), count: num(1, 6).int() }),
  z.object({ ...look, type: z.literal('question'), question: text(600), options: z.array(text(400)).min(2).max(6), correct: num(0, 5).int(), why: text(1000) }),
  z.object({ ...look, type: z.literal('coloring') }),
]);
const doc = z.object({ type: z.literal('page'), blocks: z.array(block).max(150), title: z.object({ align: align.optional(), color: keys(COLORS).optional(), hide: z.boolean().optional() }).optional(), fresh: z.boolean().optional(), hidden: z.boolean().optional() });
/** Checks a page sent by the editor. Unknown settings are removed, and a page that does not fit the format is refused. `src` and `orig` are the server's to set. */
export function readDoc(json: string): Doc | null { if (json.length > 400000) return null; try { const r = doc.safeParse(JSON.parse(json)); return r.success ? (r.data as Doc) : null; } catch { return null; } }

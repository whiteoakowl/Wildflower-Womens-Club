import { CLUB } from './brand';
/** A guidebook page made of blocks, stored as the only entry in a page's `items`. Pages from before the page editor are turned into this shape when they are opened. */
export type Run = { t: string; b?: boolean; i?: boolean; u?: boolean; a?: string };
export const COLORS = { ink: '#33302b', soft: '#645d52', forest: '#2f5d3a', plum: '#6d3a75', teal: '#2f6d78', gold: '#8a6420', rose: '#a8475a' } as const;
export const TINTS = { butter: '#f9ebc8', sage: '#dfe8d3', lavender: '#ebe0f0', sky: '#dbe9ec', rose: '#f6e0dc', linen: '#f3e9d6' } as const;
export const SIZES = { sm: 'Small', md: 'Normal', lg: 'Large', xl: 'Extra large', xxl: 'Huge' } as const;
export const FONTS = { body: 'Plain', display: 'Storybook', italic: 'Slanted', script: 'Handwritten' } as const;
export const MARKS = { bullet: 'Dots', number: 'Numbers', check: 'Check boxes', steps: 'Steps with titles', words: 'Words and meanings', cards: 'Titles and text' } as const;
export type Mark = keyof typeof MARKS; export type Align = 'left' | 'center' | 'right';
export type Look = { align?: Align; size?: keyof typeof SIZES; color?: keyof typeof COLORS; font?: keyof typeof FONTS; tint?: keyof typeof TINTS; half?: boolean };
export type Item = { id: string; title?: string; runs: Run[] };
export type Block = { id: string } & Look & (
  | { type: 'text'; runs: Run[]; head?: boolean }
  | { type: 'list'; mark: Mark; items: Item[] }
  | { type: 'image'; path: string; alt: string; width: number }
  | { type: 'patch'; width: number }
  | { type: 'line'; look: 'solid' | 'dashed' | 'dotted' | 'double' }
  | { type: 'space'; height: number }
  | { type: 'lines'; count: number }
  | { type: 'sketch'; height: number }
  | { type: 'table'; columns: string[]; rows: string[][]; row?: number }
  | { type: 'match'; pairs: [string, string][] }
  | { type: 'fill'; text: string; answer: string }
  | { type: 'card'; fields: string[]; count: number }
  | { type: 'question'; question: string; options: string[]; correct: number; why: string }
  | { type: 'coloring' });
/** `src` names the automatic page this one replaces. `orig` is the page as it was before the first edit. */
export type Doc = { type: 'page'; blocks: Block[]; title?: { align?: Align; color?: keyof typeof COLORS; hide?: boolean }; fresh?: boolean; hidden?: boolean; src?: string; orig?: { title: string; body: string; items: any; image_path: string | null } };
/** Lists whose entries have a title as well as text. */
export const TITLED: Mark[] = ['steps', 'words', 'cards'];
export const docOf = (p: { items?: any } | null | undefined): Doc | null => (Array.isArray(p?.items) && p.items[0]?.type === 'page' ? (p.items[0] as Doc) : null);
export const srcOf = (p: any): string | undefined => docOf(p)?.src ?? p?.src;
export const isHidden = (p: any) => Boolean(docOf(p)?.hidden);
export const plain = (r: Run[] | undefined) => (r ?? []).map((x) => x.t).join('');
export const imagePaths = (p: { items?: any; image_path?: string | null }) => [p.image_path, ...(docOf(p)?.blocks ?? []).map((b) => (b.type === 'image' ? b.path : null))].filter((x): x is string => !!x);
/** The titled entries of a page, in either shape. The worksheets are made from the steps, projects, and skills found here. */
export function entries(p: { items?: any }): { title: string; text: string }[] {
  const d = docOf(p); if (!d) return (Array.isArray(p.items) ? p.items : []).filter((i: any) => i?.title);
  const lists = d.blocks.flatMap((b) => (b.type === 'list' ? [b] : [])), named = lists.filter((b) => TITLED.includes(b.mark)).flatMap((b) => b.items).filter((i) => i.title?.trim()).map((i) => ({ title: i.title!.trim(), text: plain(i.runs) }));
  return named.length ? named : lists.flatMap((b) => b.items).map((i) => ({ title: plain(i.runs).trim(), text: '' })).filter((i) => i.title);
}
const PUZZLE = ['match', 'fill', 'card'];
export const isPuzzle = (b: Block) => PUZZLE.includes(b.type);
/** The stored worksheet part behind a puzzle block. */
export const partOf = (b: any) => ({ type: b.type, ...(b.type === 'match' ? { pairs: b.pairs } : b.type === 'fill' ? { text: b.text, answer: b.answer } : { fields: b.fields, count: b.count }) });
/** Two half-width blocks in a row sit side by side. Puzzles in a row are kept together, so they share a word box and numbering. */
export function rowsOf(blocks: Block[]): Block[][] {
  const out: Block[][] = []; for (let i = 0; i < blocks.length; i++) { const last = out[out.length - 1]; if (last && ((isPuzzle(blocks[i]) && isPuzzle(last[0])) || (blocks[i].type === 'question' && last[0].type === 'question'))) last.push(blocks[i]); else if (blocks[i].half && blocks[i + 1]?.half) { out.push([blocks[i], blocks[i + 1]]); i++; } else out.push([blocks[i]]); } return out;
}
let n = 0; const START = Math.random().toString(36).slice(2, 7);
export const newId = () => `${START}${(++n).toString(36)}`;
export const newItem = (text = '', title?: string): Item => ({ id: newId(), ...(title === undefined ? {} : { title }), runs: text ? [{ t: text }] : [] });
export const newText = (t: string, o: Look & { head?: boolean } = {}): Block => ({ id: newId(), type: 'text', runs: t ? [{ t }] : [], ...o });
const label = (i: any): string => (typeof i === 'string' ? i : i?.title ?? i?.prompt ?? i?.text ?? '');
/** Any stored page as blocks. A page that already is one comes back unchanged. */
export function toDoc(p: { kind: string; title?: string; body?: string | null; items?: any; image_path?: string | null; src?: string }, badge?: { name: string; description?: string | null }): Doc {
  const own = docOf(p); if (own) return own;
  const items: any[] = Array.isArray(p.items) ? p.items : [], blocks: Block[] = [], add = (...b: Block[]) => { blocks.push(...b); }, paras = (p.body ?? '').split(/\n{2,}/).map((x) => x.trim()).filter(Boolean), pic: Block[] = p.image_path ? [{ id: newId(), type: 'image', path: p.image_path, alt: p.title ?? '', width: 100 }] : [];
  if (p.kind === 'cover') {
    add(newText(CLUB, { align: 'center', font: 'script', size: 'xl', color: 'forest' }), newText('Badge Guidebook', { align: 'center', font: 'italic', color: 'soft' }), ...(pic.length ? pic : [{ id: newId(), type: 'patch', width: 70, align: 'center' } as Block]), newText(p.title || badge?.name || '', { align: 'center', head: true, font: 'display', size: 'xxl', color: 'plum' }));
    for (const x of paras.length ? paras : [badge?.description ?? '']) if (x) add(newText(x, { align: 'center' })); return { type: 'page', blocks, title: { hide: true } };
  }
  add(...pic); for (const x of paras) add(newText(x, p.kind === 'mission' ? { font: 'italic', size: 'lg', color: 'plum' } : p.kind === 'safety' ? { tint: 'butter' } : {}));
  if (p.kind === 'worksheet' || p.kind === 'journal' || p.kind === 'reflection') {
    const ask = (t?: string) => { if (t && t !== p.title) add({ ...newText('', { head: true }), runs: [{ t, b: true }] } as Block); };
    for (const x of items) {
      if (x?.type === 'table') add({ id: newId(), type: 'table', columns: [...x.columns], rows: (Array.isArray(x.rows) ? x.rows : Array(x.rows).fill('')).map((r: string) => x.columns.map((_: string, i: number) => (i ? '' : r))), row: items.length === 1 ? Math.min(60, Math.max(27, Math.floor(540 / (Array.isArray(x.rows) ? x.rows.length : x.rows)))) : 27 });
      else if (x?.type === 'draw') { ask(x.prompt); add({ id: newId(), type: 'sketch', height: Math.min(800, x.lines * 32) }); }
      else if (x?.type === 'check') add({ id: newId(), type: 'list', mark: 'check', items: x.items.map((t: string) => newItem(t)) });
      else if (PUZZLE.includes(x?.type)) add({ id: newId(), ...structuredClone(x) });
      else { ask(label(x)); add({ id: newId(), type: 'lines', count: p.kind === 'reflection' ? 4 : Math.min(24, Number(x?.lines) || 10) }); }
    }
  } else if (p.kind === 'review') for (const q of items) add({ id: newId(), type: 'question', question: q.question ?? '', options: [...(q.options ?? [])], correct: q.correct_index ?? 0, why: q.explanation ?? '' });
  else if (p.kind === 'coloring') add({ id: newId(), type: 'coloring' }, { ...newText('', { head: true }), runs: [{ t: 'Colors I chose', b: true }] } as Block, { id: newId(), type: 'lines', count: 2 });
  else if (items.length) {
    const titled = items.some((i) => i?.title && i?.text), mark: Mark = p.kind === 'steps' ? 'steps' : p.kind === 'vocabulary' ? 'words' : titled ? 'cards' : p.kind === 'checklist' || p.kind === 'materials' ? 'check' : 'bullet';
    add({ id: newId(), type: 'list', mark, items: items.map((i) => (TITLED.includes(mark) ? newItem(typeof i === 'object' && i.title ? i.text ?? '' : '', label(i)) : newItem(label(i)))) });
  }
  return { type: 'page', blocks, ...(p.src ? { src: p.src } : {}) };
}
/** Ready-made starting points for a new page. */
export const TEMPLATES: Record<string, { name: string; kind: string; title: string; make: () => Block[] }> = {
  blank: { name: 'Blank page', kind: 'education', title: 'New page', make: () => [newText('')] },
  story: { name: 'Text and a picture', kind: 'education', title: 'New page', make: () => [{ id: newId(), type: 'image', path: '', alt: '', width: 100, half: true }, { ...newText(''), half: true }, newText('')] },
  steps: { name: 'Steps', kind: 'steps', title: 'Step by step', make: () => [newText(''), { id: newId(), type: 'list', mark: 'steps', items: [newItem('', ''), newItem('', '')] }] },
  checklist: { name: 'Checklist', kind: 'checklist', title: 'Checklist', make: () => [{ id: newId(), type: 'list', mark: 'check', items: [newItem(), newItem()] }] },
  words: { name: 'Words and meanings', kind: 'vocabulary', title: 'Words to know', make: () => [{ id: newId(), type: 'list', mark: 'words', items: [newItem('', ''), newItem('', '')] }] },
  worksheet: { name: 'Worksheet', kind: 'worksheet', title: 'New worksheet', make: () => [newText('', { head: true }), { id: newId(), type: 'lines', count: 6 }] },
  journal: { name: 'Journal page', kind: 'journal', title: 'New journal page', make: () => [newText('', { head: true }), { id: newId(), type: 'lines', count: 16 }] },
  photo: { name: 'Photo page', kind: 'image', title: 'New page', make: () => [{ id: newId(), type: 'image', path: '', alt: '', width: 100 }, newText('', { align: 'center', font: 'italic' })] },
};
/** What the "Add" menu offers. */
export const PALETTE: [string, () => Block][] = [
  ['Text', () => newText('')], ['Heading', () => newText('', { head: true, font: 'display', size: 'lg', color: 'forest' })], ['Tip box', () => newText('', { tint: 'butter' })],
  ['List', () => ({ id: newId(), type: 'list', mark: 'bullet', items: [newItem()] })], ['Checklist', () => ({ id: newId(), type: 'list', mark: 'check', items: [newItem()] })], ['Steps', () => ({ id: newId(), type: 'list', mark: 'steps', items: [newItem('', '')] })],
  ['Picture', () => ({ id: newId(), type: 'image', path: '', alt: '', width: 100 })], ['Badge patch', () => ({ id: newId(), type: 'patch', width: 40, align: 'center' })], ['Table', () => ({ id: newId(), type: 'table', columns: ['', ''], rows: [['', ''], ['', '']] })],
  ['Line', () => ({ id: newId(), type: 'line', look: 'solid', color: 'gold' })], ['Blank space', () => ({ id: newId(), type: 'space', height: 40 })], ['Writing lines', () => ({ id: newId(), type: 'lines', count: 4 })], ['Sketch box', () => ({ id: newId(), type: 'sketch', height: 200 })],
  ['Matching', () => ({ id: newId(), type: 'match', pairs: [['', ''], ['', '']] })], ['Fill in the blank', () => ({ id: newId(), type: 'fill', text: '', answer: '' })], ['Question', () => ({ id: newId(), type: 'question', question: '', options: ['', ''], correct: 0, why: '' })], ['Record cards', () => ({ id: newId(), type: 'card', fields: ['', ''], count: 2 })],
];

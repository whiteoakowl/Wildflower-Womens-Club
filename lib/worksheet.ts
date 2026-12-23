/** The parts a worksheet page can hold, and the one-line-per-part text that administrators and the content files use for them. */
export type Part = { prompt?: string; lines?: number } | { type: 'table'; columns: string[]; rows: number | string[] } | { type: 'match'; pairs: [string, string][] } | { type: 'fill'; text: string; answer: string } | { type: 'draw'; prompt: string; lines: number } | { type: 'check'; items: string[] } | { type: 'card'; fields: string[]; count: number };
const semi = (s: string) => s.split(';').map((x) => x.trim()).filter(Boolean), cut = (s: string) => { const i = s.lastIndexOf('|'); return i < 0 ? [s.trim(), ''] : [s.slice(0, i).trim(), s.slice(i + 1).trim()]; };
const num = (s: string, d: number, max = 30) => Math.min(max, Math.max(1, parseInt(s, 10) || d));
export const pairs = (s: string) => semi(s).map((x) => { const i = x.indexOf('='); return [x.slice(0, i).trim(), x.slice(i + 1).trim()] as [string, string]; }).filter(([a, b]) => a && b);
export function parsePart(line: string): Part {
  const m = line.match(/^(table|match|fill|draw|check|card):\s*(.*)$/s); if (!m) { const [prompt, n] = cut(line); return { prompt, lines: num(n, 12) }; }
  const [a, b] = cut(m[2]);
  switch (m[1]) {
    case 'table': return { type: 'table', columns: a.split(',').map((x) => x.trim()).filter(Boolean), rows: /^\d*$/.test(b) ? num(b, 8) : semi(b) };
    case 'match': return { type: 'match', pairs: pairs(m[2]) };
    case 'fill': return { type: 'fill', text: a, answer: b };
    case 'draw': return { type: 'draw', prompt: a, lines: num(b, 10) };
    case 'check': return { type: 'check', items: semi(m[2]) };
    default: return { type: 'card', fields: semi(a), count: num(b, 2, 6) };
  }
}
export function partText(p: any): string {
  switch (p?.type) {
    case 'table': return `table: ${p.columns.join(', ')} | ${Array.isArray(p.rows) ? p.rows.join('; ') : p.rows}`;
    case 'match': return `match: ${p.pairs.map((x: string[]) => x.join(' = ')).join('; ')}`;
    case 'fill': return `fill: ${p.text} | ${p.answer}`;
    case 'draw': return `draw: ${p.prompt} | ${p.lines}`;
    case 'check': return `check: ${p.items.join('; ')}`;
    case 'card': return `card: ${p.fields.join('; ')} | ${p.count}`;
    default: return typeof p === 'string' ? p : `${p?.prompt ?? ''} | ${p?.lines ?? 12}`;
  }
}
/** A fixed shuffle, so the page looks the same on screen, on paper, and next week. Never leaves a list in its first order. */
export function shuffled<T>(list: T[], seed = 7): T[] { const a = [...list]; let s = seed + a.length; for (let i = a.length - 1; i > 0; i--) { s = (s * 1103515245 + 12345) & 0x7fffffff; const j = s % i; [a[i], a[j]] = [a[j], a[i]]; } return a; }
/** The words for a page's fill-in-the-blank sentences, mixed up. */
export const wordBank = (items: any[]) => shuffled([...new Set(items.filter((x) => x?.type === 'fill').map((x) => x.answer))] as string[]);

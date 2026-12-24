import sheets from '@/content/worksheets.json' with { type: 'json' };
import { parsePart } from './worksheet';
const all = sheets as Record<string, Record<string, string[]>>;
/** The first guides stored their worksheets as a title and blank lines. This gives each of those its real layout. A sheet an administrator has written is left alone. */
export function withSheets<T extends { kind: string; title: string; body?: string | null; items?: any }>(slug: string, pages: T[]): T[] {
  return pages.map((p) => { const it = p.items, mine = all[slug]?.[p.title]; return p.kind === 'worksheet' && mine && Array.isArray(it) && it.length === 1 && !it[0]?.type && (it[0]?.prompt ?? '') === p.title ? { ...p, items: mine.map(parsePart) } : p.kind === 'coloring' && p.body ? { ...p, body: p.body.replace('Plan your own thread colors', 'Choose your own colors') } : p; });
}

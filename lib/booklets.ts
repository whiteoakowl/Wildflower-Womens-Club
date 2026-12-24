import { shuffled } from './worksheet';
/** Everything that can be printed for a badge. Each set is made from the badge's guide pages, so an edit in the admin portal is in the next download. */
export const SETS = ['guide', 'worksheets', 'activity', 'projects', 'skills', 'completion', 'journal'] as const;
export type SetName = (typeof SETS)[number];
export const setTitle: Record<SetName, string> = { guide: 'Badge Guidebook', worksheets: 'Worksheets', activity: 'Activity Booklet', projects: 'Project Booklet', skills: 'Skill Practice Booklet', completion: 'Badge Completion Booklet', journal: 'Personal Progress Journal' };
export const setNote: Record<SetName, string> = { guide: 'Everything about this badge, from background to certificate.', worksheets: 'Every worksheet for this badge, with a coloring page and a review.', activity: 'Steps, extra challenges, and hands-on pages.', projects: 'A planning page for each project.', skills: 'A practice log for each skill.', completion: 'Your checklist, reflection, and certificate.', journal: 'Dated pages for each time you work on it.' };
const HANDS_ON = new Set(['match', 'draw', 'card', 'fill', 'check']), page = (title: string, body: string, items: any[]) => ({ kind: 'worksheet', title, body, items });
/** Which sets this badge has enough pages for. */
export function setsFor(pages: { kind: string; items?: any }[]): SetName[] {
  const has = (k: string) => pages.some((p) => p.kind === k), titled = (k: string) => pages.some((p) => p.kind === k && (p.items as any[])?.some?.((i) => i?.title));
  return SETS.filter((s) => s === 'guide' ? pages.length > 0 : s === 'worksheets' ? has('worksheet') : s === 'activity' ? has('activity') || has('steps') : s === 'projects' ? titled('projects') : s === 'skills' ? titled('skills') : s === 'completion' ? has('checklist') : pages.length > 0);
}
/** Picks, and where needed writes, the pages of a set. */
export function pagesFor(set: SetName, badge: { name: string; description?: string }, all: any[]): any[] {
  if (set === 'guide') return all; const of = (...k: string[]) => all.filter((p) => k.includes(p.kind)), items = (k: string) => of(k).flatMap((p) => p.items ?? []).filter((i) => i?.title), cover = [{ ...(of('cover')[0] ?? { title: badge.name, body: badge.description }), kind: 'cover' }], safety = of('safety', 'preparation');
  switch (set) {
    case 'worksheets': return of('worksheet', 'coloring', 'review').length ? of('worksheet', 'coloring', 'review') : [];
    case 'activity': return [...cover, ...of('mission', 'materials'), ...safety, ...of('steps', 'activity', 'facts'), ...of('worksheet').filter((p) => (p.items ?? []).some((i: any) => HANDS_ON.has(i?.type))), ...of('coloring')];
    case 'projects': return [...cover, ...of('materials'), ...safety, ...items('projects').map((p) => page(p.title, p.text, [{ prompt: 'What I need', lines: 3 }, { type: 'table', columns: ['Steps I will take', 'By when', 'Done'], rows: 6 }, { type: 'draw', prompt: 'My sketch or photo', lines: 6 }, { prompt: 'How it turned out, and what I would change', lines: 3 }]))];
    case 'skills': return [...cover, ...of('vocabulary'), ...safety, ...items('skills').map((s) => page(s.title, s.text, [{ type: 'table', columns: ['Date', 'What I practiced', 'What got easier', 'Next time'], rows: 9 }, { prompt: 'A tip I would give a friend', lines: 3 }]))];
    case 'completion': return [...cover, ...of('mission', 'checklist', 'review'), page('What I made and did', 'Tape in a photo, a sample, or a sketch. Note when and where.', [{ type: 'draw', prompt: 'Photo or sketch', lines: 10 }, { type: 'draw', prompt: 'Photo or sketch', lines: 10 }]), ...of('journal', 'reflection', 'completion', 'certificate')];
    default: return [...cover, ...of('mission'), ...safety, page('Where I am starting', '', [{ prompt: 'Why I chose this badge', lines: 5 }, { prompt: 'What I already know', lines: 5 }, { prompt: 'What I want to be able to do', lines: 5 }, { prompt: 'Who or what can help me', lines: 4 }]),
      ...Array.from({ length: 8 }, (_, i) => page(`Session ${i + 1}`, '', [{ type: 'table', columns: ['Date', 'Where', 'Time spent', 'How I felt'], rows: 1 }, { prompt: 'What I did', lines: 7 }, { prompt: 'What I noticed or learned', lines: 5 }, { type: 'draw', prompt: 'Sketch, sample, or photo', lines: 5 }, { prompt: 'Next time', lines: 2 }])), ...of('checklist', 'reflection')];
  }
}
/** The answers to a page's puzzles, in one line of small print. */
export function answers(p: { kind: string; items?: any }): string {
  const items: any[] = Array.isArray(p.items) ? p.items : [], out: string[] = [];
  if (p.kind === 'review') return items.length ? 'Answers: ' + items.map((q, i) => `${i + 1}. ${'ABCDEF'[q.correct_index] ?? ''}${q.explanation ? `. ${q.explanation}` : ''}`).join('  ') : '';
  if (p.kind !== 'worksheet') return '';
  for (const x of items) if (x?.type === 'match') { const order = shuffled(x.pairs as [string, string][]); out.push(x.pairs.map((y: any, i: number) => `${i + 1} ${String.fromCharCode(65 + order.indexOf(y))}`).join(', ')); }
  const fills = items.filter((x) => x?.type === 'fill'); if (fills.length) out.push(fills.map((x, i) => `${i + 1} ${x.answer}`).join(', '));
  return out.length ? `Answers: ${out.join('. ')}` : '';
}

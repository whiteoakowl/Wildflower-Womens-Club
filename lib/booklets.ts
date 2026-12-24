import { shuffled } from './worksheet';
/** Everything that can be printed for a badge. Each set is made from the badge's guide pages, so an edit in the admin portal is in the next download. */
export const SETS = ['guide', 'worksheets', 'activity', 'projects', 'skills', 'completion', 'journal'] as const;
export type SetName = (typeof SETS)[number];
export const setTitle: Record<SetName, string> = { guide: 'Badge Guidebook', worksheets: 'Worksheets', activity: 'Activity Booklet', projects: 'Project Booklet', skills: 'Skill Practice Booklet', completion: 'Badge Completion Booklet', journal: 'Personal Progress Journal' };
export const setNote: Record<SetName, string> = { guide: 'The book to read: background, words, skills, steps, and safety.', worksheets: 'Sheets to fill in: charts, logs, diagrams, and puzzles.', activity: 'A plan, then a page for each step with room for photos and notes.', projects: 'A supply list, then a planning page for each project.', skills: 'A practice plan, then a log for each skill.', completion: 'Your checklist, keepsake pages, and certificate.', journal: 'Dated pages to write in as you go.' };
/** Kinds of page to write on. They belong to the worksheets and booklets, so the guidebook leaves them out. */
export const WRITE_ON = new Set(['worksheet', 'coloring', 'review', 'journal', 'reflection']);
/** These have a booklet of their own, so the guidebook leaves them out as well. */
const ELSEWHERE = new Set(['activity', 'projects', 'checklist', 'certificate']);
const READ_FIRST = 'I have read the safety advice in the guidebook';
const page = (title: string, body: string, items: any[]) => ({ kind: 'worksheet', title, body, items });
/** Which sets this badge has enough pages for. */
export function setsFor(pages: { kind: string; items?: any }[]): SetName[] {
  const has = (k: string) => pages.some((p) => p.kind === k), titled = (k: string) => pages.some((p) => p.kind === k && (p.items as any[])?.some?.((i) => i?.title));
  return SETS.filter((s) => s === 'guide' ? pages.length > 0 : s === 'worksheets' ? has('worksheet') : s === 'activity' ? has('activity') || has('steps') : s === 'projects' ? titled('projects') : s === 'skills' ? titled('skills') : s === 'completion' ? has('checklist') : pages.length > 0);
}
/** Picks, and where needed writes, the pages of a set. */
export function pagesFor(set: SetName, badge: { name: string; description?: string }, all: any[]): any[] {
  const of = (...k: string[]) => all.filter((p) => k.includes(p.kind)), items = (k: string) => of(k).flatMap((p) => p.items ?? []).filter((i) => i?.title), cover = [{ ...(of('cover')[0] ?? { title: badge.name, body: badge.description }), kind: 'cover' }];
  switch (set) {
    case 'guide': return all.filter((p) => !WRITE_ON.has(p.kind) && !ELSEWHERE.has(p.kind));
    case 'worksheets': return of('worksheet', 'coloring', 'review');
    case 'activity': return [...cover, page('Before I set out', '', [{ type: 'check', items: [READ_FIRST, 'I know where I am going and when', 'Someone knows my plan'] }, { type: 'table', columns: ['Step', 'Day I will do it', 'What to bring'], rows: items('steps').map((x) => x.title) }]), ...items('steps').map((x, i) => page(`${i + 1}. ${x.title}`, x.text, [{ type: 'table', columns: ['Date', 'Where', 'With'], rows: 1 }, { type: 'draw', prompt: 'My photo, sketch, or sample', lines: 12 }, { prompt: 'What happened', lines: 5 }, { type: 'check', items: ['This step is done'] }])), ...of('activity').map((p) => page(p.title, [p.body, ...(p.items ?? []).map((x: any) => (typeof x === 'string' ? x : [x.title, x.text].filter(Boolean).join(': ')))].filter(Boolean).join('\n\n'), [{ type: 'draw', prompt: 'What it looked like', lines: 10 }, { prompt: 'What I noticed', lines: 6 }]))];
    case 'projects': return [...cover, page('My supply list', '', [{ type: 'check', items: [READ_FIRST] }, { type: 'table', columns: ['Item', 'For which project', 'Have it', 'Borrow or buy', 'Cost'], rows: 16 }]), ...items('projects').map((p) => page(`Project: ${p.title}`, p.text, [{ prompt: 'What I need', lines: 3 }, { type: 'table', columns: ['Steps I will take', 'By when', 'Done'], rows: 6 }, { type: 'draw', prompt: 'My sketch or photo', lines: 6 }, { prompt: 'How it turned out, and what I would change', lines: 3 }]))];
    case 'skills': return [...cover, page('My practice plan', '', [{ type: 'check', items: [READ_FIRST] }, { type: 'table', columns: ['Skill', 'How sure I feel now, 1 to 5', 'How sure I feel at the end'], rows: items('skills').map((x) => x.title) }, { prompt: 'When and where I will practice', lines: 4 }]), ...items('skills').map((s) => page(`Practice: ${s.title}`, '', [{ prompt: 'How it looks or feels when it goes well', lines: 3 }, { type: 'table', columns: ['Date', 'What I practiced', 'What got easier', 'Next time'], rows: 9 }, { prompt: 'A tip I would give a friend', lines: 3 }]))];
    case 'completion': return [...cover, ...of('checklist'), page('What I made and did', 'Tape in a photo, a sample, or a sketch. Note when and where.', [{ type: 'draw', prompt: 'Photo or sketch', lines: 10 }, { type: 'draw', prompt: 'Photo or sketch', lines: 10 }]), ...of('reflection', 'certificate')];
    default: return [...cover, page('Where I am starting', '', [{ prompt: 'Why I chose this badge', lines: 5 }, { prompt: 'What I already know', lines: 5 }, { prompt: 'What I want to be able to do', lines: 5 }, { prompt: 'Who or what can help me', lines: 4 }]),
      ...Array.from({ length: 8 }, (_, i) => page(`Session ${i + 1}`, '', [{ type: 'table', columns: ['Date', 'Where', 'Time spent', 'How I felt'], rows: 1 }, { prompt: 'What I did', lines: 8 }, { prompt: 'What I noticed or learned', lines: 5 }, { type: 'draw', prompt: 'Sketch, sample, or photo', lines: 5 }, { prompt: 'Next time', lines: 2 }]))];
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

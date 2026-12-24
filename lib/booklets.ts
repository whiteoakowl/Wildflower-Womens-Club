import { docOf, entries, isHidden, isPuzzle, partOf, rowsOf, srcOf } from './page-doc';
import { shuffled } from './worksheet';
/** The three downloads each badge has. They are made from its guide pages, so an edit in the admin portal is in the next download. */
export const SETS = ['guide', 'worksheets', 'certificate'] as const;
export type SetName = (typeof SETS)[number];
export const setTitle: Record<SetName, string> = { guide: 'Badge Guidebook', worksheets: 'Worksheets and Journal Pages', certificate: 'Certificate' };
/** Everything to write on goes in the worksheets and journal pages. The guidebook is only for reading. */
export const WRITE_ON = new Set(['worksheet', 'coloring', 'review', 'journal', 'reflection']);
type Opts = { /** The page editor lists hidden pages too. */ hidden?: boolean };
const slug = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80);
// Pages written here have no row of their own. `src` names them, so that a page saved in the editor under the same name takes their place.
const page = (title: string, body: string, items: any[]) => ({ kind: 'worksheet', title, body, items, src: `sheet:${slug(title.replace(/^Step \d+: /, 'step '))}` });
const read = (src: string, title: string, body: string, items: string[]) => ({ kind: 'objectives', title, body, items, src });
const isSheet = (p: any) => Boolean(srcOf(p)?.startsWith('sheet:'));
/** Which downloads this badge has enough pages for. */
export function setsFor(pages: { kind: string }[]): SetName[] { return SETS.filter((s) => s === 'worksheets' ? pages.some((p) => WRITE_ON.has(p.kind) || p.kind === 'steps') : pages.length > 0); }
/** The guidebook: every page to read, with the advice on activities, journaling, and finishing in its place. */
function guidebook(all: any[], o: Opts) {
  const out = all.filter((p) => !WRITE_ON.has(p.kind) && p.kind !== 'certificate'), has = (k: string) => out.some((p) => p.kind === k && !isHidden(p)), saved = (src: string) => all.some((p) => srcOf(p) === src), after = (kinds: string[], ...add: any[]) => { if (saved(add[0].src)) return; let i = -1; out.forEach((p, n) => { if (kinds.includes(p.kind)) i = n; }); out.splice(i < 0 ? out.length : i + 1, 0, ...add); };
  if (has('steps')) after(['steps'], read('plan', 'Planning your activities', 'Each step has a page of its own in the worksheets and journal pages.', ['Read the safety advice first.', 'Pick a day for each step, and gather what it calls for the night before.', 'Tell someone where you are going and when you will be back.', 'Take a photo, make a sketch, or save a small sample as you go.', 'Write down what happened while it is fresh.', ...(has('projects') ? ['Choose a project once the first steps feel comfortable, and list your supplies before you begin.'] : []), ...(has('skills') ? ['Practice one skill at a time. Short and often works better than one long day.'] : [])]));
  const end = out.findIndex((p) => p.kind === 'checklist' || p.kind === 'completion');
  if (!saved('journal')) out.splice(end < 0 ? out.length : end, 0, read('journal', 'Your personal growth journal', 'Keep it beside you from the first day to the last.', ['Before you start: why you chose this badge, what you already know, and who can help.', 'Each session: the date, where you were, how long you spent, and how you felt.', 'As you learn: what you noticed, what got easier, and what to try next time.', 'At the end: what you are proudest of, and what you want to do next.']));
  after(['checklist'], read('finish', 'Completing your badge', 'When every step is checked off:', ['Choose the photos, samples, or sketches that show what you did.', 'Look back over your journal and answer the reflection questions.', 'Print your certificate and add your name and the date.']));
  return o.hidden ? out : out.filter((p) => !isHidden(p));
}
/** The sheets: this badge's worksheets first, then activities, projects, skills, finishing, and the journal. */
function sheets(all: any[], o: Opts) {
  const of = (...k: string[]) => all.filter((p) => k.includes(p.kind) && !isSheet(p)), items = (k: string) => of(k).filter((p) => !isHidden(p)).flatMap(entries), steps = items('steps'), projects = items('projects'), skills = items('skills');
  const made = all.filter(isSheet), used = new Set<any>(), list: any[] = [
    ...(steps.length ? [page('Before I set out', '', [{ type: 'check', items: ['I have read the safety advice in the guidebook', 'I know where I am going and when', 'Someone knows my plan'] }, { type: 'table', columns: ['Step', 'Day I will do it', 'What to bring'], rows: steps.map((x) => x.title) }])] : []),
    ...steps.map((x, i) => page(`Step ${i + 1}: ${x.title}`, x.text, [{ type: 'table', columns: ['Date', 'Where', 'With'], rows: 1 }, { type: 'draw', prompt: 'My photo, sketch, or sample', lines: 10 }, { prompt: 'What happened', lines: 5 }, { type: 'check', items: ['This step is done'] }])),
    ...(of('activity').length ? [page('My extra activities', '', [{ type: 'table', columns: ['Activity', 'Date', 'With'], rows: 3 }, { type: 'draw', prompt: 'What it looked like', lines: 10 }, { prompt: 'What I noticed', lines: 6 }])] : []),
    ...(projects.length ? [page('My supply list', '', [{ type: 'table', columns: ['Item', 'For which project', 'Have it', 'Borrow or buy', 'Cost'], rows: 18 }])] : []),
    ...projects.map((x) => page(`Project: ${x.title}`, '', [{ prompt: 'What I need', lines: 3 }, { type: 'table', columns: ['Steps I will take', 'By when', 'Done'], rows: 5 }, { type: 'draw', prompt: 'My sketch or photo', lines: 6 }, { prompt: 'How it turned out, and what I would change', lines: 3 }])),
    ...(skills.length ? [page('My practice plan', '', [{ type: 'table', columns: ['Skill', 'How sure I feel now, 1 to 5', 'How sure I feel at the end'], rows: skills.map((x) => x.title) }, { prompt: 'When and where I will practice', lines: 4 }])] : []),
    ...skills.map((x) => page(`Practice: ${x.title}`, '', [{ prompt: 'How it looks or feels when it goes well', lines: 3 }, { type: 'table', columns: ['Date', 'What I practiced', 'What got easier', 'Next time'], rows: 9 }, { prompt: 'A tip I would give a friend', lines: 3 }])),
    page('Journal: Where I am starting', '', [{ prompt: 'Why I chose this badge', lines: 4 }, { prompt: 'What I already know', lines: 4 }, { prompt: 'What I want to be able to do', lines: 4 }, { prompt: 'Who or what can help me', lines: 4 }]),
    ...Array.from({ length: 8 }, (_, i) => page(`Journal: Session ${i + 1}`, '', [{ type: 'table', columns: ['Date', 'Where', 'Time spent', 'How I felt'], rows: 1 }, { prompt: 'What I did', lines: 5 }, { prompt: 'What I noticed or learned', lines: 3 }, { type: 'draw', prompt: 'Sketch, sample, or photo', lines: 4 }, { prompt: 'Next time', lines: 2 }])),
    ...of('journal'), page('What I made and did', 'Tape in a photo, a sample, or a sketch. Note when and where.', [{ type: 'draw', prompt: 'Photo or sketch', lines: 11 }, { type: 'draw', prompt: 'Photo or sketch', lines: 11 }]), ...of('reflection')].map((p: any) => { const mine = p.src && !docOf(p) && made.find((x) => srcOf(x) === p.src); if (mine) used.add(mine); return mine || p; });
  // An edited sheet stays, even when the step it was written for has since been renamed.
  return [...of('worksheet', 'coloring', 'review'), ...made.filter((p) => !used.has(p)), ...list].filter((p) => o.hidden || !isHidden(p));
}
/** Picks, and where needed writes, the pages of a download. */
export function pagesFor(set: SetName, all: any[], o: Opts = {}): any[] { return set === 'guide' ? guidebook(all, o) : set === 'worksheets' ? sheets(all, o) : all.filter((p) => p.kind === 'certificate').slice(0, 1); }
/** The answers to a page's puzzles, in one line of small print. */
export function answers(p: { kind: string; items?: any }): string {
  const d = docOf(p); if (d) { const keys = rowsOf(d.blocks).map((r) => (r[0].type === 'question' ? answers({ kind: 'review', items: r.map((q: any) => ({ correct_index: q.correct, explanation: q.why })) }) : isPuzzle(r[0]) ? answers({ kind: 'worksheet', items: r.map(partOf) }) : '')).filter(Boolean).map((x) => x.replace(/^Answers: /, '')); return keys.length ? `Answers: ${keys.join('. ')}` : ''; }
  const items: any[] = Array.isArray(p.items) ? p.items : [], out: string[] = [];
  if (p.kind === 'review') return items.length ? 'Answers: ' + items.map((q, i) => `${i + 1}. ${'ABCDEF'[q.correct_index] ?? ''}${q.explanation ? `. ${q.explanation}` : ''}`).join('  ') : '';
  if (p.kind !== 'worksheet') return '';
  for (const x of items) if (x?.type === 'match') { const order = shuffled(x.pairs as [string, string][]); out.push(x.pairs.map((y: any, i: number) => `${i + 1} ${String.fromCharCode(65 + order.indexOf(y))}`).join(', ')); }
  const fills = items.filter((x) => x?.type === 'fill'); if (fills.length) out.push(fills.map((x, i) => `${i + 1} ${x.answer}`).join(', '));
  return out.length ? `Answers: ${out.join('. ')}` : '';
}

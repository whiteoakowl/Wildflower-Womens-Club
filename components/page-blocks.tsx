import { Fragment, type CSSProperties, type ReactNode } from 'react';
import { TITLED, isPuzzle, partOf, plain, rowsOf, type Block, type Look, type Run } from '@/lib/page-doc';
import { Patch } from './ui';
import { Parts, Tick } from './worksheet-parts';
const SIZE = { sm: 'text-[.97rem]', md: 'text-[1.12rem]', lg: 'text-[1.4rem] leading-snug', xl: 'text-[1.7rem] sm:text-[2rem] leading-tight', xxl: 'text-[2.1rem] sm:text-[2.7rem] leading-[1.1]' };
const COLOR = { ink: 'text-ink', soft: 'text-soft', forest: 'text-forest', plum: 'text-plum', teal: 'text-teal', gold: 'text-[#8a6420]', rose: 'text-rose-deep' };
const TINT = { butter: 'bg-butter', sage: 'bg-sage', lavender: 'bg-lavender', sky: 'bg-sky', rose: 'bg-rose', linen: 'bg-linen' };
const FONT = { body: 'font-sans', display: 'font-display font-bold', italic: 'font-display italic', script: 'font-script' }, ALIGN = { left: 'text-left', center: 'text-center', right: 'text-right' };
/** How a block's text looks. The editor uses the same classes, so what is typed there is what members see. */
export const textClass = (b: Look) => [SIZE[b.size ?? 'md'], COLOR[b.color ?? 'ink'], FONT[b.font ?? 'body'], ALIGN[b.align ?? 'left']].join(' ');
export const boxClass = (b: Look) => (b.tint ? `rounded-[10px] px-4 py-3 ${TINT[b.tint]}` : '');
export const titleClass = (t?: Look) => `${t?.color ? COLOR[t.color] : ''} ${ALIGN[t?.align ?? 'left']}`;
export const itemTitleClass = (b: Block & { type: 'list' }) => `font-display font-bold text-[1.2rem] leading-snug ${b.color ? COLOR[b.color] : b.mark === 'steps' ? '' : 'text-plum'}`;
export function Rich({ runs }: { runs: Run[] }) { return <>{runs.map((r, i) => { let x: ReactNode = r.t.split('\n').map((t, n) => <Fragment key={n}>{n > 0 && <br />}{t}</Fragment>); if (r.b) x = <strong>{x}</strong>; if (r.i) x = <em>{x}</em>; if (r.u) x = <u>{x}</u>; if (r.a) x = <a className="link" href={r.a} {...(/^http/.test(r.a) ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>{x}</a>; return <Fragment key={i}>{x}</Fragment>; })}</>; }
export function Marker({ mark, n }: { mark: string; n: number }) { return mark === 'steps' ? <span aria-hidden className="grid h-9 w-9 flex-none place-items-center rounded-full bg-forest font-bold text-white">{n}</span> : mark === 'check' ? <Tick /> : mark === 'number' ? <span aria-hidden className="min-w-6 flex-none font-bold text-plum">{n}.</span> : mark === 'bullet' ? <span aria-hidden className="mt-[.62em] h-2 w-2 flex-none rounded-full bg-plum" /> : null; }
const side = (b: Look): CSSProperties => ({ marginLeft: b.align === 'left' ? 0 : 'auto', marginRight: b.align === 'right' ? 0 : 'auto' });
/** One block, as members see it. */
export function BlockView({ b, badge, urls }: { b: Block; badge: any; urls: Record<string, string> }) {
  switch (b.type) {
    case 'text': { if (!plain(b.runs).trim()) return null; const c = `${textClass(b)} break-words`; return b.head ? <h3 className={`${c} ${b.font ? '' : 'font-normal'}`}><Rich runs={b.runs} /></h3> : <p className={c}><Rich runs={b.runs} /></p>; }
    case 'list': { const Tag = b.mark === 'number' || b.mark === 'steps' ? 'ol' : 'ul'; return <Tag className={`grid ${TITLED.includes(b.mark) ? 'gap-4' : 'gap-2.5'}`}>{b.items.filter((i) => plain(i.runs).trim() || i.title?.trim()).map((i, n) => <li key={i.id} className={`flex gap-3 ${b.mark === 'cards' ? 'border-l-4 border-gold pl-4' : ''}`}><Marker mark={b.mark} n={n + 1} /><div className="min-w-0 grow">{TITLED.includes(b.mark) && i.title && <h3 className={itemTitleClass(b)}>{i.title}</h3>}{plain(i.runs) && <div className={`${textClass(b)} break-words`}><Rich runs={i.runs} /></div>}</div></li>)}</Tag>; }
    case 'image': return b.path && urls[b.path] ? <img src={urls[b.path]} alt={b.alt} className="h-auto max-h-[44rem] rounded-lg object-contain" style={{ width: `${b.width}%`, ...side(b) }} /> : null;
    case 'patch': return <div style={{ width: `${b.width}%`, maxWidth: '30rem', ...side(b) }}><Patch src={badge.art_path} name={badge.name} size={380} className="w-full" /></div>;
    case 'line': return <hr className={COLOR[b.color ?? 'gold']} style={{ border: 0, borderTop: `${b.look === 'double' ? 5 : b.look === 'dotted' ? 4 : 2}px ${b.look} currentColor` }} />;
    case 'space': return <div aria-hidden style={{ height: b.height }} />;
    case 'lines': return <div aria-hidden className="ruled" style={{ height: `${b.count * 2}rem` }} />;
    case 'sketch': return <div aria-hidden className="rounded-lg border-2 border-line" style={{ height: b.height }} />;
    case 'table': return <div className="overflow-x-auto"><table className="w-full border-collapse" style={{ minWidth: `${b.columns.length * 6}rem` }}>{b.columns.some((c) => c.trim()) && <thead><tr>{b.columns.map((c, i) => <th key={i} scope="col" className="border border-line bg-sage px-2.5 py-1.5 text-left align-bottom">{c}</th>)}</tr></thead>}<tbody>{b.rows.map((r, n) => <tr key={n} style={{ height: (b.row ?? 27) * 1.33 }}>{b.columns.map((_, i) => <td key={i} className="whitespace-pre-line border border-line px-2.5 py-1.5 align-top">{r[i]}</td>)}</tr>)}</tbody></table></div>;
    case 'question': return <Questions list={[b]} />;
    case 'coloring': { const s = badge.art_path?.match(/^\/patches\/([\w-]+)\.webp$/)?.[1]; return s ? <img src={`/patches/color/${s}.png`} alt={`${badge.name} patch to color in`} width={760} height={760} loading="lazy" className="mx-auto w-full max-w-lg" /> : null; }
    default: return <Parts items={[partOf(b)]} title="" />;
  }
}
const Questions = ({ list }: { list: any[] }) => <ol className="grid gap-6">{list.map((q, i) => <li key={q.id}><p className="text-[1.12rem] font-bold">{i + 1}. {q.question}</p><ul className="mt-1.5 grid gap-1 pl-5">{q.options.map((o: string, n: number) => <li key={n}>{'ABCDEF'[n]}. {o}</li>)}</ul></li>)}</ol>;
export function Blocks({ blocks, badge, urls }: { blocks: Block[]; badge: any; urls: Record<string, string> }) {
  return <div className="mt-4 grid gap-4">{rowsOf(blocks).map((r) => isPuzzle(r[0]) ? <div key={r[0].id}><Parts items={r.map(partOf)} title="" /></div> : r[0].type === 'question' ? <Questions key={r[0].id} list={r} /> : r.length > 1 ? <div key={r[0].id} className="grid grid-cols-2 items-start gap-4 sm:gap-6">{r.map((b) => <div key={b.id} className={`min-w-0 ${boxClass(b)}`}><BlockView b={b} badge={badge} urls={urls} /></div>)}</div> : <div key={r[0].id} className={`min-w-0 ${boxClass(r[0])}`}><BlockView b={r[0]} badge={badge} urls={urls} /></div>)}</div>;
}

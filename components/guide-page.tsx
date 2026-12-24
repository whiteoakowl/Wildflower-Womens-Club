import { CLUB } from '@/lib/brand';
import type { ReactNode } from 'react';
import { Check } from 'lucide-react';
import { answers } from '@/lib/booklets';
import { shuffled, wordBank } from '@/lib/worksheet';
import { Patch, Text } from './ui';
const Lines = ({ n }: { n: number }) => <div className="ruled mt-1" style={{ height: `${Math.min(24, n || 10) * 2}rem` }} aria-hidden />;
const Tick = () => <span aria-hidden className="mt-1 h-5 w-5 flex-none rounded border-2 border-sage-deep" />;
/** The parts of a worksheet, as they will print. */
function Parts({ items, title }: { items: any[]; title: string }) {
  const bank = wordBank(items), blanks = items.filter((x) => x?.type === 'fill');
  return <>{bank.length > 0 && <p className="mt-4 flex flex-wrap justify-center gap-x-6 gap-y-1 rounded-lg bg-butter px-4 py-2.5 font-bold">{bank.map((w) => <span key={w}>{w}</span>)}</p>}{items.map((x, i) => {
    if (x?.type === 'table') { const named = Array.isArray(x.rows), rows: string[] = named ? x.rows : Array(x.rows).fill(''); return <div key={i} className="mt-5 overflow-x-auto"><table className="w-full min-w-[30rem] border-collapse"><thead><tr>{x.columns.map((c: string) => <th key={c} scope="col" className="border border-line bg-sage px-2.5 py-1.5 text-left align-bottom">{c}</th>)}</tr></thead><tbody>{rows.map((r, n) => <tr key={n}>{x.columns.map((c: string, j: number) => j === 0 && named ? <th key={c} scope="row" className="border border-line px-2.5 py-1.5 text-left font-normal">{r}</th> : <td key={c} className="h-9 border border-line" />)}</tr>)}</tbody></table></div>; }
    if (x?.type === 'match') { const right = shuffled(x.pairs as [string, string][]); return <div key={i} className="mt-5 grid gap-x-8 gap-y-6 sm:grid-cols-[1fr_1.6fr]"><ol className="grid content-start gap-2.5">{x.pairs.map(([w]: string[], n: number) => <li key={w} className="flex items-end gap-2 font-bold"><span aria-hidden className="w-8 border-b-2 border-line" />{n + 1}. {w}</li>)}</ol><ul className="grid content-start gap-2.5">{right.map(([w, m], n) => <li key={w}><strong className="text-plum">{String.fromCharCode(65 + n)}.</strong> {m}</li>)}</ul></div>; }
    if (x?.type === 'fill') return <p key={i} className="mt-4 text-[1.12rem]"><strong>{blanks.indexOf(x) + 1}.</strong> {String(x.text).replace(/_{2,}/g, '________________')}</p>;
    if (x?.type === 'draw') return <div key={i} className="mt-5">{x.prompt && <p className="font-bold">{x.prompt}</p>}<div aria-hidden className="mt-1.5 rounded-lg border-2 border-line" style={{ height: `${x.lines * 1.6}rem` }} /></div>;
    if (x?.type === 'check') return <ul key={i} className="mt-4 grid gap-2.5 text-[1.1rem]">{x.items.map((t: string) => <li key={t} className="flex gap-3"><Tick /><span>{t}</span></li>)}</ul>;
    if (x?.type === 'card') return <div key={i} className="mt-5 grid gap-4 sm:grid-cols-2">{Array.from({ length: x.count }, (_, n) => <div key={n} className="rounded-lg border-2 border-line p-4">{x.fields.map((f: string) => <p key={f} className="mb-3 border-b border-line pb-6 text-soft last:mb-0">{f}</p>)}</div>)}</div>;
    const t = typeof x === 'string' ? x : x?.prompt; return <div key={i} className="mt-4">{t && t !== title && <p className="font-bold">{t}</p>}<Lines n={Number(x?.lines)} /></div>;
  })}</>;
}
/** Renders one guide page from database content. Used by the interactive guide and the admin preview. */
export function GuidePage({ page, badge, imageUrl, number }: { page: any; badge: any; imageUrl?: string | null; number?: number }) {
  const items: any[] = Array.isArray(page.items) ? page.items : [], text = (i: any) => (typeof i === 'string' ? i : i.title ?? i.prompt ?? i.text ?? '');
  const img = imageUrl && <img src={imageUrl} alt={page.title} className="my-4 max-h-96 w-full rounded-lg object-contain" />, coloring = badge.art_path?.match(/^\/patches\/([\w-]+)\.webp$/)?.[1], key = answers(page);
  let body: ReactNode, list: ReactNode;
  if (page.kind === 'steps') list = <ol className="mt-5 grid gap-5">{items.map((s, i) => <li key={i} className="flex gap-4"><span aria-hidden className="grid h-9 w-9 flex-none place-items-center rounded-full bg-forest font-bold text-white">{i + 1}</span><div><h3 className="text-[1.2rem]">{s.title ?? text(s)}</h3><p className="mt-0.5">{s.text}</p></div></li>)}</ol>;
  else if (page.kind === 'worksheet' || page.kind === 'journal') list = <Parts items={items} title={page.title} />;
  else if (page.kind === 'coloring') list = coloring && <img src={`/patches/color/${coloring}.png`} alt={`${badge.name} patch to color in`} width={760} height={760} loading="lazy" className="mx-auto mt-5 w-full max-w-lg" />;
  else if (page.kind === 'review') list = <ol className="mt-5 grid gap-6">{items.map((q, i) => <li key={i}><p className="text-[1.12rem] font-bold">{i + 1}. {q.question ?? text(q)}</p><ul className="mt-1.5 grid gap-1 pl-5">{(q.options ?? []).map((o: string, n: number) => <li key={o}>{'ABCDEF'[n]}. {o}</li>)}</ul></li>)}</ol>;
  else if (page.kind === 'vocabulary' && items.some((s) => s?.text)) list = <dl className="mt-4 grid gap-3 text-[1.1rem]">{items.map((s, i) => <div key={i}><dt className="font-bold text-plum">{text(s)}</dt><dd>{s.text}</dd></div>)}</dl>;
  else if (items.some((s) => s?.title && s?.text)) list = <div className="mt-5 grid gap-5">{items.map((s, i) => <div key={i} className="border-l-4 border-gold pl-4"><h3 className="text-[1.2rem]">{text(s)}</h3>{s.title && <p className="mt-0.5">{s.text}</p>}</div>)}</div>;
  else if (items.length) list = <ul className="mt-4 grid gap-2.5 text-[1.1rem]">{items.map((s, i) => <li key={i} className="flex gap-3">{page.kind === 'checklist' ? <Tick /> : <Check size={20} className="mt-1 flex-none text-forest" aria-hidden />}<span>{text(s)}</span></li>)}</ul>;
  if (page.kind === 'cover') body = <div className="grid justify-items-center gap-4 py-6 text-center"><p className="font-script text-2xl text-forest">{CLUB}</p>{imageUrl ? img : <Patch src={badge.art_path} name={badge.name} size={280} className="w-60" />}<h2 className="text-[2.2rem]">{page.title || badge.name}</h2><p className="max-w-md text-[1.15rem]">{page.body}</p></div>;
  else if (page.kind === 'certificate') body = <div className="grid justify-items-center gap-3 rounded-[14px] border-2 border-gold bg-butter/40 px-6 py-10 text-center"><p className="font-script text-xl text-forest">Certificate of Achievement</p><h2>{badge.name}</h2><p>{page.body}</p><p className="text-soft">Earn the badge to receive your own numbered certificate.</p></div>;
  else body = <><h2>{page.title}</h2>{img}{page.body && <Text className={`mt-3 text-[1.12rem] ${page.kind === 'safety' ? 'rounded-[10px] bg-butter px-5 py-4' : ''}`}>{page.body}</Text>}{list}{key && <details className="mt-6"><summary className="link w-fit">Show the answers</summary><p className="mt-2">{key.replace(/^Answers: /, '')}</p></details>}</>;
  return <article className="card print-page min-w-0 min-h-[32rem] p-6 sm:p-10">{body}{number && page.kind !== 'cover' && <p className="mt-8 text-center text-soft">{number}</p>}</article>;
}

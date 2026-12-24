import { shuffled, wordBank } from '@/lib/worksheet';
export const Lines = ({ n }: { n: number }) => <div className="ruled mt-1" style={{ height: `${Math.min(24, n || 10) * 2}rem` }} aria-hidden />;
export const Tick = () => <span aria-hidden className="mt-1 h-5 w-5 flex-none rounded border-2 border-sage-deep" />;
/** The parts of a worksheet, as they will print. */
export function Parts({ items, title }: { items: any[]; title: string }) {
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

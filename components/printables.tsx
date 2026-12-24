'use client';
import { useState } from 'react';
import { Download } from 'lucide-react';
import { setNote, setTitle, type SetName } from '@/lib/booklets';
import { ZipButton } from './zip-button';
/** Paper and ink choices, then every booklet and worksheet for one badge. */
export function Printables({ id, slug, sets, own, sheets }: { id: string; slug: string; sets: SetName[]; own: SetName[]; sheets: { id: string; title: string }[] }) {
  const [size, setSize] = useState(''), [ink, setInk] = useState(false), dim = ink ? '&ink=1' : '', url = (s: SetName) => { const z = s === 'worksheets' ? '' : size || (s === 'guide' ? '' : 'half'); return `/api/pdf/guide/${id}?set=${s}${z ? `&size=${z}` : ''}${dim}`; }, page = (p: string) => `/api/pdf/guide/${id}?page=${p}${dim}`;
  const row = (s: SetName) => <li key={s} className="card flex items-center gap-4 p-4"><span className="grow"><strong>{setTitle[s]}</strong><br /><span className="text-soft">{setNote[s]}{own.includes(s) && ' This one always comes in full size and color.'}</span></span><a className="btn btn-quiet btn-sm" href={url(s)} aria-label={`Download ${setTitle[s]}`}><Download size={17} aria-hidden />PDF</a></li>, books = sets.filter((s) => s !== 'guide' && s !== 'worksheets');
  return <div className="grid gap-10">
    <fieldset className="card flex flex-wrap items-end gap-x-6 gap-y-3 p-4"><legend className="sr-only">Print settings</legend><label className="grid gap-1"><span className="font-bold">Paper</span><select className="input w-auto" value={size} onChange={(e) => setSize(e.target.value)}><option value="">Best size for each</option><option value="letter">Full page (US Letter)</option><option value="half">Half page (5.5 by 8.5 in)</option><option value="fold">Fold-and-staple booklet</option></select></label><label className="flex items-center gap-2.5 pb-2.5"><input type="checkbox" className="check" checked={ink} onChange={(e) => setInk(e.target.checked)} />Save ink</label><span className="pb-1"><ZipButton name={`${slug}-badge-pack`} files={sets.map((s) => ({ url: url(s), name: `${slug}/${setTitle[s].toLowerCase().replace(/ /g, '-')}.pdf` }))} className="btn btn-forest btn-sm">Complete badge pack (ZIP)</ZipButton></span>{size === 'fold' && <p className="w-full text-soft">Print on both sides and choose “flip on short edge”. Then fold the stack in half and staple the middle.</p>}</fieldset>
    <section id="guidebook"><h3>Guidebook</h3><ul className="mt-3 grid gap-3">{sets.includes('guide') && row('guide')}</ul></section>
    {sets.includes('worksheets') && <section id="worksheets"><h3>Worksheets</h3><ul className="mt-3 grid gap-3">{row('worksheets')}</ul>{sheets.length > 0 && <><h4 className="mt-5 font-bold">One at a time</h4><ul className="mt-2 grid gap-x-6 gap-y-1.5 sm:grid-cols-2">{sheets.map((s) => <li key={s.id}><a className="link" href={page(s.id)}>{s.title}</a></li>)}</ul></>}</section>}
    {books.length > 0 && <section id="booklets"><h3>Booklets</h3><ul className="mt-3 grid gap-3">{books.map(row)}</ul></section>}
  </div>;
}

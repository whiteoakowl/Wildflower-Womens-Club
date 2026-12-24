'use client';
import { useState, type ReactNode } from 'react';
import { Download, PencilLine } from 'lucide-react';
const SIZES = [['', 'Full page'], ['half', 'Half page'], ['fold', 'Fold-up booklet']] as const;
/** The guidebook and worksheet downloads, in the paper size the reader picks. Certificates only come in one size, so they are passed in as they are. */
export function GuideDownloads({ id, wide, children }: { id: string; /** Side by side instead of stacked. */ wide?: boolean; children?: ReactNode }) {
  const [size, setSize] = useState(''), look = wide ? 'btn btn-quiet btn-sm' : 'btn btn-quiet mt-2 w-full', url = (set: string) => `/api/pdf/guide/${id}?set=${set}${size ? `&size=${size}` : ''}`;
  return <><label className={`flex items-center gap-2.5 ${wide ? 'mb-3 max-w-sm' : 'mt-3'}`}><span className="flex-none font-bold">Paper size</span><select className="input min-w-0" value={size} onChange={(e) => setSize(e.target.value)}>{SIZES.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>
    {size && <p className={`text-soft ${wide ? 'mb-3' : 'mt-1.5'}`}>{size === 'half' ? 'Each page is 5.5 by 8.5 inches.' : 'Half-size pages, two to a sheet. Print on both sides and choose “flip on short edge”. Fold the stack in half and staple the middle.'}</p>}
    <div className={wide ? 'flex flex-wrap gap-2' : ''}><a href={url('guide')} className={look}><Download size={18} aria-hidden />Badge guidebook</a><a href={url('worksheets')} className={look}><PencilLine size={18} aria-hidden />Worksheets and journal pages</a>{children}</div></>;
}

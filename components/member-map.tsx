'use client';
import { useEffect, useState } from 'react';
import type { MapPin } from '@/lib/member-map';
const many = (n: number) => `${n.toLocaleString('en-US')} ${n === 1 ? 'Wildflower' : 'Wildflowers'}`;
/** Pins are real buttons at a fixed size, so they stay easy to tap when the map shrinks to a phone. */
export function MemberMap({ pins }: { pins: MapPin[] }) {
  const [open, setOpen] = useState<string | null>(null), on = pins.find((p) => p.id === open);
  useEffect(() => {
    if (!open) return; const away = (e: Event) => { if (e instanceof KeyboardEvent ? e.key === 'Escape' : !(e.target as Element).closest?.('[data-pin]')) setOpen(null); };
    document.addEventListener('click', away); document.addEventListener('keydown', away); return () => { document.removeEventListener('click', away); document.removeEventListener('keydown', away); };
  }, [open]);
  return <><div className="relative" role="group" aria-label="Map of where Wildflowers live">
    <img src="/art/us-map.svg" alt="" width={1005} height={650} className="h-auto w-full" loading="lazy" />
    {pins.map((p) => { const big = p.count >= 10 ? 1.35 : p.count >= 3 ? 1.18 : 1; return <button key={p.id} type="button" data-pin aria-label={`${p.place}: ${many(p.count)}`} aria-pressed={open === p.id} onClick={() => setOpen(open === p.id ? null : p.id)} onPointerEnter={(e) => e.pointerType === 'mouse' && setOpen(p.id)} onPointerLeave={(e) => e.pointerType === 'mouse' && setOpen(null)} onFocus={(e) => e.currentTarget.matches(':focus-visible') && setOpen(p.id)}
      className="absolute h-7 w-6 -translate-x-1/2 -translate-y-full sm:h-10 sm:w-[2.1rem]" style={{ left: `${p.x}%`, top: `${p.y}%`, zIndex: open === p.id ? 20 : undefined }}>
      <svg viewBox="0 0 34 40" aria-hidden className={`h-full w-full overflow-visible drop-shadow-[0_2px_2px_rgb(70_45_20/.35)] transition-transform ${open === p.id ? '-translate-y-0.5' : ''}`}><g transform={`translate(17 39) scale(${big}) translate(-17 -39)`}>
        <path d="M17 39C10 29 3 23.500 3 15.500a14 14 0 0 1 28 0C31 23.500 24 29 17 39Z" fill={open === p.id ? '#a8475a' : '#6d3a75'} stroke="#fffdf8" strokeWidth="2" /><circle cx="17" cy="15.500" r="10" fill="#fffdf8" />
        <g transform="translate(17 15.500)" fill="#d98aa0" stroke="#8f3d52" strokeWidth=".6">{[0, 72, 144, 216, 288].map((r) => <ellipse key={r} rx="2.900" ry="4" cy="-4.700" transform={`rotate(${r})`} />)}<circle r="2.500" fill="#e0ad4a" stroke="#8a6420" /></g></g></svg></button>; })}
    {on && <p className="card pointer-events-none absolute z-30 w-max max-w-[70%] px-3 py-1.5 text-center text-[1rem] leading-tight shadow-[0_8px_20px_rgb(70_45_20/.25)]" style={{ left: `${on.x}%`, top: `${on.y}%`, transform: `translate(-${on.x}%, ${on.y < 25 ? '.6rem' : 'calc(-100% - 3.4rem)'})` }}><strong>{on.place}</strong><br /><span className="text-soft">{many(on.count)}</span></p>}
  </div>{pins.length > 0 && <details className="mt-4 text-center"><summary className="link inline-block">See the list of places</summary><ul className="mt-3 flex flex-wrap justify-center gap-2">{[...pins].sort((a, b) => a.place.localeCompare(b.place)).map((p) => <li key={p.id} className="pill">{p.place}: {p.count}</li>)}</ul></details>}</>;
}

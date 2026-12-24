'use client';
import { useEffect, useRef, useState, type PointerEvent as PE } from 'react';
/** Drag to reorder, by mouse, pen, or finger. Mark each item with data-sort={name}, and spread `handle(i)` on its drag handle. */
export function useSort(name: string, move: (from: number, to: number) => void) {
  const box = useRef<any>(null), [drag, setDrag] = useState<{ from: number; at: number } | null>(null), live = useRef<{ from: number; at: number; x: number; y: number; x0: number; y0: number; on: boolean } | null>(null), frame = useRef(0);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);
  const find = () => { const d = live.current!, els = [...box.current!.querySelectorAll(`[data-sort="${name}"]`)] as HTMLElement[]; let at = els.length;
    for (const [i, el] of els.entries()) { const r = el.getBoundingClientRect(); if (d.y < r.top || (d.y <= r.bottom && (el.dataset.half ? d.x < r.left + r.width / 2 : d.y < r.top + r.height / 2))) { at = i; break; } }
    if (at !== d.at) { d.at = at; setDrag({ from: d.from, at }); } };
  const tick = () => { const d = live.current; if (!d?.on) return; const step = d.y < 110 ? -9 : d.y > innerHeight - 70 ? 9 : 0; if (step) { scrollBy({ top: step, behavior: 'instant' }); find(); } frame.current = requestAnimationFrame(tick); };
  const end = (ok: boolean) => { const d = live.current; live.current = null; cancelAnimationFrame(frame.current); setDrag(null); if (ok && d?.on) { const to = d.at > d.from ? d.at - 1 : d.at; if (to !== d.from) move(d.from, to); } };
  return {
    box, drag,
    handle: (i: number) => ({ style: { touchAction: 'none' as const, cursor: 'grab' }, onPointerDown: (e: PE) => { if (e.button) return; e.currentTarget.setPointerCapture(e.pointerId); live.current = { from: i, at: i, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, on: false }; },
      onPointerMove: (e: PE) => { const d = live.current; if (!d) return; d.x = e.clientX; d.y = e.clientY; if (!d.on) { if (Math.hypot(d.x - d.x0, d.y - d.y0) < 6) return; d.on = true; setDrag({ from: i, at: i }); frame.current = requestAnimationFrame(tick); } find(); }, onPointerUp: () => end(true), onPointerCancel: () => end(false) }),
    /** Shows where the item will land. */
    mark: (i: number, count: number) => (!drag ? '' : `${drag.from === i ? 'opacity-40' : ''} ${drag.at === i ? 'shadow-[0_-3px_0_0_var(--color-gold)]' : drag.at === count && i === count - 1 ? 'shadow-[0_3px_0_0_var(--color-gold)]' : ''}`),
  };
}
export const moved = <T,>(list: T[], from: number, to: number) => { const a = [...list]; a.splice(to, 0, ...a.splice(from, 1)); return a; };

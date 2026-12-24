'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { addBadges } from '@/lib/actions/library';
/** Adds the new badges one category at a time, so no single step takes long. */
export function BadgeLoader({ groups }: { groups: { slug: string; name: string; missing: number }[] }) {
  const router = useRouter(), total = groups.reduce((n, g) => n + g.missing, 0), [now, setNow] = useState(''), [done, setDone] = useState(0), [error, setError] = useState('');
  async function run() {
    setError(''); let n = 0;
    for (const g of groups) { setNow(g.name); const f = new FormData(); f.set('category', g.slug); const r = await addBadges(null, f).catch(() => ({ error: 'The connection dropped.', data: 0 })); if (r?.error) { setError(`${r.error} Nothing was lost. Press the button again to carry on.`); break; } n += Number(r?.data ?? 0); setDone(n); }
    setNow(''); router.refresh();
  }
  return <div className="grid gap-3"><button type="button" className="btn btn-forest w-fit" disabled={!!now} onClick={run}>{now ? `Adding ${now}` : `Add ${total === 1 ? 'it' : `all ${total}`}`}</button><p role="status">{done > 0 && `${done} added so far.`}{now && ' Keep this page open.'}</p>{error && <p role="alert" className="text-[#9b2c2c]">{error}</p>}</div>;
}

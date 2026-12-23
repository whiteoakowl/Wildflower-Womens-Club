import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Download, Heart } from 'lucide-react';
import { requireViewer } from '@/lib/auth';
import { loadPassport, photoLinks } from '@/lib/passport';
import { Patch, Text } from '@/components/ui';
import { ActionButton } from '@/components/ui/forms';
import { MemoryForm, Stamp } from '@/components/passport';
import { deleteMemory, favoriteMemory, saveMemory } from '@/lib/actions/passport';
import { date } from '@/lib/format';
export const metadata = { title: 'Adventure memory' };
export default async function Memory({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string>> }) {
  const { id } = await params, q = await searchParams, v = await requireViewer(`/passport/memories/${id}`), p = await loadPassport(v.id), c = p.completions.find((x) => x.id === id); if (!c) notFound();
  const e = p.experience.get(c.experience_id)!, cat = p.category.get(e.category_id)!, urls = await photoLinks([c]), fresh = !!q.new, part = (t: string, x: string | null) => x && <section><h2 className="text-[1.4rem]">{t}</h2><Text className="mt-1">{x}</Text></section>;
  return <div className="wrap max-w-5xl py-10"><Link className="link" href="/passport/memories">My memories</Link>
    {fresh && <div role="status" className="mt-4 rounded-[14px] bg-sage p-5 text-center"><p className="font-display text-[1.5rem] font-bold text-forest-dark">Your passport has been stamped</p><p>The {e.title} stamp and patch are yours to keep.</p></div>}{q.saved && <p role="status" className="mt-4 rounded-[10px] bg-sage px-4 py-3">Your memory is saved.</p>}
    <article className="card mt-4 p-5 sm:p-9"><header className="flex flex-wrap items-center justify-center gap-x-8 gap-y-5 sm:justify-between"><div className="max-w-xl grow text-center sm:text-left"><p className="text-soft">{cat.name}</p><h1><Link href={`/passport/${e.slug}`} className="hover:text-plum">{e.title}</Link></h1><p className="mt-2 text-[1.15rem]">{date(c.completed_on)}{c.location && <>, {c.location}</>}</p>{c.companions && <p className="text-soft">With {c.companions}</p>}</div><div className="flex items-center gap-4"><Stamp e={e} on={c.completed_on} size={170} press={fresh} /><Patch src={e.patch_path} name={e.title} size={130} className={fresh ? 'patch-pop' : ''} /></div></header>
      {c.photos.length > 0 && <ul className="mt-8 flex flex-wrap justify-center gap-5">{c.photos.map((x, i) => urls[x.path] && <li key={x.id} className={`album max-w-full ${['-rotate-2', 'rotate-1', '-rotate-1', 'rotate-2'][i % 4]}`}><a href={urls[x.path]} target="_blank" rel="noopener"><img src={urls[x.path]} alt={`Photo ${i + 1}`} loading="lazy" className="max-h-80 max-w-full object-contain" /></a></li>)}</ul>}
      <div className="mt-8 grid gap-6">{part('My story', c.journal)}<div className="grid gap-6 empty:hidden sm:grid-cols-2">{part('Favorite moments', c.favorite_memory)}{part('Things I discovered', c.discoveries)}</div>{part('Travel notes', c.notes)}{!c.journal && !c.favorite_memory && !c.discoveries && !c.notes && <p className="text-soft">Nothing written yet. Your words can wait until you have a quiet moment.</p>}</div></article>
    <div className="mt-5 flex flex-wrap gap-2"><ActionButton action={favoriteMemory} fields={{ id: c.id, on: c.is_favorite ? 'no' : 'yes' }} className="btn btn-quiet"><Heart size={18} aria-hidden fill={c.is_favorite ? 'currentColor' : 'none'} />{c.is_favorite ? 'Remove from favorites' : 'Add to favorites'}</ActionButton><a className="btn btn-quiet" href={`/api/pdf/passport/${c.id}?part=memory`}><Download size={18} aria-hidden />Print this memory</a><Link className="btn btn-quiet" href="/passport/book">See it in my passport</Link></div>
    <details className="card mt-6 p-5 sm:p-7" open={fresh && !c.journal && !c.photos.length}><summary className="font-display text-[1.4rem] font-bold">Add to this memory</summary><div className="mt-5"><MemoryForm key={c.photos.map((x) => x.path).join()} action={saveMemory} userId={v.id} memory={c} urls={urls} button="Save memory" /></div></details>
    <div className="mt-6"><ActionButton action={deleteMemory} fields={{ id: c.id }} confirm={`Delete this memory and its photos? ${p.by.get(e.id)!.length > 1 ? '' : 'Its stamp and patch leave your passport too.'}`} className="btn btn-danger btn-sm">Delete this memory</ActionButton></div></div>;
}

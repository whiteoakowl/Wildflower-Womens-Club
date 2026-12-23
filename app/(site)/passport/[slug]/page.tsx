import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Check, Download } from 'lucide-react';
import { requireViewer } from '@/lib/auth';
import { db } from '@/lib/supabase/server';
import { signMany } from '@/lib/storage';
import { loadPassport } from '@/lib/passport';
import { artUrl, date } from '@/lib/format';
import { Patch, Text } from '@/components/ui';
import { MemoryForm, Stamp, WishButton } from '@/components/passport';
import { completeExperience } from '@/lib/actions/passport';
const get = async (slug: string) => (await (await db()).from('adventure_experiences').select('*, category:adventure_categories(name, slug)').eq('slug', slug).maybeSingle()).data;
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) { return { title: (await get((await params).slug))?.title ?? 'Adventure Passport' }; }
export default async function ExperiencePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params, v = await requireViewer(`/passport/${slug}`), [e, p] = await Promise.all([get(slug), loadPassport(v.id)]); if (!e) notFound();
  const done = p.by.get(e.id) ?? [], wished = p.wishes.some((w) => w.experience_id === e.id), again = e.is_repeatable || !done.length, open = e.status === 'published';
  const { data: files } = await (await db()).from('adventure_downloads').select('id, title, description, file_path').eq('experience_id', e.id).eq('status', 'published').order('position'), links = await signMany('documents', (files ?? []).map((f) => f.file_path));
  const list = (title: string, items: string[]) => items.length > 0 && <section><h2 className="text-[1.45rem]">{title}</h2><ul className="mt-2 grid list-disc gap-1.5 pl-5 marker:text-plum">{items.map((x) => <li key={x}>{x}</li>)}</ul></section>;
  return <div className="wrap max-w-5xl py-10"><Link className="link" href={`/passport/experiences?category=${e.category?.slug}`}>{e.category?.name}</Link>
    {!open && <p role="status" className="mt-3 rounded-[10px] bg-butter px-4 py-3">{v.isAdmin ? 'This experience is not published. Only administrators and members who already completed it can see it.' : 'This experience has been retired. Your stamp, patch, and memories are yours to keep.'}</p>}
    <div className="mt-3 overflow-hidden rounded-[14px] border border-line"><img src={artUrl(e.art_path)} alt="" width={1000} height={540} className="aspect-[50/27] w-full object-cover" /></div>
    <div className="mt-7 grid items-start gap-10 md:grid-cols-[1fr_17rem]"><div className="grid gap-8"><header><h1>{e.title}</h1><Text className="mt-3 text-[1.15rem]">{e.description}</Text><div className="mt-5 flex flex-wrap gap-2">{open && again && <a href="#complete" className="btn btn-primary"><Check size={18} aria-hidden />{done.length ? 'I did it again' : 'Mark as completed'}</a>}{open && (wished || !done.length || e.is_repeatable) && <WishButton id={e.id} on={wished} />}</div></header>
        {e.why && <section><h2 className="text-[1.45rem]">Why it is worth doing</h2><Text className="mt-2">{e.why}</Text></section>}
        <section className="rounded-[14px] bg-sage p-5"><h2 className="text-[1.45rem]">To earn the stamp and patch</h2><ul className="mt-2 grid gap-1.5">{e.requirements.map((x: string) => <li key={x} className="flex gap-2"><Check size={19} aria-hidden className="mt-1 shrink-0 text-forest" />{x}</li>)}</ul></section>
        {list('Ways to do it', e.ways)}{list('Make it special', e.special)}{list('Where to go', e.places)}
        {e.alternative && <section className="rounded-[14px] bg-linen p-5"><h2 className="text-[1.45rem]">Closer to home, or no cost</h2><Text className="mt-2">{e.alternative}</Text></section>}
        {e.safety_note && <section className="rounded-[14px] bg-butter p-5"><h2 className="text-[1.45rem]">Good to know</h2><Text className="mt-2">{e.safety_note}</Text></section>}
        {!!files?.length && <section><h2 className="text-[1.45rem]">Printables</h2><ul className="mt-2 grid gap-2">{files.map((f) => links[f.file_path] && <li key={f.id}><a className="link" href={links[f.file_path]}>{f.title}</a>{f.description && <span className="text-soft"> {f.description}</span>}</li>)}</ul></section>}</div>
      <aside className="card grid justify-items-center gap-5 p-5 text-center"><h2 className="text-[1.3rem]">{done.length ? 'In your passport' : 'Waiting for you'}</h2><Stamp e={e} on={done[0]?.completed_on} size={190} /><Patch src={e.patch_path} name={e.title} size={170} off={!done.length} />
        {done.length > 0 && <div className="w-full border-t border-linen pt-4 text-left"><h3>Your {done.length > 1 ? `${done.length} visits` : 'memory'}</h3><ul className="mt-1 grid gap-1">{done.map((c) => <li key={c.id}><Link className="link" href={`/passport/memories/${c.id}`}>{date(c.completed_on)}</Link>{c.location && <span className="text-soft">, {c.location}</span>}</li>)}</ul></div>}
        <a className="btn btn-quiet btn-sm w-full" href={`/api/pdf/passport/${e.id}?part=experience`}><Download size={16} aria-hidden />Print this page</a></aside></div>
    {open && again && <section id="complete" className="card mt-12 scroll-mt-24 p-5 sm:p-8"><h2>{done.length ? 'Add another visit' : 'Mark as completed'}</h2><p className="mb-6 mt-1 max-w-prose text-soft">Only the date is needed. Everything else is for you, private, and can be added later.</p><MemoryForm action={completeExperience} userId={v.id} experience={e.id} button="Stamp my passport" /></section>}</div>;
}

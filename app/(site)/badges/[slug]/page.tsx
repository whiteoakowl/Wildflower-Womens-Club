import Link from 'next/link';
import { notFound } from 'next/navigation';
import { BookOpen, Check, Clock, Coins, MapPin, MessagesSquare, ShieldCheck, ShoppingBag } from 'lucide-react';
import { db } from '@/lib/supabase/server';
import { getViewer } from '@/lib/auth';
import { BadgeCard, Patch, Progress, Text } from '@/components/ui';
import { ActionButton } from '@/components/ui/forms';
import { VERIFY, cap, cost, date, hours, money } from '@/lib/format';
import { startBadge } from '@/lib/actions/badges';
type P = { params: Promise<{ slug: string }> };
const load = async (slug: string) => (await (await db()).from('badges').select('*, category:categories!badges_category_id_fkey(*), requirements:badge_requirements(*), guide:badge_guides(id, access_level, status)').eq('slug', slug).maybeSingle()).data;
export async function generateMetadata({ params }: P) { const b = await load((await params).slug); return b ? { title: `${b.name} badge`, description: b.description, openGraph: { images: [b.art_path] } } : {}; }
export default async function Badge({ params }: P) {
  const b = await load((await params).slug); if (!b) notFound();
  const supabase = await db(), viewer = await getViewer(), reqs = b.requirements.sort((x: any, y: any) => x.position - y.position), guide = Array.isArray(b.guide) ? b.guide[0] : b.guide;
  const [progress, earned, patch, related, forum] = await Promise.all([
    viewer ? supabase.from('badge_progress').select('id, status, done:badge_requirement_completions(requirement_id)').eq('badge_id', b.id).eq('user_id', viewer.id).maybeSingle() : null,
    viewer ? supabase.from('earned_badges').select('earned_at').eq('badge_id', b.id).eq('user_id', viewer.id).maybeSingle() : null,
    supabase.from('products').select('slug, name, variants:product_variants!product_variants_product_id_fkey(price_cents)').eq('badge_id', b.id).eq('status', 'active').limit(1).maybeSingle(),
    supabase.from('badges').select('id, slug, name, art_path, difficulty, hours_min').eq('category_id', b.category_id).eq('status', 'published').neq('id', b.id).order('earned_count', { ascending: false }).order('name').limit(5),
    supabase.from('forums').select('slug, post_count').eq('badge_id', b.id).maybeSingle(),
  ]);
  const pr = progress?.data, done = new Set((pr?.done ?? []).map((d: any) => d.requirement_id));
  const facts = [[Clock, 'Time', hours(b)], [Coins, 'Cost', cost(b) + (b.cost_note ? `. ${b.cost_note}` : '')], [MapPin, 'Where', b.setting === 'both' ? 'Indoors or outdoors' : cap(b.setting) + 's'], [ShieldCheck, 'How it is checked', VERIFY[b.verification]]] as const;
  return <div className="wrap py-10">
    <p className="mb-5"><Link className="link" href="/badges">Badge Collection</Link> <span aria-hidden>/</span> <Link className="link" href={`/badges?category=${b.category.slug}`}>{b.category.name}</Link></p>
    <div className="grid items-start gap-8 lg:grid-cols-[20rem_1fr]">
      <div className="grid justify-items-center gap-5 lg:sticky lg:top-24"><Patch src={b.art_path} name={b.name} size={320} className="w-64 lg:w-80" />
        <div className="card w-full p-5">{earned?.data ? <><p className="flex items-center gap-2 font-bold text-forest"><Check aria-hidden />Earned {date(earned.data.earned_at)}</p><Link href="/collection" className="btn btn-primary mt-4 w-full">View in my collection</Link></> : pr ? <><p className="mb-2 font-bold">{pr.status === 'submitted' ? 'Waiting for review' : pr.status === 'paused' ? 'Paused' : `${done.size} of ${reqs.length} steps done`}</p><Progress value={done.size} max={reqs.length} /><Link href={`/badges/${b.slug}/work`} className="btn btn-primary mt-4 w-full">Continue this badge</Link></> : viewer ? <ActionButton action={startBadge} fields={{ badge: b.id, slug: b.slug }} className="btn btn-primary w-full">Start this badge</ActionButton> : <Link href={`/register`} className="btn btn-primary w-full">Join to start this badge</Link>}
          {guide?.status === 'published' && <Link href={`/badges/${b.slug}/guide`} className="btn btn-quiet mt-2 w-full"><BookOpen size={18} aria-hidden />Open the badge guide</Link>}{forum.data && <Link href={`/community/${forum.data.slug}`} className="btn btn-quiet mt-2 w-full"><MessagesSquare size={18} aria-hidden />Visit the forum</Link>}{patch.data && <Link href={`/shop/${patch.data.slug}`} className="btn btn-quiet mt-2 w-full"><ShoppingBag size={18} aria-hidden />Embroidered patch, {money(patch.data.variants[0]?.price_cents)}</Link>}</div></div>
      <div className="grid gap-9"><header><p className="flex flex-wrap gap-2"><span className="pill bg-sage text-forest-dark">{cap(b.difficulty)}</span>{b.seasons.length > 0 && b.seasons.length < 4 && <span className="pill">{b.seasons.map(cap).join(', ')}</span>}<span className="pill">{b.code}</span></p><h1 className="mt-3">{b.name}</h1><p className="mt-3 max-w-2xl text-[1.25rem]">{b.description}</p></header>
        <p className="border-l-4 border-gold pl-5 font-display text-[1.35rem] italic">{b.mission}</p>
        <dl className="grid gap-4 sm:grid-cols-2">{facts.map(([I, k, v]) => <div key={k} className="relative pl-9"><dt className="font-bold"><I className="absolute left-0 top-0.5 text-teal" aria-hidden />{k}</dt><dd>{v}</dd></div>)}</dl>
        {b.prerequisites && <p className="rounded-[10px] bg-sky px-4 py-3"><strong>Before you start:</strong> {b.prerequisites}</p>}{(b.safety_note || b.category.safety_note) && <p className="rounded-[10px] bg-butter px-4 py-3"><strong>Safety:</strong> {b.safety_note ?? b.category.safety_note}</p>}
        <section><h2>Requirements</h2><ol className="card mt-3 divide-y divide-linen">{reqs.map((r: any, i: number) => <li key={r.id} className="flex gap-4 p-4 sm:p-5"><span aria-hidden className={`grid h-8 w-8 flex-none place-items-center rounded-full font-bold ${done.has(r.id) ? 'bg-forest text-white' : 'bg-linen'}`}>{done.has(r.id) ? <Check size={18} /> : i + 1}</span><div><h3 className="text-[1.18rem]">{r.title}{r.is_optional && <span className="pill ml-2">Optional</span>}</h3><p className="mt-0.5">{r.detail}</p></div></li>)}</ol></section>
        <div className="grid gap-8 md:grid-cols-2"><section><h2>What you will learn</h2><ul className="mt-3 list-disc space-y-1.5 pl-5">{b.objectives.map((o: string) => <li key={o}>{o}</li>)}</ul></section><section><h2>What you will need</h2><ul className="mt-3 list-disc space-y-1.5 pl-5">{b.materials.map((o: string) => <li key={o}>{o}</li>)}</ul></section></div>
        <section><h2>Finishing</h2><Text className="mt-2">{b.evidence_note}</Text></section>
        {b.reference_materials.length > 0 && <section><h2>Good references</h2><ul className="mt-2 list-disc space-y-1 pl-5">{b.reference_materials.map((r: any) => <li key={r.url}><a className="link" href={r.url} target="_blank" rel="noopener noreferrer">{r.title}</a></li>)}</ul></section>}
      </div></div>
    {!!related.data?.length && <section className="mt-16"><h2 className="mb-4">More in {b.category.name}</h2><div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">{related.data.map((x) => <BadgeCard key={x.id} badge={x} />)}</div></section>}</div>;
}

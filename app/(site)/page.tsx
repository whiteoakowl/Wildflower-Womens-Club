import Link from 'next/link';
import { MemberMap } from '@/components/member-map';
import { memberPins } from '@/lib/member-places';
import { ArrowRight } from 'lucide-react';
import { db } from '@/lib/supabase/server';
import { getSettings } from '@/lib/settings';
import { getViewer } from '@/lib/auth';
import { artUrl, date, eventTime, money, plural, productUrl } from '@/lib/format';
import { BadgeCard, BadgeGrid, Patch, Section } from '@/components/ui';

export default async function Home() {
  const supabase = await db(), today = new Date().toISOString().slice(0, 10);
  const [settings, viewer, badges, plans, events, challenge, earned, shop, news, pins] = await Promise.all([
    getSettings(), getViewer(),
    supabase.from('badges').select('id, slug, name, art_path, difficulty, hours_min').eq('status', 'published').eq('is_challenge', false).eq('is_featured', true).order('name').limit(10),
    supabase.from('membership_plans').select('*').eq('is_active', true).order('position'),
    supabase.from('events').select('*').eq('status', 'published').gte('starts_at', new Date().toISOString()).order('starts_at').limit(3),
    supabase.from('seasonal_challenges').select('*, tasks:challenge_tasks(id, title, position)').eq('status', 'published').lte('starts_on', today).gte('ends_on', today).limit(1),
    supabase.from('earned_badges').select('id, user_id, earned_at, badge:badges(name, slug, art_path)').order('earned_at', { ascending: false }).limit(6),
    supabase.from('products').select('*, variants:product_variants!product_variants_product_id_fkey(price_cents)').eq('status', 'active').order('is_featured', { ascending: false }).limit(4),
    supabase.from('announcements').select('*').eq('audience', 'public').order('starts_at', { ascending: false }).limit(1),
    memberPins(),
  ]);
  const growing = (pins ?? []).reduce((n, p) => n + p.count, 0);
  const names = earned.data?.length ? await supabase.from('member_directory').select('id, display_name').in('id', earned.data.map((e) => e.user_id)) : null;
  const slugs: string[] = settings.featured?.award_slugs ?? [], sets = slugs.length ? (await supabase.from('awards').select('id, slug, name, description, art_path').in('slug', slugs).eq('status', 'published')).data : [];
  const h = settings.homepage ?? {}, ch = challenge.data?.[0], b = badges.data ?? [];
  return <>
    {news.data?.[0] && <p className="bg-butter py-2 text-center"><span className="wrap block"><strong>{news.data[0].title}</strong> {news.data[0].body}</span></p>}
    <section className="relative overflow-hidden border-b border-line bg-[#dcc199]">
      <img src="/art/hero.webp" alt="An embroidered scene of a woman in a sun hat and patch-covered backpack, looking over blue mountains and wildflowers" className="absolute inset-x-0 bottom-0 h-[25rem] w-full object-cover object-[64%_100%] sm:h-full lg:object-[50%_100%]" fetchPriority="high" />
      <div className="wrap relative flex items-start pb-[20.5rem] pt-6 sm:pt-10 sm:min-h-[38rem] sm:pb-44 lg:items-center lg:pb-40 lg:pt-6">
        <div className="card max-w-[33rem] p-6 shadow-[0_14px_40px_rgb(70_45_20/.22)] sm:p-9"><h1 className="text-[clamp(2.1rem,1.6rem+2.2vw,3.1rem)] text-forest">{h.hero_title}</h1><p className="mt-4 text-[1.18rem]">{h.hero_text}</p>
          <div className="mt-6 flex flex-wrap gap-3"><Link href="/badges" className="btn btn-primary">{h.cta_label ?? 'Start exploring'}<ArrowRight size={18} aria-hidden /></Link><Link href={viewer ? '/dashboard' : '/register'} className="btn btn-quiet">{viewer ? 'Your headquarters' : 'Become a Wildflower'}</Link></div></div>
      </div>
    </section>
    <div className="wrap grid gap-20 pt-16">
      <section className="grid items-center gap-8 lg:grid-cols-[1fr_1.1fr]"><div><h2>{h.intro_title}</h2><p className="mt-3 text-[1.18rem]">{h.intro_text}</p><Link href="/about" className="link mt-4 inline-block">Meet Wilderwyn Wildflower Club</Link></div>
        <ol className="grid gap-3 sm:grid-cols-3">{[['herb-gardener', 'Choose a badge', 'Pick anything that calls to you, in any order.'], ['botanical-journal', 'Do the adventure', 'Follow the guide and check off each step.'], ['level-explorer', 'Keep the patch', 'Your badge and certificate are yours for good.']].map(([art, t, d]) => <li key={t} className="card p-4 text-center"><Patch src={`/patches/${art}.webp`} name="" size={96} className="mx-auto" /><h3 className="mt-3 text-[1.15rem]">{t}</h3><p className="mt-1 text-[1rem] text-soft">{d}</p></li>)}</ol></section>
      <Section title="From the Wilderwyn Badge Collection" href="/badges" linkLabel="Browse all badges"><BadgeGrid>{b.map((x) => <BadgeCard key={x.id} badge={x} />)}</BadgeGrid></Section>
      {pins && <section><div className="mx-auto max-w-2xl text-center"><h2>Where Wildflowers grow</h2><p className="mt-2 text-[1.15rem]">{pins.length ? `${plural(growing, 'Wildflower')} in ${plural(pins.length, 'place')} across the country. Choose a pin to see where.` : 'The map is ready for its first bloom. Yours could be the one that starts it.'}</p></div>
        <div className="card mx-auto mt-6 max-w-5xl p-3 sm:p-8"><MemberMap pins={pins} /></div>
        <div className="mt-5 grid justify-items-center gap-3 text-center">{viewer?.profile.city && viewer.profile.state_code ? <Link href="/account" className="link">Update your city</Link> : <Link href={viewer ? '/account' : '/register'} className="btn btn-quiet">Put your city on the map</Link>}<p className="text-soft">Pins show cities only, never names or addresses.</p></div></section>}
      <section className="grid items-center gap-8 rounded-[14px] bg-linen p-6 sm:p-10 lg:grid-cols-2"><div><h2>Digital for everyone, embroidered if you like</h2><p className="mt-3">Every badge you earn adds a digital patch and a printable certificate to your personal Badge Book. If you would like the real thing on a jacket or a tote, matching embroidered patches are sold in the shop. You never have to buy one.</p><div className="mt-5 flex flex-wrap gap-3"><Link href="/how-it-works" className="btn btn-forest">How earning works</Link><Link href="/shop" className="btn btn-quiet">Visit the shop</Link></div></div>
        <div className="flex justify-center"><Patch src="/patches/kayaking.webp" name="Kayaking" size={210} className="w-1/2 max-w-52 -rotate-6" /><Patch src="/patches/embroidery.webp" name="Embroidery" size={210} className="-ml-8 w-1/2 max-w-52 rotate-6" /></div></section>
      {ch && <section className="grid items-center gap-6 lg:grid-cols-[auto_1fr]"><Patch src={ch.art_path} name={ch.name} size={230} className="mx-auto" /><div><h2>{ch.name}</h2><p className="mt-2 text-[1.15rem]">{ch.tagline} Finish by {date(ch.ends_on, { month: 'long', day: 'numeric' })} to earn a limited-edition award.</p><ul className="mt-3 flex flex-wrap gap-2">{ch.tasks.sort((a: any, z: any) => a.position - z.position).map((t: any) => <li key={t.id} className="pill">{t.title}</li>)}</ul><Link href={`/challenges/${ch.slug}`} className="btn btn-quiet mt-5">See the challenge</Link></div></section>}
      {!!earned.data?.length && <Section title="What Wildflowers have earned lately"><ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{earned.data.map((e: any) => <li key={e.id} className="card flex items-center gap-3 p-3"><Patch src={e.badge?.art_path} name={e.badge?.name} size={64} /><p><strong>{names?.data?.find((n) => n.id === e.user_id)?.display_name ?? 'A Wildflower'}</strong> earned <Link className="link" href={`/badges/${e.badge?.slug}`}>{e.badge?.name}</Link><br /><span className="text-soft">{date(e.earned_at)}</span></p></li>)}</ul></Section>}
      {!!sets?.length && <Section title="Collections to work toward"><ul className="grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-6">{slugs.map((x) => sets.find((a) => a.slug === x)).filter((a) => a !== undefined).map((a) => <li key={a.id} className="text-center"><Patch src={a.art_path} name={a.name} size={150} className="mx-auto w-36" /><h3 className="mt-2 text-[1.1rem]">{a.name}</h3><p className="text-[.97rem] text-soft">{a.description}</p></li>)}</ul></Section>}
      <Section title="Meetups, if you want them" href="/events" linkLabel="See the calendar">{events.data?.length ? <ul className="grid gap-3 lg:grid-cols-3">{events.data.map((e) => <li key={e.id} className="card p-5"><h3><Link href={`/events/${e.id}`} className="hover:text-plum">{e.title}</Link></h3><p className="mt-1 text-soft">{eventTime(e.starts_at, e.timezone)}<br />{e.is_online ? 'Online' : `${e.city}, ${e.state_code}`}</p></li>)}</ul> : <p className="max-w-2xl">No meetups are scheduled yet. City hubs grow as members join, and any member can apply to host a craft night, garden walk, or book club. <Link href="/hubs" className="link">Learn about city hubs</Link></p>}</Section>
      {!!shop.data?.length && <Section title="From the shop" href="/shop"><ul className="grid grid-cols-2 gap-4 lg:grid-cols-4">{shop.data.map((p) => <li key={p.id}><Link href={`/shop/${p.slug}`} className="card block overflow-hidden hover:border-plum"><img src={productUrl(p.images[0])} alt="" className="aspect-square w-full bg-linen object-contain p-3" loading="lazy" /><p className="p-3"><strong>{p.name}</strong><br />{money(Math.min(...p.variants.map((v: any) => v.price_cents ?? 1e9)))}</p></Link></li>)}</ul></Section>}
      <section className="grid justify-items-center gap-4 text-center"><h2>Start your Wilderwyn journey</h2><p className="max-w-xl text-[1.15rem]">{plans.data?.some((p) => p.billing_interval !== 'free') ? 'Become a Wilderwyn Wildflower for free, and add a membership when you want every guide and forum.' : 'Create a free account, become a Wilderwyn Wildflower, and start your first badge today.'}</p><div className="flex flex-wrap justify-center gap-3"><Link href={viewer ? '/dashboard' : '/register'} className="btn btn-primary">{viewer ? 'Go to your headquarters' : 'Create your account'}</Link><Link href="/membership" className="btn btn-quiet">Membership options</Link></div></section>
    </div></>;
}

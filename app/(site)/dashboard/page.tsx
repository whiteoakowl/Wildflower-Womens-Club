import { MemberMenu } from '@/components/shell';
import Link from 'next/link';
import { db } from '@/lib/supabase/server';
import { requireViewer } from '@/lib/auth';
import { challengeGoals, progressOf } from '@/lib/challenges';
import { More, Patch, Progress, Section } from '@/components/ui';
import { LEVELS, ago, date, eventTime, plural } from '@/lib/format';
export const metadata = { title: 'Your Wildflower Headquarters' };
export default async function Dashboard() {
  const v = await requireViewer(), s = await db(), today = new Date().toISOString().slice(0, 10), now = new Date().toISOString();
  const { data: prefs } = await s.from('user_preferences').select('dashboard').eq('user_id', v.id).maybeSingle(); const hidden = new Set<string>(prefs?.dashboard?.hidden ?? []), on = (k: string) => !hidden.has(k);
  const local = s.from('events').select('*').eq('status', 'published').gte('starts_at', now).order('starts_at').limit(3);
  const [goals, { count: badgeCount }, active, earned, featured, rec, challenge, posts, events, news, rsvps] = await Promise.all([
    challengeGoals(),
    s.from('earned_badges').select('id', { count: 'exact', head: true }).eq('user_id', v.id).eq('is_challenge', false),
    s.from('badge_progress').select('id, status, updated_at, badge:badges(id, slug, name, art_path, is_challenge, goal_type, requirements:badge_requirements(id, is_optional)), done:badge_requirement_completions(requirement_id)').eq('user_id', v.id).neq('status', 'completed').neq('status', 'paused').order('updated_at', { ascending: false }).limit(4),
    s.from('earned_badges').select('id, earned_at, badge:badges(slug, name, art_path)').eq('user_id', v.id).order('earned_at', { ascending: false }).limit(6),
    on('featured') ? s.from('badges').select('slug, name, art_path, mission').eq('status', 'published').eq('is_featured', true).eq('is_challenge', false).order('name') : null,
    on('recommended') ? s.rpc('recommended_badges', { p_limit: 5 }) : null,
    on('challenges') ? s.from('seasonal_challenges').select('*, tasks:challenge_tasks(id)').eq('status', 'published').lte('starts_on', today).gte('ends_on', today).limit(1).maybeSingle() : null,
    on('community') && v.can('forums') ? s.from('forum_posts').select('id, title, last_activity_at, comment_count, forum:forums(name)').order('last_activity_at', { ascending: false }).limit(4) : null,
    on('events') ? (v.profile.state_code ? local.or(`state_code.eq.${v.profile.state_code},is_online.eq.true`) : local) : null,
    on('announcements') ? s.from('announcements').select('*').order('starts_at', { ascending: false }).limit(2) : null,
    s.from('event_rsvps').select('event:events(id, title, starts_at, timezone, status)').eq('user_id', v.id).eq('status', 'going'),
  ]);
  const done = challenge?.data ? await s.from('challenge_task_completions').select('task_id').in('task_id', challenge.data.tasks.map((t: any) => t.id)).eq('user_id', v.id) : null;
  const total = badgeCount ?? 0, level = [...LEVELS].reverse().find((l) => total >= l[1]), next = LEVELS.find((l) => total < l[1]);
  const pick = featured?.data?.length ? featured.data[Math.floor(Date.now() / 6048e5) % featured.data.length] : null;
  const going = (rsvps.data ?? []).map((r: any) => r.event).filter((e: any) => e && e.starts_at > now && e.status === 'published').sort((a: any, b: any) => (a.starts_at < b.starts_at ? -1 : 1));
  const lead: any = active.data?.[0]; const count = (p: any) => progressOf(p, goals);
  return <div className="wrap grid gap-12 py-10">
    <MemberMenu staff={v.isStaff} />
    <header className="flex flex-wrap items-end justify-between gap-4"><div><h1>Welcome{total || lead ? ' back' : ''}, {v.profile.display_name}</h1><p className="mt-1 text-[1.12rem] text-soft">Your Wildflower Headquarters. {total ? `${plural(total, 'badge')} earned. ` : ''}{v.plan?.name}{v.subscription?.current_period_end && `, ${v.subscription.cancel_at_period_end ? 'ends' : 'renews'} ${date(v.subscription.current_period_end)}`}</p></div><Link href="/account/dashboard" className="link">Customize</Link></header>
    {v.subscription?.status === 'past_due' && <p role="alert" className="-mt-6 rounded-[10px] bg-rose px-4 py-3">Your last membership payment did not go through. <Link className="link" href="/account/membership">Update your payment method</Link></p>}
    {!!news?.data?.length && <div className="-mt-6 grid gap-2">{news.data.map((a) => <p key={a.id} className="rounded-[10px] bg-butter px-4 py-3"><strong>{a.title}</strong> {a.body} {a.link && <a className="link" href={a.link}>Read more</a>}</p>)}</div>}
    <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
      {lead ? <section className="card p-5 sm:p-7"><h2>Pick up where you left off</h2><div className="mt-4 flex items-center gap-5"><Patch src={lead.badge.art_path} name={lead.badge.name} size={150} className="w-28 sm:w-36" /><div className="grow"><h3 className="text-[1.5rem]">{lead.badge.name}</h3><p className="text-soft">{lead.status === 'submitted' ? 'Waiting for review' : lead.status === 'needs_revision' ? 'A reviewer left you a note' : `${count(lead).n} of ${count(lead).max} ${lead.badge.is_challenge ? count(lead).unit : 'steps done'}`}</p><div className="my-3 max-w-sm"><Progress value={count(lead).n} max={count(lead).max} /></div><Link href={`/badges/${lead.badge.slug}/work`} className="btn btn-primary">Continue</Link></div></div>
        {active.data!.length > 1 && <ul className="mt-5 grid gap-1 border-t border-linen pt-3">{active.data!.slice(1).map((p: any) => <li key={p.id}><Link href={`/badges/${p.badge.slug}/work`} className="flex items-center gap-3 rounded-lg p-2 hover:bg-linen"><Patch src={p.badge.art_path} name="" size={48} /><span className="grow font-bold">{p.badge.name}</span><span className="text-soft">{count(p).n}/{count(p).max}</span></Link></li>)}</ul>}</section>
        : <section className="card grid items-center gap-5 p-6 sm:grid-cols-[auto_1fr] sm:p-8"><img src="/patches/level-explorer.webp" alt="" className="patch mx-auto w-36" /><div><h2>Choose your {total ? 'next' : 'first'} adventure</h2><p className="mb-4 mt-2">{total ? 'Keep exploring, learning, and growing. Pick whatever sounds good this week.' : 'You are a Wilderwyn Wildflower now. There is no right order and no deadline, so pick whatever sounds good this week and start your first badge.'}</p><More href="/badges?sort=recommended">Find a badge</More></div></section>}
      {on('milestones') && <section className="card grid content-center justify-items-center gap-2 p-6 text-center"><Patch src={`/patches/level-${(level ?? LEVELS[0])[0].replace('The ', '').toLowerCase().replace(' ', '-')}.webp`} name={(level ?? LEVELS[0])[0]} size={130} off={!level} /><h2 className="text-[1.4rem]">{level ? level[0] : 'Your first title awaits'}</h2>{next && <div className="w-full max-w-56"><Progress value={total} max={next[1]} /><p className="mt-1 text-soft">{plural(next[1] - total, 'badge')} to {next[0]}</p></div>}</section>}
    </div>
    {!!earned.data?.length && <Section title="Recently earned" href="/collection" linkLabel="My collection"><ul className="flex flex-wrap gap-4">{earned.data.map((e: any) => <li key={e.id}><Link href={`/badges/${e.badge.slug}`} className="grid w-28 justify-items-center gap-1 text-center"><Patch src={e.badge.art_path} name={e.badge.name} size={104} /><span className="font-bold leading-tight">{e.badge.name}</span></Link></li>)}</ul></Section>}
    <div className="grid items-stretch gap-6 md:grid-cols-2">
      {challenge?.data && <section className="card flex items-center gap-5 p-5"><Patch src={challenge.data.art_path} name={challenge.data.name} size={110} /><div className="grow"><h2 className="text-[1.4rem]">{challenge.data.name}</h2><p className="mb-2">{challenge.data.tagline}</p><Progress value={done?.data?.length ?? 0} max={challenge.data.tasks_required ?? challenge.data.tasks.length} /><Link href={`/challenges/${challenge.data.slug}`} className="link mt-2 inline-block">Open the challenge</Link></div></section>}
      {pick && <section className="card flex items-center gap-5 p-5"><Patch src={pick.art_path} name={pick.name} size={110} /><div><h2 className="text-[1.4rem]">This week: {pick.name}</h2><p className="mb-2">{pick.mission}</p><Link href={`/badges/${pick.slug}`} className="link">Look inside</Link></div></section>}
    </div>
    {!!rec?.data?.length && <Section title="You might like" href="/badges?sort=recommended"><ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">{rec.data.map((b: any) => <li key={b.id}><Link href={`/badges/${b.slug}`} className="grid justify-items-center gap-1 text-center font-bold hover:text-plum"><Patch src={b.art_path} name={b.name} size={130} />{b.name}</Link></li>)}</ul></Section>}
    <div className="grid gap-8 md:grid-cols-2">
      {on('community') && <Section title="In the forums" href="/community">{!v.can('forums') ? <p>The forums are part of a paid membership. <Link href="/membership" className="link">See options</Link></p> : posts?.data?.length ? <ul className="card divide-y divide-linen">{posts.data.map((p: any) => <li key={p.id}><Link href={`/community/post/${p.id}`} className="block p-4 hover:bg-linen"><strong>{p.title}</strong><br /><span className="text-soft">{p.forum?.name}, {ago(p.last_activity_at)}, {plural(p.comment_count, 'reply', 'replies')}</span></Link></li>)}</ul> : <p>It is quiet so far. <Link href="/community/wildflower-lounge" className="link">Say hello in the Lounge</Link></p>}</Section>}
      {on('events') && <Section title={going.length ? 'Your meetups' : 'Meetups near you'} href="/events" linkLabel="Calendar">{going.length || events?.data?.length ? <ul className="card divide-y divide-linen">{(going.length ? going : events!.data!).slice(0, 3).map((e: any) => <li key={e.id}><Link href={`/events/${e.id}`} className="block p-4 hover:bg-linen"><strong>{e.title}</strong><br /><span className="text-soft">{eventTime(e.starts_at, e.timezone)}</span></Link></li>)}</ul> : <p>{v.profile.state_code ? 'No meetups are scheduled near you yet.' : <><Link href="/account" className="link">Add your state</Link> to see meetups near you.</>} <Link href="/events/organize" className="link">Host one</Link></p>}</Section>}
    </div></div>;
}

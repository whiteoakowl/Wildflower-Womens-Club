import Link from 'next/link';
import { Check } from 'lucide-react';
import { db } from '@/lib/supabase/server';
import { getViewer } from '@/lib/auth';
import { Empty, PageHeader, Patch, Progress } from '@/components/ui';
import { challengeGoals, goalText, unit } from '@/lib/challenges';
import { date, plural } from '@/lib/format';
export const metadata = { title: 'Wildflower Challenges', description: 'Bigger goals, reached one badge at a time, plus a small seasonal challenge every few months.' };
export default async function Challenges() {
  const s = await db(), viewer = await getViewer(), t = new Date().toISOString().slice(0, 10);
  const [{ data }, { data: big }, goals, earned, started] = await Promise.all([
    s.from('seasonal_challenges').select('*').eq('status', 'published').order('starts_on'),
    s.from('badges').select('id, slug, name, art_path, description, goal_type, goal_count, earned_count, guide:badge_guides(status)').eq('is_challenge', true).eq('status', 'published').order('position').order('name'),
    challengeGoals(), viewer ? s.from('earned_badges').select('badge_id, earned_at').eq('user_id', viewer.id).eq('is_challenge', true) : null, viewer ? s.from('badge_progress').select('badge_id, status').eq('user_id', viewer.id).neq('status', 'completed') : null]);
  const E = new Map(earned?.data?.map((x) => [x.badge_id, x.earned_at])), P = new Map(started?.data?.map((x) => [x.badge_id, x.status]));
  const list = [...(data ?? [])].sort((a, b) => +(a.ends_on < t) - +(b.ends_on < t) || (a.starts_on < b.starts_on ? -1 : 1));
  return <div className="wrap py-12"><PageHeader title="Wildflower Challenges">Bigger goals, reached one badge at a time. The badges you have already earned count, and there is no deadline.</PageHeader>
    {!!big?.length && <ul className="grid gap-5 md:grid-cols-2">{big.map((c: any) => {
      const g = goals.get(c.id) ?? { have: 0, goal: c.goal_count }, met = g.have >= g.goal, got = E.get(c.id), st = P.get(c.id), guide = Array.isArray(c.guide) ? c.guide[0] : c.guide;
      const note = got ? `Earned ${date(got)}` : st === 'submitted' ? 'Waiting for review' : st === 'needs_revision' ? 'A reviewer left you a note' : met ? 'You reached the goal. Open it to claim your badge.' : `${g.goal - g.have} ${unit(c)} to go`;
      return <li key={c.id} className="card flex items-center gap-4 p-4 sm:gap-6 sm:p-6"><Link href={`/badges/${c.slug}`} className="flex-none" tabIndex={-1} aria-hidden><Patch src={c.art_path} name="" size={170} className="w-28 sm:w-40" /></Link>
        <div className="min-w-0 grow"><h2 className="text-[1.45rem] leading-tight"><Link href={`/badges/${c.slug}`} className="hover:text-plum">{c.name}</Link></h2><p className="mt-1">{c.description}</p>
          {viewer ? <div className="mt-3"><Progress value={got ? g.goal : Math.min(g.have, g.goal)} max={g.goal} label={`${c.name}: ${goalText(g, c)}`} /><p className="mt-1.5 flex flex-wrap justify-between gap-x-3"><strong>{goalText(got ? { have: g.goal, goal: g.goal } : g, c)}</strong><span className={got || met ? 'font-bold text-forest' : 'text-soft'}>{got && <Check size={16} className="mr-1 inline" aria-hidden />}{note}</span></p></div> : <p className="mt-2 text-soft">{c.earned_count > 0 ? `${plural(c.earned_count, 'Wildflower')} earned this` : 'Be the first Wildflower to earn it'}</p>}
          <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1"><Link className="link" href={`/badges/${c.slug}`}>{!viewer || got || st === 'submitted' ? 'See details' : met ? 'Claim this badge' : 'See what counts'}</Link>{guide?.status === 'published' && <Link className="link" href={`/badges/${c.slug}/guide`} aria-label={`${c.name} guidebook`}>Guidebook</Link>}</p></div></li>; })}</ul>}
    {!viewer && !!big?.length && <p className="mt-5"><Link className="link" href="/login?next=/challenges">Log in</Link> to see how close you are to each one.</p>}
    <h2 className={big?.length ? 'mt-14' : ''}>Seasonal challenges</h2><p className="mb-5 mt-1">Four small adventures each season, and a limited-edition award when you finish them.</p>
    {!list.length ? <Empty title="No seasonal challenge right now">Check back when the season turns.</Empty> : <ul className="grid gap-4 md:grid-cols-2">{list.map((c) => <li key={c.id}><Link href={`/challenges/${c.slug}`} className="card flex h-full items-center gap-5 p-5 hover:border-plum"><Patch src={c.art_path} name={c.name} size={120} off={c.ends_on < t} /><div><h3 className="text-[1.4rem]">{c.name}</h3><p className="text-soft">{c.starts_on > t ? `Opens ${date(c.starts_on)}` : c.ends_on < t ? `Ended ${date(c.ends_on)}` : `Open now until ${date(c.ends_on)}`}</p><p className="mt-1">{c.tagline}</p></div></Link></li>)}</ul>}</div>;
}

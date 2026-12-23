import Link from 'next/link';
import { db } from '@/lib/supabase/server';
import { requireViewer } from '@/lib/auth';
import { Empty, PageHeader, Patch, Progress, Status } from '@/components/ui';
import { ActionButton } from '@/components/ui/forms';
import { startBadge } from '@/lib/actions/badges';
import { ago, date } from '@/lib/format';
export const metadata = { title: 'My Badge Adventures' };
export default async function Adventures() {
  const v = await requireViewer('/my-adventures'), s = await db();
  const [{ data: list }, { data: subs }] = await Promise.all([s.from('badge_progress').select('*, badge:badges(id, slug, name, art_path, requirements:badge_requirements(id, is_optional)), done:badge_requirement_completions(requirement_id)').eq('user_id', v.id).order('updated_at', { ascending: false }), s.from('badge_submissions').select('id, status, created_at, reviewed_at, feedback, badge:badges(slug, name)').eq('user_id', v.id).order('created_at', { ascending: false }).limit(30)]);
  const active = (list ?? []).filter((p) => p.badge && p.status !== 'completed');
  return <div className="wrap max-w-5xl py-10"><PageHeader title="My Badge Adventures" actions={<Link href="/badges" className="btn btn-primary">Find a badge</Link>}>Your Wildflower journey so far. Everything you have started is saved right where you left it.</PageHeader>
    {!active.length ? <Empty title="Nothing in progress" art="/patches/take-a-day-trip.webp" action={<Link href="/badges" className="btn btn-primary">Explore the badges</Link>}>Start a badge and it will appear here with your progress.</Empty> : <ul className="grid gap-3">{active.map((p) => { const r = p.badge.requirements.filter((x: any) => !x.is_optional), d = new Set(p.done.map((x: any) => x.requirement_id)), n = r.filter((x: any) => d.has(x.id)).length; return <li key={p.id} className="card flex flex-wrap items-center gap-5 p-4"><Patch src={p.badge.art_path} name={p.badge.name} size={84} /><div className="min-w-52 grow"><h2 className="text-[1.35rem]"><Link href={`/badges/${p.badge.slug}/work`} className="hover:text-plum">{p.badge.name}</Link> {p.status !== 'active' && <Status value={p.status} />}</h2><div className="mt-2 max-w-md"><Progress value={n} max={r.length} /></div><p className="mt-1 text-soft">{n} of {r.length} steps, updated {ago(p.updated_at)}</p></div>{p.status === 'paused' ? <ActionButton action={startBadge} fields={{ badge: p.badge.id, slug: p.badge.slug }} className="btn btn-quiet">Resume</ActionButton> : <Link href={`/badges/${p.badge.slug}/work`} className="btn btn-quiet">{p.status === 'submitted' ? 'View' : 'Continue'}</Link>}</li>; })}</ul>}
    {!!subs?.length && <section className="mt-12"><h2 className="mb-3">Completion history</h2><div className="card overflow-x-auto"><table className="table"><thead><tr><th>Badge</th><th>Sent</th><th>Result</th><th>Notes</th></tr></thead><tbody>{subs.map((x: any) => <tr key={x.id}><td><Link className="link" href={`/badges/${x.badge?.slug}/work`}>{x.badge?.name}</Link></td><td>{date(x.created_at)}</td><td><Status value={x.status} /></td><td>{x.feedback}</td></tr>)}</tbody></table></div></section>}</div>;
}

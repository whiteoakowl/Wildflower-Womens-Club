import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Circle, CircleCheckBig } from 'lucide-react';
import { db } from '@/lib/supabase/server';
import { getViewer } from '@/lib/auth';
import { Patch, Progress } from '@/components/ui';
import { ActionButton } from '@/components/ui/forms';
import { date } from '@/lib/format';
import { toggleChallengeTask } from '@/lib/actions/badges';
export default async function Challenge({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params, supabase = await db(), viewer = await getViewer();
  const { data: c } = await supabase.from('seasonal_challenges').select('*, tasks:challenge_tasks(*, badge:badges(slug, name, art_path))').eq('slug', slug).maybeSingle(); if (!c) notFound();
  const [part, done] = viewer ? await Promise.all([supabase.from('challenge_participation').select('*').eq('challenge_id', c.id).eq('user_id', viewer.id).maybeSingle(), supabase.from('challenge_task_completions').select('task_id').eq('user_id', viewer.id)]) : [null, null];
  const tasks = c.tasks.sort((a: any, b: any) => a.position - b.position), mine = new Set(done?.data?.map((d) => d.task_id)), n = tasks.filter((t: any) => mine.has(t.id)).length, need = c.tasks_required ?? tasks.length, today = new Date().toISOString().slice(0, 10), open = c.starts_on <= today && c.ends_on >= today, complete = part?.data?.completed_at;
  return <div className="wrap max-w-4xl py-12"><div className="grid items-center gap-8 sm:grid-cols-[auto_1fr]"><Patch src={c.art_path} name={c.name} size={230} className="mx-auto" /><div><h1>{c.name}</h1><p className="mt-2 text-[1.2rem]">{c.tagline}</p><p className="mt-2">{c.description}</p><p className="mt-2 text-soft">{date(c.starts_on)} to {date(c.ends_on)}</p></div></div>
    <section className="card mt-10 p-6"><h2>{complete ? 'You finished this challenge' : open ? 'Your activities' : c.starts_on > today ? 'What is coming' : 'This challenge has ended'}</h2>{viewer && <div className="mt-3"><Progress value={n} max={need} /><p className="mt-1 text-soft">{n} of {need} complete</p></div>}
      <ul className="mt-4 divide-y divide-linen">{tasks.map((t: any) => <li key={t.id} className="flex items-center gap-4 py-3">{t.badge ? <Patch src={t.badge.art_path} name={t.badge.name} size={56} /> : <span className="h-14 w-14" />}<div className="grow"><h3 className="text-[1.15rem]">{t.title}</h3>{t.badge && <Link className="link" href={`/badges/${t.badge.slug}`}>{t.badge.name} badge</Link>}</div>{viewer && open && !complete ? <ActionButton action={toggleChallengeTask} fields={{ task: t.id }} label={mine.has(t.id) ? `Mark ${t.title} not done` : `Mark ${t.title} done`}>{mine.has(t.id) ? <><CircleCheckBig size={18} className="text-forest" aria-hidden />Done</> : <><Circle size={18} aria-hidden />Mark done</>}</ActionButton> : mine.has(t.id) && <CircleCheckBig className="text-forest" aria-label="Done" />}</li>)}</ul>
      {!viewer && <Link href={`/login?next=/challenges/${slug}`} className="btn btn-primary mt-4">Log in to take part</Link>}{complete && <Link href="/collection" className="btn btn-primary mt-4">See your award</Link>}{viewer && <a className="btn btn-quiet ml-2 mt-4" href={`/api/pdf/challenge/${c.id}`}>Download the booklet</a>}</section></div>;
}

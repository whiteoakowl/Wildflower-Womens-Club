import { notFound } from 'next/navigation';
import Link from 'next/link';
import { db } from '@/lib/supabase/server';
import { getViewer } from '@/lib/auth';
import { Patch, Text } from '@/components/ui';
import { ActionButton } from '@/components/ui/forms';
import { ReportForm } from '@/components/report-form';
import { blockMember } from '@/lib/actions/member';
import { cap, date, plural, publicUrl } from '@/lib/format';
export const metadata = { title: 'Wildflower profile', robots: { index: false } };
export default async function Member({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; if (!/^[0-9a-f-]{36}$/.test(id)) notFound(); const s = await db(), v = await getViewer();
  const { data: m } = await s.from('member_directory').select('*').eq('id', id).maybeSingle(); if (!m) notFound();
  const [{ data: badges }, { data: awards }] = await Promise.all([s.from('earned_badges').select('id, badge_name, earned_at, is_challenge, badge:badges(slug, art_path)').eq('user_id', id).order('earned_at', { ascending: false }), s.from('earned_awards').select('id, award_name, award:awards(art_path)').eq('user_id', id).eq('status', 'issued')]);
  return <div className="wrap max-w-5xl py-10"><header className="flex flex-wrap items-center gap-6">{m.avatar_path ? <img src={publicUrl('avatars', m.avatar_path)} alt="" className="h-28 w-28 rounded-full object-cover" /> : <span className="grid h-28 w-28 place-items-center rounded-full bg-lavender font-display text-5xl font-bold text-plum-dark">{m.display_name[0]}</span>}<div><h1>{m.display_name}</h1><p className="text-soft">Wildflower since {date(m.member_since, { month: 'long', year: 'numeric' })}{m.city && `, ${m.city}`}{m.state_code && `, ${m.state_code}`}</p></div></header>
    {!m.profile_visible ? <p className="mt-8">This member keeps a private profile.</p> : <>{m.bio && <Text className="mt-6 max-w-2xl text-[1.12rem]">{m.bio}</Text>}{!!m.interests?.length && <ul className="mt-4 flex flex-wrap gap-2">{m.interests.map((i: string) => <li key={i} className="pill">{cap(i)}</li>)}</ul>}
      {!!awards?.length && <section className="mt-10"><h2 className="mb-4">Awards</h2><ul className="flex flex-wrap gap-5">{awards.map((a: any) => <li key={a.id} className="w-28 text-center font-bold leading-tight"><Patch src={a.award?.art_path} name={a.award_name} size={112} />{a.award_name}</li>)}</ul></section>}
      {!!badges?.length && <section className="mt-10"><h2 className="mb-4">{[[badges.filter((b) => !b.is_challenge).length, 'badge'], [badges.filter((b) => b.is_challenge).length, 'challenge']].filter(([n]) => n).map(([n, w]) => plural(n as number, w as string)).join(' and ')}</h2><ul className="grid grid-cols-3 gap-4 sm:grid-cols-5 lg:grid-cols-6">{badges.map((b: any) => <li key={b.id} className="text-center"><Link href={`/badges/${b.badge?.slug}`} className="grid justify-items-center font-bold leading-tight hover:text-plum"><Patch src={b.badge?.art_path} name={b.badge_name} size={120} />{b.badge_name}</Link></li>)}</ul></section>}</>}
    {v && v.id !== id && <div className="mt-12 flex flex-wrap gap-3 border-t border-line pt-5"><ActionButton action={blockMember} fields={{ member: id }} confirm={`Block ${m.display_name}? You will not see each other's posts.`}>Block this member</ActionButton><ReportForm target="member_id" id={id} /></div>}</div>;
}

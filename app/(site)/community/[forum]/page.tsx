import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Lock, MessageSquare, Pin } from 'lucide-react';
import { db } from '@/lib/supabase/server';
import { requireViewer } from '@/lib/auth';
import { AutoForm } from '@/components/auto-form';
import { Person, directory } from '@/components/person';
import { Empty, Locked, PageHeader, Pager, Select } from '@/components/ui';
import { ago, cap, plural } from '@/lib/format';
export const metadata = { title: 'Forum' };
export default async function Forum({ params, searchParams }: { params: Promise<{ forum: string }>; searchParams: Promise<Record<string, string>> }) {
  const { forum } = await params, q = await searchParams, v = await requireViewer(`/community/${forum}`), s = await db(), page = Math.max(1, +q.page || 1);
  const { data: f } = await s.from('forums').select('*, badge:badges(slug, name, art_path)').eq('slug', forum).maybeSingle(); if (!f) notFound();
  if (!v.can('forums')) return <div className="wrap max-w-4xl py-10"><PageHeader title={f.name}>{f.description}</PageHeader><Locked title="This forum is for members"><p>Membership opens every badge forum and the Lounge.</p></Locked></div>;
  let query = s.from('forum_posts').select('*', { count: 'exact' }).eq('forum_id', f.id).eq('status', 'visible').order('is_pinned', { ascending: false });
  if (['discussion', 'question', 'project', 'tip'].includes(q.kind)) query = query.eq('kind', q.kind); if (q.q) query = query.textSearch('search', q.q.slice(0, 80), { type: 'websearch', config: 'english' });
  query = q.sort === 'new' ? query.order('created_at', { ascending: false }) : q.sort === 'loved' ? query.order('reaction_count', { ascending: false }).order('created_at', { ascending: false }) : query.order('last_activity_at', { ascending: false });
  const { data: posts, count } = await query.range((page - 1) * 20, page * 20 - 1), dir = await directory(s, (posts ?? []).map((p) => p.author_id));
  return <div className="wrap max-w-5xl py-10"><Link href="/community" className="link">Community</Link><PageHeader title={f.name} actions={f.status === 'open' || v.isStaff ? <Link href={`/community/${forum}/new`} className="btn btn-primary">Start a post</Link> : <span className="pill"><Lock size={14} aria-hidden />Closed to new posts</span>}>{f.description} {f.badge && <Link className="link" href={`/badges/${f.badge.slug}`}>Badge details</Link>}</PageHeader>
    <AutoForm className="mb-5 flex flex-wrap gap-2"><input type="search" name="q" className="input max-w-60" defaultValue={q.q} placeholder="Search this forum" aria-label="Search this forum" /><Select name="kind" label="Type" className="input w-auto" value={q.kind} placeholder="All posts" options={[['discussion', 'Discussions'], ['question', 'Questions'], ['project', 'Finished projects'], ['tip', 'Tips']]} /><Select name="sort" label="Sort" className="input w-auto" value={q.sort ?? 'active'} options={[['active', 'Recently active'], ['new', 'Newest'], ['loved', 'Most appreciated']]} /></AutoForm>
    {!posts?.length ? <Empty title="Nothing here yet" art={f.badge?.art_path ?? undefined} action={f.status === 'open' ? <Link href={`/community/${forum}/new`} className="btn btn-primary">Write the first post</Link> : undefined}>Every good conversation has a first line.</Empty> : <ul className="card divide-y divide-linen">{posts.map((p) => <li key={p.id} className="p-4 sm:px-6"><div className="flex items-start gap-4"><div className="grow"><h2 className="text-[1.25rem]">{p.is_pinned && <Pin size={16} className="mr-1.5 inline text-plum" aria-label="Pinned" />}<Link href={`/community/post/${p.id}`} className="hover:text-plum">{p.title}</Link> {p.kind !== 'discussion' && <span className="pill font-sans">{cap(p.kind)}</span>}</h2><p className="line-clamp-2">{p.body}</p><p className="mt-2 flex flex-wrap items-center gap-2 text-soft"><Person id={p.author_id} dir={dir} size={28} />{ago(p.last_activity_at)}{p.reaction_count > 0 && <span>{plural(p.reaction_count, 'reaction')}</span>}</p></div><span className="flex items-center gap-1 text-soft" aria-label={plural(p.comment_count, 'reply', 'replies')}><MessageSquare size={18} aria-hidden />{p.comment_count}</span></div></li>)}</ul>}
    <Pager page={page} total={count ?? 0} size={20} href={(n) => `?${new URLSearchParams({ ...q, page: String(n) })}`} /></div>;
}

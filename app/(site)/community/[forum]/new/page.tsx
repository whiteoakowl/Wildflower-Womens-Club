import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { db } from '@/lib/supabase/server';
import { requireViewer } from '@/lib/auth';
import { Field, PageHeader, Select } from '@/components/ui';
import { ActionForm, Submit } from '@/components/ui/forms';
import { Uploader } from '@/components/uploader';
import { createPost } from '@/lib/actions/community';
export const metadata = { title: 'New post' };
export default async function New({ params }: { params: Promise<{ forum: string }> }) {
  const { forum } = await params, v = await requireViewer(`/community/${forum}/new`), { data: f } = await (await db()).from('forums').select('id, name, status').eq('slug', forum).maybeSingle(); if (!f) notFound(); if (!v.can('forums') || (f.status !== 'open' && !v.isStaff)) redirect(`/community/${forum}`);
  return <div className="wrap max-w-3xl py-10"><Link className="link" href={`/community/${forum}`}>{f.name}</Link><PageHeader title="Start a post" /><ActionForm action={createPost} className="card grid gap-5 p-5 sm:p-7"><input type="hidden" name="forum" value={f.id} /><Field label="What kind of post?"><Select name="kind" value="discussion" options={[['discussion', 'Discussion'], ['question', 'Question'], ['project', 'Finished project'], ['tip', 'Tip or idea']]} /></Field><Field label="Title"><input name="title" className="input" minLength={3} maxLength={160} required /></Field><Field label="Message"><textarea name="body" className="input min-h-52" maxLength={12000} required /></Field><Uploader bucket="forum-photos" folder={v.id} name="photos" max={6} /><p className="text-soft">Please do not share addresses, phone numbers, or photos of people who have not agreed. <Link className="link" href="/guidelines">Community guidelines</Link></p><Submit className="btn btn-primary w-fit" pendingText="Posting">Post</Submit></ActionForm></div>;
}

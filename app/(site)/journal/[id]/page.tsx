import Link from 'next/link';
import { notFound } from 'next/navigation';
import { db } from '@/lib/supabase/server';
import { requireViewer } from '@/lib/auth';
import { signMany } from '@/lib/storage';
import { CheckField, Field, Select } from '@/components/ui';
import { ActionButton, ActionForm, Submit } from '@/components/ui/forms';
import { Uploader } from '@/components/uploader';
import { deleteJournal, saveJournal } from '@/lib/actions/member';
export const metadata = { title: 'Journal entry' };
export default async function Entry({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string>> }) {
  const { id } = await params, q = await searchParams, v = await requireViewer('/journal'), s = await db(), fresh = id === 'new';
  const [{ data: e }, { data: books }, { data: prog }] = await Promise.all([fresh ? { data: null } : s.from('journal_entries').select('*').eq('id', id).eq('user_id', v.id).maybeSingle(), s.from('journals').select('id, title').eq('user_id', v.id).order('created_at'), s.from('badge_progress').select('badge:badges(id, name)').eq('user_id', v.id)]);
  if (!fresh && !e) notFound(); const urls = await signMany('member-uploads', e?.photo_paths ?? []);
  return <div className="wrap max-w-3xl py-10"><Link href="/journal" className="link">Journal</Link><h1 className="mb-6 mt-1">{fresh ? 'New entry' : 'Edit entry'}</h1>
    <ActionForm action={saveJournal} className="card grid gap-5 p-5 sm:p-7">{e && <input type="hidden" name="id" value={e.id} />}<Field label="Title"><input name="title" className="input" defaultValue={e?.title} maxLength={160} required /></Field><div className="grid gap-4 sm:grid-cols-3"><Field label="Date"><input type="date" name="entry_date" className="input" defaultValue={e?.entry_date ?? new Date().toISOString().slice(0, 10)} required /></Field><Field label="Journal"><Select name="journal" value={e?.journal_id ?? q.journal ?? books?.[0]?.id} options={(books ?? []).map((b) => [b.id, b.title])} /></Field><Field label="About a badge"><Select name="badge" value={e?.badge_id ?? q.badge} placeholder="None" options={(prog ?? []).filter((p: any) => p.badge).map((p: any) => [p.badge.id, p.badge.name])} /></Field></div>
      <Field label="Your entry"><textarea name="body" className="input ruled min-h-96 !leading-8" defaultValue={e?.body} maxLength={20000} /></Field><Uploader bucket="member-uploads" folder={v.id} name="photos" max={8} initial={(e?.photo_paths ?? []).map((p: string) => ({ path: p, name: 'photo', type: 'image/jpeg', preview: urls[p] }))} /><CheckField name="include_in_book" label="Include this entry in my Badge Book" defaultChecked={e?.include_in_book} /><Submit className="btn btn-primary w-fit">Save entry</Submit></ActionForm>
    {e && <div className="mt-5"><ActionButton action={deleteJournal} fields={{ id: e.id }} confirm="Delete this entry for good?" className="btn btn-danger btn-sm">Delete entry</ActionButton></div>}</div>;
}

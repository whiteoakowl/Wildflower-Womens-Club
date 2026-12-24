import Link from 'next/link';
import { db } from '@/lib/supabase/server';
import { requireAdmin } from '@/lib/auth';
import { AutoForm } from '@/components/auto-form';
import { PageHeader, Patch, Status } from '@/components/ui';
export const metadata = { title: 'Guidebooks' };
export default async function Guides({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  await requireAdmin(); const q = await searchParams; let s = (await db()).from('badges').select('id, name, art_path, guide:badge_guides!inner(id, status, version, access_level)').order('name').limit(1000); if (q.q) s = s.ilike('name', `%${q.q.replace(/[%_\\]/g, '')}%`); if (q.status) s = s.eq('guide.status', q.status); const { data } = await s;
  return <><PageHeader title="Guidebooks">Every badge has one guidebook. The website and the printable PDF are both made from it.</PageHeader><AutoForm className="mb-4 flex gap-2"><input name="q" type="search" className="input max-w-64" defaultValue={q.q} placeholder="Search by badge" aria-label="Search" /><select name="status" className="input w-auto" defaultValue={q.status ?? ''} aria-label="Status"><option value="">Any status</option><option value="published">Published</option><option value="draft">Draft</option></select></AutoForm><ul className="grid gap-2 sm:grid-cols-2">{data?.map((b: any) => { const g = Array.isArray(b.guide) ? b.guide[0] : b.guide; return <li key={b.id}><Link href={`/admin/guides/${g.id}`} className="card flex items-center gap-3 p-3 hover:border-plum"><Patch src={b.art_path} name="" size={52} /><span className="grow"><strong>{b.name}</strong><br /><span className="text-soft">Version {g.version}{g.access_level === 'free' && ', free to everyone'}</span></span><Status value={g.status} /></Link></li>; })}</ul></>;
}

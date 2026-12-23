import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Cell, people } from '@/components/admin';
import { AutoForm } from '@/components/auto-form';
import { Empty, PageHeader, Pager } from '@/components/ui';
import { resource } from '@/lib/admin/resources';
import { requireAdmin } from '@/lib/auth';
import { cap } from '@/lib/format';
import { db } from '@/lib/supabase/server';
export async function generateMetadata({ params }: { params: Promise<{ resource: string }> }) { return { title: resource((await params).resource)?.title }; }
export default async function List({ params, searchParams }: { params: Promise<{ resource: string }>; searchParams: Promise<Record<string, string>> }) {
  await requireAdmin(); const r = resource((await params).resource), q = await searchParams, page = Math.max(1, +q.page || 1); if (!r || r.hidden) notFound();
  const status = r.fields.find((f) => f.name === 'status'); let s = (await db()).from(r.table).select(r.select ?? '*', { count: 'exact' }); r.order.forEach(([k, a]) => { s = s.order(k, { ascending: a }); }); Object.entries(r.where ?? {}).forEach(([k, v]) => { s = s.eq(k, v); }); if (q.q && r.search) s = s.ilike(r.search, `%${q.q.replace(/[%_\\]/g, '')}%`); if (status?.options?.some(([k]) => k === q.status)) s = s.eq('status', q.status); const { data, count } = await s.range((page - 1) * 50, page * 50 - 1);
  return <><PageHeader title={r.title} actions={r.create !== false && <Link href={`/admin/${r.slug}/new`} className="btn btn-primary">New {r.one}</Link>}>{r.intro}</PageHeader>{r.search && <AutoForm className="mb-4 flex flex-wrap gap-2"><input type="search" name="q" defaultValue={q.q} className="input max-w-64" placeholder="Search by name" aria-label="Search" />{status && <select name="status" defaultValue={q.status ?? ''} className="input w-auto" aria-label="Status"><option value="">Any status</option>{status.options!.map(([k]) => <option key={k} value={k}>{cap(k)}</option>)}</select>}<button className="btn btn-quiet">Search</button></AutoForm>}
    {!data?.length ? <Empty title={`No ${r.title.toLowerCase()} here yet`} /> : <div className="card overflow-x-auto"><table className="table"><thead><tr>{r.columns.map(([k, l]) => <th key={k}>{l || <span className="sr-only">Picture</span>}</th>)}<th><span className="sr-only">Edit</span></th></tr></thead><tbody>{(data as any[]).map(people).map((row) => <tr key={row[r.pk ?? 'id']}>{r.columns.map((c) => <td key={c[0]}><Cell row={row} col={c} /></td>)}<td className="text-right"><Link className="link" href={`/admin/${r.slug}/${encodeURIComponent(row[r.pk ?? 'id'])}`} aria-label={`Edit ${row[r.label]}`}>Edit</Link></td></tr>)}</tbody></table></div>}<Pager page={page} total={count ?? 0} size={50} href={(n) => `?${new URLSearchParams({ ...q, page: String(n) })}`} /></>;
}

import Link from 'next/link';
import { db } from '@/lib/supabase/server';
import { requireStaff } from '@/lib/auth';
import { Field, PageHeader, Pager, Status } from '@/components/ui';
import { ActionForm, Submit } from '@/components/ui/forms';
import { findByEmail } from '@/lib/actions/admin';
import { date } from '@/lib/format';
export const metadata = { title: 'Members' };
export default async function Members({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const v = await requireStaff(), q = await searchParams, page = Math.max(1, +q.page || 1), s = await db(); let m = s.from('profiles').select('id, display_name, city, state_code, created_at, suspended_until', { count: 'exact' }).order('created_at', { ascending: false }); if (q.q) m = m.ilike('display_name', `%${q.q.replace(/[%_\\]/g, '')}%`); if (q.suspended) m = m.gt('suspended_until', new Date().toISOString());
  const { data, count } = await m.range((page - 1) * 50, page * 50 - 1), { data: subs } = v.isAdmin && data?.length ? await s.from('subscriptions').select('user_id, status, plan:membership_plans(name)').in('user_id', data.map((x) => x.id)).in('status', ['active', 'trialing', 'past_due']) : { data: [] as any[] };
  return <><PageHeader title="Members" /><div className="mb-5 flex flex-wrap items-end gap-6"><form className="flex items-end gap-2"><Field label="Search by name"><input name="q" type="search" className="input" defaultValue={q.q} /></Field><button className="btn btn-quiet">Search</button></form>{v.isAdmin && <ActionForm action={findByEmail} className="flex flex-wrap items-end gap-2"><Field label="Find by email"><input name="email" type="email" className="input" required /></Field><Submit className="btn btn-quiet">Find</Submit></ActionForm>}<Link className="link pb-2.5" href="?suspended=1">Suspended members</Link></div>
    <div className="card overflow-x-auto"><table className="table"><thead><tr><th>Name</th><th>Location</th><th>Joined</th>{v.isAdmin && <th>Membership</th>}</tr></thead><tbody>{data?.map((x) => { const sub: any = subs?.find((y) => y.user_id === x.id); return <tr key={x.id}><td><Link className="link" href={`/admin/members/${x.id}`}>{x.display_name}</Link> {x.suspended_until && x.suspended_until > new Date().toISOString() && <Status value="revoked" />}</td><td>{[x.city, x.state_code].filter(Boolean).join(', ')}</td><td>{date(x.created_at)}</td>{v.isAdmin && <td>{sub ? <>{sub.plan?.name} {sub.status !== 'active' && <Status value={sub.status} />}</> : 'Free'}</td>}</tr>; })}</tbody></table></div><Pager page={page} total={count ?? 0} size={50} href={(n) => `?${new URLSearchParams({ ...q, page: String(n) })}`} /></>;
}

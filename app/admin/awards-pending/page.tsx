import Link from 'next/link';
import { db } from '@/lib/supabase/server';
import { requireAdmin } from '@/lib/auth';
import { Empty, PageHeader, Patch } from '@/components/ui';
import { ActionForm, Submit } from '@/components/ui/forms';
import { decideAward } from '@/lib/actions/admin';
export const metadata = { title: 'Awards to approve' };
export default async function Pending() { await requireAdmin(); const { data } = await (await db()).from('earned_awards').select('*, award:awards(art_path), member:profiles!earned_awards_user_id_fkey(display_name)').eq('status', 'pending').order('earned_at'); return <><PageHeader title="Awards to approve">Members appear here when they meet the rules for an award that is not issued automatically.</PageHeader>{!data?.length ? <Empty title="Nothing to approve" /> : <ul className="grid gap-3">{data.map((a: any) => <li key={a.id} className="card flex flex-wrap items-center gap-4 p-4"><Patch src={a.award?.art_path} name={a.award_name} size={64} /><p className="grow"><strong>{a.award_name}</strong><br /><Link className="link" href={`/admin/members/${a.user_id}`}>{a.member?.display_name}</Link></p><ActionForm action={decideAward} className="flex flex-wrap gap-2"><input type="hidden" name="user" value={a.user_id} /><input type="hidden" name="award" value={a.award_id} /><Submit name="issue" value="yes" className="btn btn-forest btn-sm">Issue</Submit><Submit name="issue" value="no" className="btn btn-quiet btn-sm">Decline</Submit></ActionForm></li>)}</ul>}</>; }

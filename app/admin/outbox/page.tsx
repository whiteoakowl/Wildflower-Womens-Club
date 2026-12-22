import { db } from '@/lib/supabase/server';
import { requireAdmin } from '@/lib/auth';
import { emailReady } from '@/lib/email';
import { Empty, PageHeader, Status } from '@/components/ui';
import { ago, cap } from '@/lib/format';
export const metadata = { title: 'Email log' };
export default async function Outbox() { await requireAdmin(); const { data } = await (await db()).from('email_outbox').select('*, member:profiles(display_name)').order('created_at', { ascending: false }).limit(200); return <><PageHeader title="Email log" />{!emailReady() && <p className="mb-5 rounded-[10px] bg-butter px-4 py-3">No email provider is connected. Nothing below has been sent, and queued messages expire after two days.</p>}{!data?.length ? <Empty title="No messages yet" /> : <div className="card overflow-x-auto"><table className="table"><thead><tr><th>Message</th><th>To</th><th>Queued</th><th>Status</th><th>Detail</th></tr></thead><tbody>{data.map((m: any) => <tr key={m.id}><td>{cap(m.template_key)}</td><td>{m.member?.display_name}</td><td>{ago(m.created_at)}</td><td><Status value={m.status} /></td><td>{m.error}</td></tr>)}</tbody></table></div>}</>; }

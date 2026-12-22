import { db } from '@/lib/supabase/server';
import { requireAdmin } from '@/lib/auth';
import { Empty, PageHeader, Status, Text } from '@/components/ui';
import { ActionButton } from '@/components/ui/forms';
import { closeMessage } from '@/lib/actions/admin';
import { ago, cap } from '@/lib/format';
export const metadata = { title: 'Contact messages' };
export default async function Messages() { await requireAdmin(); const { data } = await (await db()).from('contact_messages').select('*').order('status', { ascending: false }).order('created_at', { ascending: false }).limit(200); return <><PageHeader title="Contact messages">Reply from your own email, then close the message here.</PageHeader>{!data?.length ? <Empty title="No messages" /> : <ul className="grid gap-4">{data.map((m) => <li key={m.id} className="card p-5"><div className="flex justify-between gap-3"><p><strong>{m.name}</strong>, <a className="link" href={`mailto:${m.email}`}>{m.email}</a><br /><span className="text-soft">{cap(m.topic)}, {ago(m.created_at)}</span></p><Status value={m.status} /></div><Text className="my-3">{m.message}</Text><ActionButton action={closeMessage} fields={{ id: m.id, status: m.status === 'open' ? 'closed' : 'open' }}>{m.status === 'open' ? 'Close' : 'Reopen'}</ActionButton></li>)}</ul>}</>; }

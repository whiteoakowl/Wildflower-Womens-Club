import Link from 'next/link';
import { db } from '@/lib/supabase/server';
import { requireViewer } from '@/lib/auth';
import { Empty, PageHeader } from '@/components/ui';
import { ActionButton } from '@/components/ui/forms';
import { clearRead, markRead } from '@/lib/actions/member';
import { ago } from '@/lib/format';
export const metadata = { title: 'Notifications' };
export default async function Notifications() {
  const v = await requireViewer('/notifications'); const { data } = await (await db()).from('notifications').select('*').eq('user_id', v.id).order('created_at', { ascending: false }).limit(100);
  return <div className="wrap max-w-3xl py-10"><PageHeader title="Notifications" actions={data?.length ? <>{v.unread > 0 && <ActionButton action={markRead}>Mark all as read</ActionButton>}<ActionButton action={clearRead} confirm="Clear everything you have already read?">Clear read</ActionButton></> : undefined}><Link href="/account/notifications" className="link">Choose what you hear about</Link></PageHeader>
    {!data?.length ? <Empty title="All quiet">News about your badges, replies, and meetups will appear here.</Empty> : <ul className="card divide-y divide-linen">{data.map((n) => <li key={n.id} className={n.read_at ? '' : 'bg-lavender/50'}><ActionButton action={markRead} fields={{ id: n.id, link: n.link ?? '' }} className="block w-full p-4 text-left hover:bg-linen"><span className="flex justify-between gap-4"><strong>{n.title}</strong><span className="whitespace-nowrap text-soft">{ago(n.created_at)}</span></span>{n.body && <span className="mt-0.5 block whitespace-pre-line">{n.body}</span>}</ActionButton></li>)}</ul>}</div>;
}

import { db } from '@/lib/supabase/server';
import { requireViewer } from '@/lib/auth';
import { AccountTabs } from '@/components/account-tabs';
import { PageHeader } from '@/components/ui';
import { ActionForm, Submit } from '@/components/ui/forms';
import { NOTIFY_KINDS } from '@/lib/member-options';
import { updateNotify } from '@/lib/actions/member';
export const metadata = { title: 'Notification settings' };
export default async function Page() {
  const v = await requireViewer('/account/notifications'); const { data } = await (await db()).from('user_preferences').select('notify').eq('user_id', v.id).single(); const n = data?.notify ?? {};
  return <div className="wrap max-w-4xl py-10"><PageHeader title="Your account" /><AccountTabs current="/account/notifications" /><section className="card p-5 sm:p-7"><h2>Tell me when</h2><p className="mt-1">We always send messages about payments, orders, and account security.</p><ActionForm action={updateNotify} className="mt-4 grid gap-5"><table className="table"><thead><tr><th>Event</th><th>On site</th><th>Email</th></tr></thead><tbody>{NOTIFY_KINDS.map(([k, l]) => <tr key={k}><td>{l}</td>{(['app', 'email'] as const).map((c) => <td key={c}><input type="checkbox" name={`${c}_${k}`} defaultChecked={n[k]?.[c] ?? true} className="check" aria-label={`${l}, ${c === 'app' ? 'on site' : 'by email'}`} /></td>)}</tr>)}</tbody></table><Submit className="btn btn-primary w-fit">Save choices</Submit></ActionForm></section></div>;
}

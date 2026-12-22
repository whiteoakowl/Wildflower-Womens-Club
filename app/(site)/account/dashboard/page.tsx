import { db } from '@/lib/supabase/server';
import { requireViewer } from '@/lib/auth';
import { AccountTabs } from '@/components/account-tabs';
import { CheckField, PageHeader } from '@/components/ui';
import { ActionForm, Submit } from '@/components/ui/forms';
import { DASHBOARD_CARDS } from '@/lib/member-options';
import { updateDashboard } from '@/lib/actions/member';
export const metadata = { title: 'Dashboard settings' };
export default async function Page() {
  const v = await requireViewer('/account/dashboard'); const { data } = await (await db()).from('user_preferences').select('dashboard').eq('user_id', v.id).single(), hidden: string[] = data?.dashboard?.hidden ?? [];
  return <div className="wrap max-w-4xl py-10"><PageHeader title="Your account" /><AccountTabs current="/account/dashboard" /><section className="card p-5 sm:p-7"><h2>Show on my dashboard</h2><ActionForm action={updateDashboard} className="mt-4 grid gap-3">{DASHBOARD_CARDS.map(([k, l]) => <CheckField key={k} name="show" value={k} label={l} defaultChecked={!hidden.includes(k)} />)}<Submit className="btn btn-primary mt-2 w-fit">Save dashboard</Submit></ActionForm></section></div>;
}

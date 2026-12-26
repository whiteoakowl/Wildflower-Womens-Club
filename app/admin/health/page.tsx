import Link from 'next/link';
import { requireAdmin } from '@/lib/auth';
import { listBackups } from '@/lib/backup';
import { emailReady } from '@/lib/email';
import { serviceDb } from '@/lib/supabase/admin';
import { Empty, PageHeader } from '@/components/ui';
import { ActionButton } from '@/components/ui/forms';
import { backUpNow, clearError } from '@/lib/actions/admin';
import { ago, date } from '@/lib/format';
export const metadata = { title: 'Site health' };
export const maxDuration = 60;
const size = (n: number) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
export default async function Health() {
  await requireAdmin(); const db = serviceDb(), count = { count: 'exact' as const, head: true };
  const [errors, stripe, mail, backups] = await Promise.all([db.from('site_errors').select('*').is('resolved_at', null).order('last_at', { ascending: false }).limit(50), db.from('stripe_events').select('id', count).eq('status', 'failed'), db.from('email_outbox').select('id', count).eq('status', 'failed'), listBackups()]);
  const last = backups[0], late = !last || Date.now() - Date.parse(last.at) > 36 * 36e5;
  const rows: [boolean, string][] = [[!late, last ? `Last backup ${ago(last.at)}.` : 'No backup has been made yet.'], [!stripe.count, stripe.count ? `${stripe.count} payment messages from Stripe could not be processed. Stripe tries again for three days. You can also resend them from its webhook page.` : 'No payment messages have failed.'], [emailReady() && !mail.count, !emailReady() ? 'No email provider is connected.' : mail.count ? `${mail.count} emails have failed. The reasons are in the email log.` : 'No emails have failed.']];
  return <><PageHeader title="Site health" actions={<Link href="/site-check" className="btn btn-quiet btn-sm">Check connections</Link>}>Problems, payments, email, and backups in one place.</PageHeader>
    <section className="card p-5"><ul className="grid gap-2">{rows.map(([ok, say]) => <li key={say} className="flex gap-3"><span className={`w-28 flex-none font-bold ${ok ? 'text-forest' : 'text-[#9b2c2c]'}`}>{ok ? 'Good' : 'Needs a look'}</span><span>{say}</span></li>)}</ul></section>
    <section className="mt-6"><h2>Problems on the site</h2>{!errors.data?.length ? <Empty title="No problems recorded" /> : <ul className="mt-3 grid gap-3">{errors.data.map((e) => <li key={e.id} className="card p-4"><p className="font-bold break-words">{e.message}</p><p className="text-soft break-words">{e.place}</p><p className="mt-1 text-soft">{e.times === 1 ? 'Once' : `${e.times} times`}, last {ago(e.last_at)}</p><div className="mt-2"><ActionButton action={clearError} fields={{ id: e.id }}>Mark as fixed</ActionButton></div></li>)}</ul>}</section>
    <section className="card mt-6 p-5"><h2>Backups</h2><p className="mt-2">Every day the site copies its database to private storage, and keeps the last 14 copies. Once a month, download one and keep it somewhere safe outside this site. It holds member details, so keep it private. Photos and passwords are not included.</p><div className="mt-3"><ActionButton action={backUpNow} className="btn btn-primary btn-sm">Back up now</ActionButton></div>
      {backups.length > 0 && <ul className="mt-4 divide-y divide-linen">{backups.map((b) => <li key={b.name} className="flex flex-wrap items-center justify-between gap-2 py-2"><span>{date(b.at, { month: "long", day: "numeric", hour: "numeric", minute: "2-digit" })} <span className="text-soft">{size(b.size)}</span></span><a className="link" href={`/api/backup/${b.name}`}>Download</a></li>)}</ul>}</section></>;
}

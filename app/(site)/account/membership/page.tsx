import Link from 'next/link';
import { db } from '@/lib/supabase/server';
import { requireViewer } from '@/lib/auth';
import { AccountTabs } from '@/components/account-tabs';
import { PageHeader, Status } from '@/components/ui';
import { ActionButton } from '@/components/ui/forms';
import { Refresh } from '@/components/refresh';
import { stripeReady } from '@/lib/stripe';
import { date, money } from '@/lib/format';
import { openBillingPortal, setCancellation } from '@/lib/actions/billing';
export const metadata = { title: 'Membership' };
export default async function Membership({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const v = await requireViewer('/account/membership'), q = await searchParams, sub = v.subscription, { data: pays } = await (await db()).from('membership_payments').select('*').eq('user_id', v.id).order('created_at', { ascending: false }).limit(50);
  return <div className="wrap max-w-4xl py-10"><PageHeader title="Your account" /><AccountTabs current="/account/membership" />
    {q.welcome && (sub ? <p role="status" className="mb-5 rounded-[10px] bg-sage px-4 py-3">Your membership is active. <Link className="link" href="/badges">Find your next adventure</Link></p> : <p role="status" className="mb-5 rounded-[10px] bg-butter px-4 py-3">Thank you. We are waiting for our payment provider to confirm, which usually takes a few seconds.<Refresh /></p>)}{q.changed && <p role="status" className="mb-5 rounded-[10px] bg-sage px-4 py-3">Your plan change has been sent. It appears here once the payment is confirmed.<Refresh /></p>}
    <section className="card p-5 sm:p-7"><div className="flex flex-wrap items-start justify-between gap-4"><div><h2>{v.plan?.name ?? 'Free account'}</h2>{sub ? <p className="mt-1">{money(sub.plan?.price_cents, sub.plan?.currency)} per {sub.plan?.billing_interval}. {sub.cancel_at_period_end ? 'Ends' : 'Renews'} {date(sub.current_period_end)}.</p> : <p className="mt-1">You are on the free plan.</p>}</div>{sub && <Status value={sub.cancel_at_period_end ? 'canceled' : sub.status} />}</div>
      {sub?.status === 'past_due' && <p className="mt-4 rounded-[10px] bg-rose px-4 py-3">Your last payment did not go through. Update your payment method to keep your benefits.</p>}
      <div className="mt-5 flex flex-wrap gap-2"><Link href="/membership" className="btn btn-primary">{sub ? 'Change plan' : 'See membership options'}</Link>{v.profile.stripe_customer_id && stripeReady() && <ActionButton action={openBillingPortal} className="btn btn-quiet">Payment methods and invoices</ActionButton>}{sub && (sub.cancel_at_period_end ? <ActionButton action={setCancellation} fields={{ cancel: 'no' }} className="btn btn-forest">Keep my membership</ActionButton> : <ActionButton action={setCancellation} fields={{ cancel: 'yes' }} className="btn btn-danger" confirm="End your membership after the current period? Your earned badges stay yours.">Cancel membership</ActionButton>)}</div>
      <p className="mt-5 text-soft">Your badges, awards, certificates, and journal are yours whether or not you have a paid membership.</p></section>
    <section className="mt-8"><h2 className="mb-3">Membership payments</h2>{!pays?.length ? <p>No payments yet.</p> : <div className="card overflow-x-auto"><table className="table"><thead><tr><th>Date</th><th>Amount</th><th>Status</th><th>Receipt</th></tr></thead><tbody>{pays.map((p) => <tr key={p.id}><td>{date(p.created_at)}</td><td>{money(p.amount_cents, p.currency)}</td><td><Status value={p.status} /></td><td>{p.hosted_invoice_url && <a className="link" href={p.hosted_invoice_url} target="_blank" rel="noopener noreferrer">View invoice</a>}</td></tr>)}</tbody></table></div>}</section></div>;
}

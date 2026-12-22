import 'server-only';
import Stripe from 'stripe';
import { UserError } from '@/lib/action';
import { serviceDb } from '@/lib/supabase/admin';
import type { Viewer } from '@/lib/auth';

export const stripeReady = () => Boolean(process.env.STRIPE_SECRET_KEY);
let client: Stripe | null = null;
export function stripe() {
  if (!process.env.STRIPE_SECRET_KEY) throw new UserError('Payments are not switched on yet. Please check back soon.');
  // STRIPE_API_URL points the automated tests at a local stand-in. Leave it unset everywhere else.
  const test = process.env.STRIPE_API_URL ? new URL(process.env.STRIPE_API_URL) : null;
  return (client ??= new Stripe(process.env.STRIPE_SECRET_KEY, { appInfo: { name: 'wildflower-womens-club' }, maxNetworkRetries: 2, ...(test ? { host: test.hostname, port: Number(test.port), protocol: 'http' as const } : {}) }));
}
/** Runs a Stripe call and turns its failures into something a member can act on. */
export async function pay<T>(fn: () => Promise<T>): Promise<T> {
  try { return await fn(); } catch (e) {
    if (e instanceof Stripe.errors.StripeError) { console.error('Stripe error', e.type, e.code, e.message); throw new UserError(e.type === 'StripeCardError' ? e.message : 'We could not reach our payment provider. Nothing was charged. Please try again.'); }
    throw e;
  }
}
export async function customerFor(v: Viewer): Promise<string> {
  if (v.profile.stripe_customer_id) return v.profile.stripe_customer_id;
  const c = await pay(() => stripe().customers.create({ email: v.email, metadata: { user_id: v.id } }, { idempotencyKey: `customer-${v.id}` }));
  const { error } = await serviceDb().from('profiles').update({ stripe_customer_id: c.id }).eq('id', v.id);
  if (error) throw new Error(error.message);
  return c.id;
}
const ts = (n?: number | null) => (n ? new Date(n * 1000).toISOString() : null);
/** Copies one Stripe subscription into the database. This is the only thing that grants paid access. */
export async function syncSubscription(sub: Stripe.Subscription, eventAt: number) {
  const db = serviceDb(), customer = typeof sub.customer === 'string' ? sub.customer : sub.customer.id;
  const { data: owner } = await db.from('profiles').select('id').eq('stripe_customer_id', customer).maybeSingle();
  if (!owner) { console.warn('Subscription for an unknown customer', sub.id); return; }
  const item = sub.items.data[0];
  const { error } = await db.rpc('sync_subscription', { p_user: owner.id, p_sub: sub.id, p_price: item?.price.id ?? null, p_status: sub.status, p_start: ts(item?.current_period_start), p_end: ts(item?.current_period_end), p_cancel_at_end: sub.cancel_at_period_end || Boolean(sub.cancel_at), p_canceled_at: ts(sub.canceled_at), p_event_at: new Date(eventAt).toISOString() });
  if (error) throw new Error(error.message);
}

import { NextResponse } from 'next/server';
import type Stripe from 'stripe';
import { report } from '@/lib/report';
import { serviceDb } from '@/lib/supabase/admin';
import { stripe, stripeReady, syncSubscription } from '@/lib/stripe';
export const runtime = 'nodejs'; export const dynamic = 'force-dynamic';
const idOf = (x: string | { id: string } | null | undefined) => (!x ? null : typeof x === 'string' ? x : x.id);

export async function POST(req: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET, sig = req.headers.get('stripe-signature');
  if (!stripeReady() || !secret) return NextResponse.json({ error: 'Payments are not configured' }, { status: 503 });
  let event: Stripe.Event; try { event = stripe().webhooks.constructEvent(await req.text(), sig ?? '', secret); } catch { return NextResponse.json({ error: 'Invalid signature' }, { status: 400 }); }
  const db = serviceDb(), claim = await db.rpc('claim_stripe_event', { p_id: event.id, p_type: event.type }); if (claim.error) return NextResponse.json({ error: 'Try again' }, { status: 500 });
  if (!claim.data) return NextResponse.json({ received: true, duplicate: true });
  try { await handle(event); await db.from('stripe_events').update({ status: 'processed', processed_at: new Date().toISOString() }).eq('id', event.id); return NextResponse.json({ received: true }); }
  catch (e) { console.error('Webhook failed', event.id, event.type, e); await db.from('stripe_events').update({ status: 'failed', error: String((e as Error).message).slice(0, 500) }).eq('id', event.id); await report(e, `Stripe message, ${event.type}`); return NextResponse.json({ error: 'Will retry' }, { status: 500 }); }
}
async function rpc(name: string, args: Record<string, unknown>) { const { error } = await serviceDb().rpc(name, args); if (error) throw new Error(`${name}: ${error.message}`); }

async function handle(event: Stripe.Event) {
  switch (event.type) {
    case 'customer.subscription.created': case 'customer.subscription.updated': case 'customer.subscription.deleted': case 'customer.subscription.paused': case 'customer.subscription.resumed':
      // Events can arrive out of order, so always copy the subscription as Stripe holds it now.
      return syncSubscription(await stripe().subscriptions.retrieve(event.data.object.id), Date.now());
    case 'invoice.paid': case 'invoice.payment_failed': {
      const i = event.data.object, sub = idOf(i.parent?.subscription_details?.subscription as any); if (!sub) return;
      if (event.type === 'invoice.paid') await syncSubscription(await stripe().subscriptions.retrieve(sub), Date.now());
      return rpc('record_membership_invoice', { p_customer: idOf(i.customer as any), p_invoice: i.id, p_sub: sub, p_amount: event.type === 'invoice.paid' ? i.amount_paid : i.amount_due, p_currency: i.currency, p_status: event.type === 'invoice.paid' ? 'paid' : 'failed', p_url: i.hosted_invoice_url ?? null, p_reason: i.billing_reason ?? null });
    }
    case 'checkout.session.completed': case 'checkout.session.async_payment_succeeded': {
      const order = event.data.object.metadata?.order_id; if (event.data.object.mode !== 'payment' || !order || event.data.object.payment_status === 'unpaid') return;
      const s = await stripe().checkout.sessions.retrieve(event.data.object.id, { expand: ['payment_intent.latest_charge'] }), pi = s.payment_intent as Stripe.PaymentIntent | null, ship = s.collected_information?.shipping_details, charge = pi?.latest_charge as Stripe.Charge | null | undefined;
      return rpc('mark_order_paid', { p_order: order, p_session: s.id, p_payment_intent: pi?.id ?? null, p_email: s.customer_details?.email ?? null, p_subtotal: s.amount_subtotal ?? 0, p_discount: s.total_details?.amount_discount ?? 0, p_shipping: s.total_details?.amount_shipping ?? 0, p_tax: s.total_details?.amount_tax ?? 0, p_total: s.amount_total ?? 0, p_name: ship?.name ?? null, p_address: ship?.address ?? null, p_receipt: charge?.receipt_url ?? null });
    }
    case 'checkout.session.expired': case 'checkout.session.async_payment_failed': { const order = event.data.object.metadata?.order_id; return order ? rpc('expire_order', { p_order: order }) : undefined; }
    case 'charge.refunded': { const pi = idOf(event.data.object.payment_intent as any); return pi ? rpc('apply_order_refund', { p_payment_intent: pi, p_refunded: event.data.object.amount_refunded }) : undefined; }
  }
}

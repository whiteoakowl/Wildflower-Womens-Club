'use server';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import type Stripe from 'stripe';
import { action, must, str, UserError, uuid } from '@/lib/action';
import { requireViewer } from '@/lib/auth';
import { readCart, writeCart } from '@/lib/cart';
import { SITE_URL } from '@/lib/env';
import { publicUrl } from '@/lib/format';
import { customerFor, pay, stripe, syncSubscription } from '@/lib/stripe';
import { serviceDb } from '@/lib/supabase/admin';
import { db } from '@/lib/supabase/server';
import { throttle } from '@/lib/throttle';

export const startMembership = action(async (f) => {
  const v = await requireViewer('/membership');
  const plan = (await (await db()).from('membership_plans').select('*').eq('id', uuid(f, 'plan')).eq('is_active', true).maybeSingle()).data;
  if (!plan?.stripe_price_id) throw new UserError('That plan is not open right now.');
  if (v.subscription) {
    if (v.subscription.plan_id === plan.id) throw new UserError('You are already on this plan.');
    await pay(async () => {
      const sub = await stripe().subscriptions.retrieve(v.subscription!.stripe_subscription_id);
      // The change takes effect when Stripe confirms it; unpaid upgrades do not go through.
      await stripe().subscriptions.update(sub.id, { items: [{ id: sub.items.data[0].id, price: plan.stripe_price_id! }], proration_behavior: 'always_invoice', payment_behavior: 'pending_if_incomplete' });
    });
    redirect('/account/membership?changed=1');
  }
  const customer = await customerFor(v);
  // A second tab, or a webhook that is still on its way, must never lead to two memberships.
  const current = await pay(() => stripe().subscriptions.list({ customer, limit: 10 })), live = current.data.find((x) => ['active', 'trialing', 'past_due'].includes(x.status));
  if (live) { await syncSubscription(live, Date.now()); redirect('/account/membership'); }
  const waiting = await pay(() => stripe().checkout.sessions.list({ customer, status: 'open', limit: 20 }));
  for (const x of waiting.data) if (x.mode === 'subscription') await pay(() => stripe().checkout.sessions.expire(x.id));
  const s = await pay(() => stripe().checkout.sessions.create({
    mode: 'subscription', customer, client_reference_id: v.id, line_items: [{ price: plan.stripe_price_id!, quantity: 1 }], allow_promotion_codes: true,
    subscription_data: { metadata: { user_id: v.id } }, automatic_tax: { enabled: process.env.STRIPE_AUTOMATIC_TAX === 'true' }, ...(process.env.STRIPE_AUTOMATIC_TAX === 'true' ? { customer_update: { address: 'auto' as const } } : {}),
    success_url: `${SITE_URL}/account/membership?welcome=1`, cancel_url: `${SITE_URL}/membership`,
  }));
  redirect(s.url!);
});
export const openBillingPortal = action(async () => {
  const v = await requireViewer('/account/membership'); const customer = await customerFor(v);
  redirect((await pay(() => stripe().billingPortal.sessions.create({ customer, return_url: `${SITE_URL}/account/membership` }))).url);
});
export const setCancellation = action(async (f) => {
  const v = await requireViewer('/account/membership'); if (!v.subscription) throw new UserError('You do not have a paid membership.');
  const cancel = str(f, 'cancel') === 'yes';
  const sub = await pay(() => stripe().subscriptions.update(v.subscription!.stripe_subscription_id, { cancel_at_period_end: cancel }));
  await syncSubscription(sub, Date.now()); // Stripe's own signed-in API response, not anything from the browser
  revalidatePath('/account/membership');
  return { ok: true, message: cancel ? 'Your membership will end after the period you have paid for. Your badges stay yours.' : 'Welcome back. Your membership will renew as usual.' };
});

export const addToCart = action(async (f) => {
  const variant = uuid(f, 'variant'), qty = Math.min(50, Math.max(1, parseInt(str(f, 'quantity') || '1', 10) || 1));
  const { data } = await (await db()).from('product_variants').select('id, price_cents, product:products!product_variants_product_id_fkey(status), inventory(quantity, track_quantity)').eq('id', variant).maybeSingle();
  if (!data?.price_cents) throw new UserError('That item is not available right now.');
  const cart = await readCart(), line = cart.find((l) => l.v === variant), want = (line?.q ?? 0) + qty;
  const inv: any = Array.isArray(data.inventory) ? data.inventory[0] : data.inventory;
  if (inv?.track_quantity && inv.quantity < want) throw new UserError(inv.quantity === 0 ? 'That item is sold out.' : `Only ${inv.quantity} left in stock.`);
  if (line) line.q = Math.min(50, want); else cart.push({ v: variant, q: qty });
  await writeCart(cart); revalidatePath('/', 'layout'); return { ok: true, message: 'Added to your cart.' };
});
export const updateCart = action(async (f) => {
  const variant = uuid(f, 'variant'), qty = parseInt(str(f, 'quantity'), 10) || 0;
  await writeCart((await readCart()).map((l) => (l.v === variant ? { ...l, q: Math.min(50, qty) } : l)).filter((l) => l.q > 0)); revalidatePath('/', 'layout');
});
/** The same press of the button arrived twice: go to the checkout page the first one opened. */
async function openCheckout(id: string): Promise<string> {
  for (let i = 0; i < 12; i++) {
    const { data: o } = await serviceDb().from('orders').select('status, stripe_checkout_session_id').eq('id', id).single(); if (o?.status === 'expired') break; if (o && o.status !== 'pending') return `/account/orders?placed=${id}`;
    if (o?.stripe_checkout_session_id) return (await pay(() => stripe().checkout.sessions.retrieve(o.stripe_checkout_session_id))).url ?? '/account/orders';
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new UserError('Your checkout did not open. Please try again.');
}
export const checkout = action(async (f) => {
  const v = await requireViewer('/cart'); await throttle('checkout', 20);
  const cart = await readCart(); if (!cart.length) throw new UserError('Your cart is empty.');
  stripe(); // fail before reserving stock when payments are off
  const supabase = await db(), admin = serviceDb();
  const { data: vars } = await supabase.from('product_variants').select('id, product:products!product_variants_product_id_fkey(is_personalized, requires_shipping)').in('id', cart.map((l) => l.v));
  const personal = new Set((vars ?? []).filter((x: any) => x.product?.is_personalized).map((x) => x.id)), ships = (vars ?? []).some((x: any) => x.product?.requires_shipping);
  const book = personal.size ? (await supabase.from('user_preferences').select('badge_book').eq('user_id', v.id).single()).data?.badge_book : null;
  // The database looks up every price and reserves the stock.
  const order: { id: string; is_new: boolean } = must(await admin.rpc('create_order_once', { p_key: uuid(f, 'request'), p_user: v.id, p_email: v.email, p_items: cart.map((l) => ({ variant_id: l.v, quantity: l.q, customization: personal.has(l.v) ? { badge_book: book } : null })) }));
  const orderId = order.id;
  if (!order.is_new) { const first = await openCheckout(orderId); await writeCart([]); redirect(first); }
  let url: string;
  try {
    const { data: items } = await admin.from('order_items').select('*, product:products(images)').eq('order_id', orderId), total = items!.reduce((n, i) => n + i.unit_price_cents * i.quantity, 0);
    const { data: rates } = await supabase.from('shipping_rates').select('*').eq('is_active', true).order('position').limit(5);
    if (ships && !rates?.length) throw new UserError('Shipping is not set up yet, so we cannot take orders today.');
    const days = (n: number) => ({ unit: 'business_day' as const, value: n });
    const session = await pay(async () => stripe().checkout.sessions.create({
      mode: 'payment', customer: await customerFor(v), client_reference_id: v.id, metadata: { order_id: orderId }, payment_intent_data: { metadata: { order_id: orderId }, receipt_email: v.email },
      line_items: items!.map((i) => { const img = i.product?.images?.[0]; return { quantity: i.quantity, price_data: { currency: 'usd', unit_amount: i.unit_price_cents, product_data: { name: [i.product_name, i.variant_name !== 'Standard' && i.variant_name].filter(Boolean).join(', '), ...(img && SITE_URL.startsWith('https') ? { images: [img.startsWith('/') ? SITE_URL + img : publicUrl('product-images', img)] } : {}) } } }; }),
      ...(ships ? { shipping_address_collection: { allowed_countries: ['US'] as Stripe.Checkout.SessionCreateParams.ShippingAddressCollection.AllowedCountry[] }, shipping_options: rates!.map((r) => ({ shipping_rate_data: { type: 'fixed_amount' as const, display_name: r.name, fixed_amount: { amount: r.free_over_cents != null && total >= r.free_over_cents ? 0 : r.amount_cents, currency: 'usd' }, ...(r.min_days && r.max_days ? { delivery_estimate: { minimum: days(r.min_days), maximum: days(r.max_days) } } : {}) } })) } : {}),
      automatic_tax: { enabled: process.env.STRIPE_AUTOMATIC_TAX === 'true' }, ...(process.env.STRIPE_AUTOMATIC_TAX === 'true' ? { customer_update: { shipping: 'auto' as const, address: 'auto' as const } } : {}), allow_promotion_codes: true, expires_at: Math.floor(Date.now() / 1000) + 31 * 60,
      success_url: `${SITE_URL}/account/orders?placed=${orderId}`, cancel_url: `${SITE_URL}/cart`,
    }, { idempotencyKey: `order-${orderId}` }));
    await admin.from('orders').update({ stripe_checkout_session_id: session.id }).eq('id', orderId); url = session.url!;
  } catch (e) { await admin.rpc('expire_order', { p_order: orderId }); throw e; }
  await writeCart([]); redirect(url);
});

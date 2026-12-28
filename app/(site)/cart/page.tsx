import Link from 'next/link';
import { Trash2 } from 'lucide-react';
import { db } from '@/lib/supabase/server';
import { getViewer } from '@/lib/auth';
import { readCart } from '@/lib/cart';
import { stripeReady } from '@/lib/stripe';
import { Empty, PageHeader } from '@/components/ui';
import { ActionButton, ActionForm, Submit } from '@/components/ui/forms';
import { checkout, updateCart } from '@/lib/actions/billing';
import { money, productUrl } from '@/lib/format';
export const metadata = { title: 'Cart' };
export default async function Cart() {
  const lines = await readCart(), v = await getViewer(); const { data } = lines.length ? await (await db()).from('product_variants').select('id, name, price_cents, product:products!product_variants_product_id_fkey(name, slug, images)').in('id', lines.map((l) => l.v)) : { data: [] as any[] };
  const rows = lines.map((l) => ({ ...l, x: data?.find((d) => d.id === l.v) as any })).filter((r) => r.x?.price_cents), total = rows.reduce((n, r) => n + r.x.price_cents * r.q, 0);
  return <div className="wrap max-w-4xl py-10"><PageHeader title="Your cart" />{!rows.length ? <Empty title="Your cart is empty" art="/art/shop/tote.webp" action={<Link href="/shop" className="btn btn-primary">Visit the shop</Link>} /> : <div className="grid items-start gap-6 lg:grid-cols-[1fr_18rem]"><ul className="card divide-y divide-linen">{rows.map((r) => <li key={r.v} className="flex flex-wrap items-center gap-4 p-4"><img src={productUrl(r.x.product.images[0])} alt="" className="h-20 w-20 rounded-lg bg-linen object-contain p-1" /><div className="min-w-40 grow"><Link href={`/shop/${r.x.product.slug}`} className="font-bold hover:text-plum">{r.x.product.name}</Link>{r.x.name !== 'Standard' && <p className="text-soft">{r.x.name}</p>}<p>{money(r.x.price_cents)}</p></div><ActionForm action={updateCart} className="flex items-center gap-2"><input type="hidden" name="variant" value={r.v} /><input type="number" name="quantity" min={0} max={50} defaultValue={r.q} aria-label={`Quantity of ${r.x.product.name}`} className="input w-20" /><Submit className="btn btn-quiet btn-sm">Update</Submit></ActionForm><ActionButton action={updateCart} fields={{ variant: r.v, quantity: '0' }} label={`Remove ${r.x.product.name}`} className="grid h-10 w-10 place-items-center rounded-lg hover:bg-linen"><Trash2 size={18} aria-hidden /></ActionButton></li>)}</ul>
    <aside className="card p-5"><p className="flex justify-between text-[1.15rem] font-bold"><span>Subtotal</span><span>{money(total)}</span></p><p className="my-3 text-soft">Shipping, tax, and promo codes are added at checkout.</p>{!stripeReady() ? <p className="rounded-[10px] bg-butter px-4 py-3">Checkout is not open yet. Your cart will be here when it is.</p> : v ? <ActionForm action={checkout}><input type="hidden" name="request" value={crypto.randomUUID()} /><Submit className="btn btn-primary w-full" pendingText="Opening secure checkout">Check out</Submit></ActionForm> : <Link href="/login?next=/cart" className="btn btn-primary w-full">Log in to check out</Link>}</aside></div>}</div>;
}

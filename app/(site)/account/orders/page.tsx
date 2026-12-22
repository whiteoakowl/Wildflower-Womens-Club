import Link from 'next/link';
import { db } from '@/lib/supabase/server';
import { requireViewer } from '@/lib/auth';
import { AccountTabs } from '@/components/account-tabs';
import { Empty, PageHeader, Status } from '@/components/ui';
import { Refresh } from '@/components/refresh';
import { date, money } from '@/lib/format';
export const metadata = { title: 'Orders' };
export default async function Orders({ searchParams }: { searchParams: Promise<{ placed?: string }> }) {
  const v = await requireViewer('/account/orders'), { placed } = await searchParams; const { data } = await (await db()).from('orders').select('*, items:order_items(*), shipments(*)').eq('user_id', v.id).neq('status', 'expired').order('created_at', { ascending: false }).limit(100);
  const o = data?.find((x) => x.id === placed), list = (data ?? []).filter((x) => x.status !== 'pending' || x.id === placed);
  return <div className="wrap max-w-4xl py-10"><PageHeader title="Your account" /><AccountTabs current="/account/orders" />
    {o && (o.status === 'pending' ? <p role="status" className="mb-5 rounded-[10px] bg-butter px-4 py-3">Thank you. We are waiting for our payment provider to confirm your order.<Refresh /></p> : <p role="status" className="mb-5 rounded-[10px] bg-sage px-4 py-3">Thank you. Order {o.order_number} is confirmed.</p>)}
    {!list.length ? <Empty title="No orders yet" art="/art/shop/tote.webp" action={<Link href="/shop" className="btn btn-primary">Visit the shop</Link>}>Your receipts and tracking will live here.</Empty> : <ul className="grid gap-4">{list.map((x) => <li key={x.id} className="card p-5"><div className="flex flex-wrap items-baseline justify-between gap-2"><h2 className="text-[1.3rem]">Order {x.order_number}</h2><Status value={x.status} /></div><p className="text-soft">{date(x.paid_at ?? x.created_at)}</p><ul className="my-3 border-y border-linen py-2">{x.items.map((i: any) => <li key={i.id} className="flex justify-between gap-4 py-1"><span>{i.quantity} × {i.product_name}{i.variant_name !== 'Standard' && `, ${i.variant_name}`}</span><span>{money(i.unit_price_cents * i.quantity)}</span></li>)}</ul>
      <dl className="ml-auto grid max-w-xs grid-cols-2 gap-x-6 text-right">{[['Discount', -x.discount_cents], ['Shipping', x.shipping_cents], ['Tax', x.tax_cents], ['Total', x.total_cents], ['Refunded', -x.refunded_cents]].filter(([k, n]) => k === 'Total' || n).map(([k, n]) => <div key={k} className="contents"><dt>{k}</dt><dd className={k === 'Total' ? 'font-bold' : ''}>{money(n as number)}</dd></div>)}</dl>
      {x.shipments.map((s: any) => <p key={s.id} className="mt-3">Shipped {date(s.shipped_at)} with {s.carrier}. {s.tracking_url ? <a className="link" href={s.tracking_url} target="_blank" rel="noopener noreferrer">Track {s.tracking_number}</a> : s.tracking_number}</p>)}{x.receipt_url && <a className="link mt-2 inline-block" href={x.receipt_url} target="_blank" rel="noopener noreferrer">View receipt</a>}</li>)}</ul>}</div>;
}

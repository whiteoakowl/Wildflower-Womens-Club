import Link from 'next/link';
import { notFound } from 'next/navigation';
import { db } from '@/lib/supabase/server';
import { BuyForm } from '@/components/buy-form';
import { Text } from '@/components/ui';
import { productUrl } from '@/lib/format';
type P = { params: Promise<{ slug: string }> };
const load = async (slug: string) => (await (await db()).from('products').select('*, variants:product_variants!product_variants_product_id_fkey(*, inventory(*)), badge:badges(slug, name), bundle:bundle_items(quantity, variant:product_variants(name, product:products!product_variants_product_id_fkey(name)))').eq('slug', slug).eq('status', 'active').maybeSingle()).data;
export async function generateMetadata({ params }: P) { const p = await load((await params).slug); return p ? { title: p.name, description: p.description } : {}; }
export default async function Product({ params }: P) {
  const p = await load((await params).slug); if (!p) notFound();
  const vs = p.variants.filter((v: any) => v.is_active && v.price_cents).sort((a: any, b: any) => a.position - b.position).map((v: any) => { const i = Array.isArray(v.inventory) ? v.inventory[0] : v.inventory; return { id: v.id, name: v.name, size: v.size, color: v.color, price: v.price_cents, was: v.compare_at_cents, stock: i?.track_quantity ? i.quantity : null }; });
  return <div className="wrap py-10"><Link href="/shop" className="link">Shop</Link><div className="mt-4 grid gap-10 md:grid-cols-2"><div className="grid gap-3"><img src={productUrl(p.images[0])} alt={p.name} className="card aspect-square w-full bg-linen object-contain p-8" />{p.images.length > 1 && <div className="grid grid-cols-4 gap-3">{p.images.slice(1).map((i: string) => <img key={i} src={productUrl(i)} alt="" className="card aspect-square object-cover" />)}</div>}</div>
    <div>{p.is_limited_edition && <span className="pill">Limited edition</span>}<h1 className="mt-1">{p.name}</h1>{vs.length ? <BuyForm variants={vs} /> : <p className="my-4">This item is not available right now.</p>}<Text className="mt-6 text-[1.1rem]">{p.description}</Text>{p.dimensions && <p className="mt-3"><strong>Size:</strong> {p.dimensions}</p>}{p.bundle.length > 0 && <div className="mt-4"><h2 className="text-[1.3rem]">In this bundle</h2><ul className="mt-1 list-disc pl-5">{p.bundle.map((b: any, i: number) => <li key={i}>{b.quantity} × {b.variant?.product?.name}{b.variant?.name !== 'Standard' && `, ${b.variant?.name}`}</li>)}</ul></div>}{p.is_personalized && <p className="mt-4 rounded-[10px] bg-butter px-4 py-3">Your book is printed exactly as it looks in <Link className="link" href="/badge-book">your Badge Book</Link> when you order.</p>}{p.badge && <p className="mt-4">You do not need to have earned the badge to buy the patch. <Link className="link" href={`/badges/${p.badge.slug}`}>See the {p.badge.name} badge</Link></p>}<p className="mt-4 text-soft">We ship within the United States.</p></div></div></div>;
}

'use client';
import Link from 'next/link';
import { useActionState, useState } from 'react';
import { addToCart } from '@/lib/actions/billing';
import { money } from '@/lib/format';
import { Notice, Submit } from './ui/forms';
type V = { id: string; name: string; size: string | null; color: string | null; price: number; was: number | null; stock: number | null };
export function BuyForm({ variants }: { variants: V[] }) {
  const [id, setId] = useState((variants.find((v) => v.stock !== 0) ?? variants[0]).id), [state, run] = useActionState(addToCart, null), v = variants.find((x) => x.id === id)!;
  return <form action={run} className="mt-3 grid gap-4"><p className="text-[1.5rem] font-bold">{money(v.price)}{v.was && v.was > v.price && <s className="ml-3 text-[1.1rem] font-normal text-soft">{money(v.was)}</s>}</p>
    {variants.length > 1 && <fieldset><legend className="font-bold">Options</legend><div className="mt-2 flex flex-wrap gap-2">{variants.map((x) => <label key={x.id} className={`cursor-pointer rounded-lg border-[1.5px] px-4 py-2 has-focus-visible:outline-3 has-focus-visible:outline-gold ${x.id === id ? 'border-plum bg-lavender font-bold text-plum-dark' : 'border-line bg-white'} ${x.stock === 0 ? 'opacity-50' : ''}`}><input type="radio" name="variant" value={x.id} checked={x.id === id} onChange={() => setId(x.id)} className="sr-only" />{x.name}{x.stock === 0 && ' (sold out)'}</label>)}</div></fieldset>}{variants.length === 1 && <input type="hidden" name="variant" value={id} />}
    <div className="flex items-end gap-3"><label className="grid gap-1.5"><span className="font-bold">Quantity</span><input type="number" name="quantity" min={1} max={Math.min(50, v.stock ?? 50)} defaultValue={1} className="input w-24" /></label><Submit className="btn btn-primary" pendingText="Adding">{v.stock === 0 ? 'Sold out' : 'Add to cart'}</Submit></div>{v.stock !== null && v.stock > 0 && v.stock <= 5 && <p className="text-soft">Only {v.stock} left.</p>}<Notice state={state} />{state?.ok && <Link href="/cart" className="btn btn-forest w-fit">Go to cart</Link>}</form>;
}

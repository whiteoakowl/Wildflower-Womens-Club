import Link from 'next/link';
import { Check } from 'lucide-react';
import { db } from '@/lib/supabase/server';
import { getViewer } from '@/lib/auth';
import { money } from '@/lib/format';
import { PageHeader } from '@/components/ui';
import { ActionForm, Submit } from '@/components/ui/forms';
import { startMembership } from '@/lib/actions/billing';
export const metadata = { title: 'Membership' };
export default async function Membership() {
  const [{ data: plans }, viewer] = await Promise.all([(await db()).from('membership_plans').select('*').eq('is_active', true).order('position'), getViewer()]);
  const paid = plans?.some((p) => p.billing_interval !== 'free');
  return <div className="wrap py-12"><PageHeader title="Become a Wilderwyn Wildflower">Explore your interests, discover new skills, take on adventures, and build a collection of badges that celebrates everything you’ve accomplished. Every Wildflower can earn badges. A paid membership opens the full guide library and the forums.</PageHeader>
    <div className="grid items-stretch gap-5 lg:grid-cols-3">{plans?.map((p) => { const current = viewer?.plan?.id === p.id; return <section key={p.id} className={`card flex flex-col p-6 ${p.is_highlighted ? 'border-2 border-plum' : ''}`}><h2 className="text-[1.6rem]">{p.name}</h2><p className="mt-1 text-soft">{p.description}</p><p className="my-5"><span className="font-display text-[2.4rem] font-bold">{p.billing_interval === 'free' ? 'Free' : money(p.price_cents, p.currency)}</span>{p.billing_interval !== 'free' && <span className="text-soft"> per {p.billing_interval}</span>}</p>
      <ul className="mb-6 grid gap-2">{p.benefits.map((x: string) => <li key={x} className="flex gap-2"><Check size={20} className="mt-0.5 flex-none text-forest" aria-hidden />{x}</li>)}</ul>
      <div className="mt-auto">{current ? <Link href="/account/membership" className="btn btn-quiet w-full">Your current plan</Link> : p.billing_interval === 'free' ? !viewer && <Link href="/register" className="btn btn-forest w-full">Create a free account</Link> : viewer ? <ActionForm action={startMembership}><input type="hidden" name="plan" value={p.id} /><Submit className="btn btn-primary w-full" pendingText="Opening secure checkout">{viewer.subscription ? 'Switch to this plan' : 'Choose this plan'}</Submit></ActionForm> : <Link href="/register" className="btn btn-primary w-full">Join to choose this plan</Link>}</div></section>; })}</div>
    {!paid && <p className="card mt-6 p-5">Paid memberships are not open yet. Create a free account now and you can start earning badges today.</p>}
    <div className="mt-12 grid gap-8 md:grid-cols-3"><div><h3>Your badges are always yours</h3><p className="mt-1">If a membership ends, every badge, award, certificate, and journal page you have stays in your account.</p></div><div><h3>Cancel any time</h3><p className="mt-1">You keep access until the end of the period you have paid for.</p></div><div><h3>Secure payment</h3><p className="mt-1">Payments are handled by Stripe. We never see or store your card details.</p></div></div></div>;
}

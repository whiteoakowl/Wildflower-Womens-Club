import Link from 'next/link';
import { Download } from 'lucide-react';
import { requireViewer } from '@/lib/auth';
import { loadPassport } from '@/lib/passport';
import { AutoForm } from '@/components/auto-form';
import { PageHeader, Select } from '@/components/ui';
import { NotReady, PassportTabs, Stamp } from '@/components/passport';
import { date } from '@/lib/format';
export const metadata = { title: 'My Passport Collection' };
export default async function Stamps({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const v = await requireViewer('/passport/stamps'), q = await searchParams, p = await loadPassport(v.id); if (!p.ready) return <NotReady />;
  const groups = p.categories.filter((c) => !q.category || c.slug === q.category).map((c) => ({ c, list: c.list.filter((e) => q.show === 'earned' ? p.by.has(e.id) : q.show === 'waiting' ? !p.by.has(e.id) : true) })).filter((g) => g.list.length);
  return <div className="wrap py-10"><PageHeader title="My Passport Collection" actions={<a className="btn btn-quiet" href="/api/pdf/passport?part=stamps"><Download size={18} aria-hidden />Print my stamps</a>}>{p.done.length} of {p.all.length} stamps collected.</PageHeader><PassportTabs current="/passport/stamps" />
    <AutoForm className="mb-7 flex flex-wrap gap-2"><Select name="category" label="Category" className="input w-auto max-w-full" value={q.category} placeholder="All categories" options={p.categories.map((c) => [c.slug, c.name])} /><Select name="show" label="Show" className="input w-auto" value={q.show} placeholder="All stamps" options={[['earned', 'Collected'], ['waiting', 'Not collected yet']]} /></AutoForm>
    {!groups.length ? <p>No stamps here yet. <Link href="/passport/experiences" className="link">Choose an adventure</Link></p> : groups.map(({ c, list }) => <section key={c.id} className="mb-11"><h2 className="mb-4">{c.name}</h2><ul className="grid grid-cols-2 gap-x-4 gap-y-7 overflow-x-clip rounded-[14px] border border-line bg-[#fbf4e3] p-5 sm:grid-cols-3 sm:p-7 lg:grid-cols-5">{list.map((e) => { const d = p.by.get(e.id); return <li key={e.id}><Link href={`/passport/${e.slug}`} className="grid justify-items-center gap-1.5 text-center leading-tight hover:text-plum"><Stamp e={e} on={d?.[0].completed_on} size={158} /><strong>{e.title}</strong><span className="text-[.95rem] text-soft">{d ? `${date(d[0].completed_on)}${d.length > 1 ? `, ${d.length} times` : ''}` : 'Not collected yet'}</span></Link></li>; })}</ul></section>)}</div>;
}

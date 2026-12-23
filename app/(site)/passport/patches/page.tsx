import Link from 'next/link';
import { requireViewer } from '@/lib/auth';
import { loadPassport } from '@/lib/passport';
import { AutoForm } from '@/components/auto-form';
import { PageHeader, Patch, Select } from '@/components/ui';
import { NotReady, PassportTabs } from '@/components/passport';
import { date } from '@/lib/format';
export const metadata = { title: 'My Embroidery Patches' };
export default async function Patches({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const v = await requireViewer('/passport/patches'), q = await searchParams, p = await loadPassport(v.id); if (!p.ready) return <NotReady />;
  const groups = p.categories.filter((c) => !q.category || c.slug === q.category).map((c) => ({ c, list: c.list.filter((e) => q.show === 'earned' ? p.by.has(e.id) : q.show === 'waiting' ? !p.by.has(e.id) : true) })).filter((g) => g.list.length);
  return <div className="wrap py-10"><PageHeader title="My Embroidery Patches" actions={<Link className="btn btn-quiet" href="/collection">My badge collection</Link>}>{p.done.length} of {p.all.length} patches earned. Finish an experience and its patch is yours.</PageHeader><PassportTabs current="/passport/patches" />
    <AutoForm className="mb-7 flex flex-wrap gap-2"><Select name="category" label="Category" className="input w-auto max-w-full" value={q.category} placeholder="All categories" options={p.categories.map((c) => [c.slug, c.name])} /><Select name="show" label="Show" className="input w-auto" value={q.show} placeholder="All patches" options={[['earned', 'Earned'], ['waiting', 'Not earned yet']]} /></AutoForm>
    {!groups.length ? <p>No patches here yet. <Link href="/passport/experiences" className="link">Choose an adventure</Link></p> : groups.map(({ c, list }) => <section key={c.id} className="mb-11"><h2 className="mb-4">{c.name}</h2><ul className="grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-3 lg:grid-cols-5">{list.map((e) => { const d = p.by.get(e.id); return <li key={e.id}><Link href={`/passport/${e.slug}`} className="grid justify-items-center gap-1.5 text-center leading-tight hover:text-plum"><Patch src={e.patch_path} name={e.title} size={180} off={!d} /><strong>{e.title}</strong><span className="text-[.95rem] text-soft">{d ? date(d[0].completed_on) : 'Not earned yet'}</span></Link></li>; })}</ul></section>)}</div>;
}

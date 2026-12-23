import { requireViewer } from '@/lib/auth';
import { loadPassport } from '@/lib/passport';
import { Search } from 'lucide-react';
import { AutoForm } from '@/components/auto-form';
import { Empty, PageHeader, Progress, Select } from '@/components/ui';
import { ExperienceCard, NotReady, PassportTabs } from '@/components/passport';
import { plural } from '@/lib/format';
export const metadata = { title: 'Explore Experiences' };
export default async function Experiences({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const v = await requireViewer('/passport/experiences'), q = await searchParams, p = await loadPassport(v.id); if (!p.ready) return <NotReady />;
  const wished = new Set(p.wishes.map((w) => w.experience_id)), t = (q.q ?? '').trim().toLowerCase();
  const groups = p.categories.filter((c) => !q.category || c.slug === q.category).map((c) => ({ c, list: c.list.filter((e) => (!t || e.title.toLowerCase().includes(t)) && (q.show === 'done' ? p.by.has(e.id) : q.show === 'todo' ? !p.by.has(e.id) : q.show === 'wishlist' ? wished.has(e.id) : true)) })).filter((g) => g.list.length), n = groups.reduce((a, g) => a + g.list.length, 0);
  return <div className="wrap py-10"><PageHeader title="Explore Experiences">Do them in any order, close to home or far away. You never have to travel abroad or spend money to earn a stamp.</PageHeader><PassportTabs current="/passport/experiences" />
    <AutoForm className="mb-6 flex flex-wrap gap-2"><label className="relative grow sm:max-w-xs"><span className="sr-only">Search experiences</span><Search size={18} aria-hidden className="absolute left-3 top-3.5 text-soft" /><input name="q" type="search" className="input !pl-9" placeholder="Search" defaultValue={q.q} /></label><Select name="category" label="Category" className="input w-auto max-w-full" value={q.category} placeholder="All categories" options={p.categories.map((c) => [c.slug, c.name])} /><Select name="show" label="Show" className="input w-auto" value={q.show} placeholder="Everything" options={[['todo', 'Not done yet'], ['done', 'Completed'], ['wishlist', 'On my wishlist']]} /></AutoForm>
    <p className="mb-6 text-soft" role="status">{plural(n, 'experience')}</p>
    {!n ? <Empty title="Nothing matches yet">Try another word or show everything again.</Empty> : <div className="grid gap-12">{groups.map(({ c, list }) => { const d = c.list.filter((e) => p.by.has(e.id)).length; return <section key={c.id} id={c.slug}><div className="mb-4 grid gap-3 sm:grid-cols-[1fr_12rem] sm:items-end"><div><h2>{c.name}</h2><p className="mt-1 max-w-prose text-soft">{c.intro}</p></div><div><p className="mb-1 text-soft">{d} of {c.list.length} completed</p><Progress value={d} max={c.list.length} label={`${c.name} progress`} /></div></div><div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">{list.map((e) => <ExperienceCard key={e.id} e={e} done={p.by.get(e.id)} wished={wished.has(e.id)} />)}</div></section>; })}</div>}</div>;
}

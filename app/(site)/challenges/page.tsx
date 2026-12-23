import Link from 'next/link';
import { db } from '@/lib/supabase/server';
import { Empty, PageHeader, Patch } from '@/components/ui';
import { date } from '@/lib/format';
export const metadata = { title: 'Wildflower Challenges' };
export default async function Challenges() {
  const { data } = await (await db()).from('seasonal_challenges').select('*').eq('status', 'published').order('starts_on'); const t = new Date().toISOString().slice(0, 10);
  const list = [...(data ?? [])].sort((a, b) => +(a.ends_on < t) - +(b.ends_on < t) || (a.starts_on < b.starts_on ? -1 : 1));
  return <div className="wrap py-12"><PageHeader title="Wildflower Challenges">Four small adventures each season, and a limited-edition award when you finish them.</PageHeader>{!list.length ? <Empty title="No challenges right now">Check back when the season turns.</Empty> : <ul className="grid gap-4 md:grid-cols-2">{list.map((c) => <li key={c.id}><Link href={`/challenges/${c.slug}`} className="card flex h-full items-center gap-5 p-5 hover:border-plum"><Patch src={c.art_path} name={c.name} size={120} off={c.ends_on < t} /><div><h2 className="text-[1.5rem]">{c.name}</h2><p className="text-soft">{c.starts_on > t ? `Opens ${date(c.starts_on)}` : c.ends_on < t ? `Ended ${date(c.ends_on)}` : `Open now until ${date(c.ends_on)}`}</p><p className="mt-1">{c.tagline}</p></div></Link></li>)}</ul>}</div>;
}

import Link from 'next/link';
import { requireViewer } from '@/lib/auth';
import { db } from '@/lib/supabase/server';
import { signMany } from '@/lib/storage';
import { loadPassport } from '@/lib/passport';
import { PageHeader, Section } from '@/components/ui';
import { NotReady, PassportTabs } from '@/components/passport';
import { PrintPicker } from '@/components/print-picker';
export const metadata = { title: 'Download My Passport' };
export default async function Print() {
  const v = await requireViewer('/passport/print'), p = await loadPassport(v.id); if (!p.ready) return <NotReady />;
  const { data: files } = await (await db()).from('adventure_downloads').select('*').is('experience_id', null).eq('status', 'published').order('position'), links = await signMany('documents', (files ?? []).map((f) => f.file_path));
  return <div className="wrap max-w-5xl py-10"><PageHeader title="Download My Passport">Fill a binder, make a little booklet, or print one page each time you earn a stamp.</PageHeader><PassportTabs current="/passport/print" />
    <PrintPicker categories={p.categories.map((c) => ({ id: c.id, name: c.name, list: c.list.map((e) => ({ id: e.id, title: e.title, done: p.by.has(e.id) })) }))} memories={p.completions.length} wishes={p.wishes.length} />
    {!!files?.length && <Section title="More printables" className="mt-10"><ul className="grid gap-2">{files.map((f) => links[f.file_path] && <li key={f.id}><a className="link" href={links[f.file_path]}>{f.title}</a>{f.description && <span className="text-soft"> {f.description}</span>}</li>)}</ul></Section>}
    <Section title="Printing tips" className="mt-10"><ul className="grid list-disc gap-1.5 pl-5"><li>Every file is made for US Letter paper. Choose “Actual size” when you print.</li><li>Half page prints on half-size sheets, 5.5 by 8.5 inches. On Letter paper, trim along the edge.</li><li>For the booklet, print on both sides and flip on the short edge. Fold the stack in half and staple the spine.</li><li>A passport with a great many photos can grow too large for one file. When that happens, the page says so. Print that category or memory on its own to include every photo.</li></ul><p className="mt-3"><Link className="link" href="/journal">Looking for your club journal?</Link></p></Section></div>;
}

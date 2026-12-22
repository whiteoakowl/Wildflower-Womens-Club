import Link from 'next/link';
import { db } from '@/lib/supabase/server';
import { requireViewer } from '@/lib/auth';
import { Empty, PageHeader, Patch } from '@/components/ui';
import { date } from '@/lib/format';
export const metadata = { title: 'Certificates' };
export default async function Certificates() {
  const v = await requireViewer('/certificates'); const { data } = await (await db()).from('certificates').select('*').eq('user_id', v.id).order('issued_at', { ascending: false });
  return <div className="wrap max-w-5xl py-10"><PageHeader title="Certificates">Each one carries a number that anyone can <Link className="link" href="/verify">verify</Link>.</PageHeader>{!data?.length ? <Empty title="No certificates yet">You receive one with every badge and award.</Empty> : <ul className="grid gap-4 sm:grid-cols-2">{data.map((c) => <li key={c.id} className="card flex items-center gap-4 p-4"><Patch src={c.art_path?.replace('/patches/print/', '/patches/').replace('.jpg', '.webp')} name={c.title} size={90} /><div><h2 className="text-[1.25rem]">{c.title}</h2><p className="text-soft">{date(c.issued_at)}<br />{c.certificate_number}</p><a className="link" href={`/api/pdf/certificate/${c.id}`}>Download PDF</a></div></li>)}</ul>}</div>;
}

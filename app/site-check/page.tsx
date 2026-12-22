import { CircleCheck, CircleX } from 'lucide-react';
import { SUPABASE_URL } from '@/lib/env';
import { siteCheck } from '@/lib/site-check';
export const metadata = { title: 'Site check', robots: { index: false } };
export const dynamic = 'force-dynamic';
export default async function SiteCheck() {
  const checks = await siteCheck(), bad = checks.filter((c) => !c.ok).length;
  return <main className="wrap max-w-2xl py-12"><h1>Site check</h1><p className="mt-3">{bad ? 'Something needs attention. Fix the first problem on this list, then load this page again.' : 'Everything the site needs is connected.'}</p>
    <ul className="mt-6 grid gap-3">{checks.map((c) => <li key={c.name} className="card flex gap-3 p-4">{c.ok ? <CircleCheck className="flex-none text-forest" aria-label="Working" /> : <CircleX className="flex-none text-[#9b2c2c]" aria-label="Needs attention" />}<div><h2 className="text-[1.2rem]">{c.name}</h2><p className="mt-1 break-words">{c.say}</p></div></li>)}</ul>
    <p className="mt-6 break-words text-soft">This site uses the Supabase project at {SUPABASE_URL}. It should match the project where you ran the setup.</p><p className="mt-4"><a className="link" href="/">Go to the club</a></p></main>;
}

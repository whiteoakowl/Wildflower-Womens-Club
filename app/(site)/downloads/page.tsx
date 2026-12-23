import Link from 'next/link';
import { Download } from 'lucide-react';
import { db } from '@/lib/supabase/server';
import { requireViewer } from '@/lib/auth';
import { PageHeader, Patch, Section } from '@/components/ui';
import { cap } from '@/lib/format';
export const metadata = { title: 'Download center' };
export default async function Downloads() {
  const v = await requireViewer('/downloads'), s = await db();
  const [{ data: started }, { data: extra }, { data: free }, { data: ch }] = await Promise.all([s.from('badge_progress').select('badge:badges(id, slug, name, art_path, guide:badge_guides(access_level, status))').eq('user_id', v.id).order('updated_at', { ascending: false }), s.from('downloads').select('*').eq('is_published', true).order('created_at', { ascending: false }), s.from('badge_guides').select('badge:badges(id, slug, name, art_path)').eq('access_level', 'free').eq('status', 'published'), s.from('seasonal_challenges').select('id, name').eq('status', 'published').gte('ends_on', new Date().toISOString().slice(0, 10)).order('starts_on')]);
  const mine = (started ?? []).map((p: any) => p.badge).filter((b: any) => b?.guide && (v.can('guide_downloads') || (Array.isArray(b.guide) ? b.guide[0] : b.guide).access_level === 'free'));
  const row = (label: string, href: string, note: string) => <li key={href}><a href={href} className="card flex items-center gap-4 p-4 hover:border-plum"><Download className="flex-none text-plum" aria-hidden /><span><strong>{label}</strong><br /><span className="text-soft">{note}</span></span></a></li>;
  const guides = (list: any[]) => <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{list.map((b) => <li key={b.id} className="card flex items-center gap-3 p-3"><Patch src={b.art_path} name={b.name} size={72} /><div><strong>{b.name}</strong><p className="flex flex-wrap gap-x-3"><a className="link" href={`/api/pdf/guide/${b.id}`}>Guide</a><a className="link" href={`/api/pdf/guide/${b.id}?only=worksheet`}>Worksheets</a><a className="link" href={`/api/pdf/guide/${b.id}?booklet=1`}>Booklet</a></p></div></li>)}</ul>;
  return <div className="wrap grid gap-12 py-10"><PageHeader title="Download center">Wilderwyn Badge Guides, your Badge Book, and more. Everything prints on US Letter paper.</PageHeader>
    <Section title="Yours" className="-mt-8"><ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{row('Badge Book', '/api/pdf/book', 'Your patches, awards, and reflections')}{row('Achievement record', '/api/pdf/record', 'A dated list of everything you have earned')}{row('Collection sheet', '/api/pdf/sheet', 'Every badge, with yours in color')}{row('Journal', '/api/pdf/journal', 'All of your entries')}<li><Link href="/certificates" className="card flex h-full items-center gap-4 p-4 hover:border-plum"><Download className="flex-none text-plum" aria-hidden /><span><strong>Certificates</strong><br /><span className="text-soft">One for each badge and award</span></span></Link></li></ul></Section>
    {mine.length > 0 && <Section title="Guides for badges you have started">{guides(mine)}</Section>}
    <Section title={v.can('guide_downloads') ? 'More badge guides' : 'Free badge guides'} href="/badges" linkLabel="All badges">{guides((free ?? []).map((f: any) => f.badge).filter(Boolean))}{!v.can('guide_downloads') && <p className="mt-4">A paid membership adds printable guides for every badge. <Link className="link" href="/membership">See options</Link></p>}</Section>
    {!!ch?.length && <Section title="Wildflower Challenge booklets"><ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{ch.map((c) => row(c.name, `/api/pdf/challenge/${c.id}`, 'Tasks and note pages'))}</ul></Section>}
    {!!extra?.length && <Section title="From the club"><ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{extra.map((d) => row(d.title, `/api/files/download/${d.id}`, d.description ?? cap(d.kind)))}</ul></Section>}</div>;
}

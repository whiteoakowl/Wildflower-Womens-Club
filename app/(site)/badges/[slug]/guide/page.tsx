import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Download, Printer } from 'lucide-react';
import { db } from '@/lib/supabase/server';
import { serviceDb } from '@/lib/supabase/admin';
import { getViewer } from '@/lib/auth';
import { GuidePage } from '@/components/guide-page';
import { Locked, Patch } from '@/components/ui';
import { WRITE_ON } from '@/lib/booklets';
import { withSheets } from '@/lib/sheets';
import { bare, cap } from '@/lib/format';
import { signMany } from '@/lib/storage';
export const metadata = { title: 'Badge guide' };
export default async function Guide({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ p?: string }> }) {
  const { slug } = await params, supabase = await db(), viewer = await getViewer();
  const { data: b } = await supabase.from('badges').select('id, slug, name, art_path, description, is_challenge, guide:badge_guides(*)').eq('slug', slug).maybeSingle(); if (!b) notFound();
  const guide: any = Array.isArray(b.guide) ? b.guide[0] : b.guide; if (!guide) notFound();
  const [{ data: raw }, { data: res }] = await Promise.all([supabase.from('badge_guide_pages').select('*').eq('guide_id', guide.id).order('position'), supabase.from('badge_resources').select('*').eq('badge_id', b.id).order('position')]);
  const write = (x: any) => WRITE_ON.has(x.kind), all = withSheets(b.slug, raw ?? []), pages = [...all.filter((x) => !write(x)), ...all.filter(write)], read = all.filter((x) => !write(x)).length;
  if (!pages.length) { // not entitled: show the shape of the guide, not its content
    const { data: toc } = await serviceDb().from('badge_guide_pages').select('title').eq('guide_id', guide.id).not('kind', 'in', '(cover,certificate)').order('position');
    return <div className="wrap grid max-w-5xl gap-8 py-10 lg:grid-cols-[1fr_18rem]"><div><Locked title={`The ${bare(b.name)} guide is for members`}><p>Membership opens every interactive guide, printable booklet, and worksheet. You can still work on this {b.is_challenge ? 'challenge' : 'badge from its requirements'} for free.</p></Locked><h2 className="mt-8">Inside this guide</h2><ul className="mt-3 columns-2 gap-8">{toc?.map((t, i) => <li key={i} className="py-1">{t.title}</li>)}</ul><Link href={`/badges/${slug}`} className="link mt-5 inline-block">Back to the {b.is_challenge ? 'challenge' : 'badge'}</Link></div><Patch src={b.art_path} name={b.name} size={280} className="mx-auto" /></div>;
  }
  const n = Math.min(pages.length, Math.max(1, +((await searchParams).p ?? 1) || 1)), page = pages[n - 1];
  const urls = await signMany('guide-images', page.image_path ? [page.image_path] : []);
  const canDownload = viewer && (viewer.can('guide_downloads') || guide.access_level === 'free'), pdf = `/api/pdf/guide/${b.id}`;
  return <div className="wrap max-w-5xl py-10"><div className="mb-6 flex flex-wrap items-center justify-between gap-4"><div><Link href={`/badges/${slug}`} className="link">{b.name}</Link><h1 className="mt-1 text-[1.9rem]">{guide.title}</h1></div>{viewer && <Link href={`/badges/${slug}/work`} className="btn btn-forest no-print">{b.is_challenge ? 'See my progress' : 'Work on this badge'}</Link>}</div>
    <div className="grid gap-6 lg:grid-cols-[15rem_1fr] [&>*]:min-w-0"><nav aria-label="Guide pages" className="no-print order-last lg:order-none"><details open className="card p-3"><summary className="px-2 py-1 font-bold">Contents</summary><ol className="mt-1 grid">{pages.map((x, i) => <li key={x.id}>{i === read && <p className="mt-3 border-t border-linen px-2 pt-3 font-bold">Worksheets</p>}<Link href={`?p=${i + 1}`} scroll={false} aria-current={i + 1 === n ? 'page' : undefined} className={`block rounded-md px-2 py-1 ${i + 1 === n ? 'bg-lavender font-bold text-plum-dark' : 'hover:bg-linen'}`}>{x.kind === 'cover' ? 'Cover' : x.title || cap(x.kind)}</Link></li>)}</ol></details></nav>
      <div><GuidePage page={page} badge={b} imageUrl={urls[page.image_path]} number={n} /><div className="no-print mt-4 flex items-center justify-between">{n > 1 ? <Link href={`?p=${n - 1}`} className="btn btn-quiet">Previous page</Link> : <span />}<span className="text-soft">{n} of {pages.length}</span>{n < pages.length ? <Link href={`?p=${n + 1}`} className="btn btn-primary">Next page</Link> : <Link href={`/badges/${slug}/work`} className="btn btn-primary">{b.is_challenge ? 'See my progress' : 'Work on this badge'}</Link>}</div>
        <section className="no-print card mt-8 p-5"><h2 className="text-[1.4rem]">Print and download</h2><p className="mt-1"><Link className="link" href={`/badges/${slug}/resources`}>See every worksheet and booklet for this badge</Link></p>{canDownload ? <div className="mt-3 flex flex-wrap gap-2"><a className="btn btn-quiet btn-sm" href={pdf}><Download size={17} aria-hidden />Guidebook</a><a className="btn btn-quiet btn-sm" href={`${pdf}?ink=1`}><Download size={17} aria-hidden />Ink-saving</a><a className="btn btn-quiet btn-sm" href={`${pdf}?set=activity&size=half`}><Printer size={17} aria-hidden />Activity booklet</a><a className="btn btn-quiet btn-sm" href={`${pdf}?set=worksheets`}><Download size={17} aria-hidden />Worksheets</a>{write(page) && <a className="btn btn-quiet btn-sm" href={`${pdf}?page=${page.id}`}><Download size={17} aria-hidden />This worksheet</a>}</div> : viewer ? <p className="mt-2">Printable versions are part of a paid membership. <Link className="link" href="/membership">See options</Link></p> : <p className="mt-2"><Link className="link" href={`/login?next=/badges/${slug}/guide`}>Log in</Link> to download this guide.</p>}
          {!!res?.length && <ul className="mt-4 grid gap-2 border-t border-linen pt-4">{res.map((r) => <li key={r.id}><a className="link" href={r.url ?? `/api/files/resource/${r.id}`}>{r.title}</a>{r.description && <span className="text-soft"> {r.description}</span>}</li>)}</ul>}</section></div></div></div>;
}

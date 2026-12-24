import Link from 'next/link';
import { notFound } from 'next/navigation';
import { db } from '@/lib/supabase/server';
import { requireAdmin } from '@/lib/auth';
import { pagesFor } from '@/lib/booklets';
import { imagePaths } from '@/lib/page-doc';
import { withSheets } from '@/lib/sheets';
import { signMany } from '@/lib/storage';
import { GuidePage } from '@/components/guide-page';
export const metadata = { title: 'Guide preview' };
export default async function Preview({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ set?: string }> }) {
  await requireAdmin(); const { id } = await params, set = (await searchParams).set === 'worksheets' ? 'worksheets' : 'guide', s = await db(); if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const { data: g } = await s.from('badge_guides').select('*, badge:badges(*), pages:badge_guide_pages(*)').eq('id', id).maybeSingle(); if (!g) notFound();
  const pages = pagesFor(set, withSheets(g.badge.slug, g.pages.sort((a: any, b: any) => a.position - b.position))), urls = await signMany('guide-images', pages.flatMap(imagePaths));
  return <><p className="no-print mb-5"><Link className="link" href={`/admin/guides/${id}`}>Back to the editor</Link></p><h1 className="mb-3">{g.title}</h1><p className="no-print mb-5 flex flex-wrap gap-2">{([['guide', 'Guidebook'], ['worksheets', 'Worksheets and journal pages']] as const).map(([k, t]) => <Link key={k} href={`?set=${k}`} aria-current={k === set ? 'page' : undefined} className={`btn btn-sm ${k === set ? 'btn-primary' : 'btn-quiet'}`}>{t}</Link>)}</p><div className="mx-auto grid max-w-3xl gap-6">{pages.map((p, i) => <GuidePage key={i} page={p} badge={g.badge} urls={urls} number={i + 1} />)}</div></>;
}

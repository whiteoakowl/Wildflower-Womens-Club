import Link from 'next/link';
import { notFound } from 'next/navigation';
import { db } from '@/lib/supabase/server';
import { requireAdmin } from '@/lib/auth';
import { signMany } from '@/lib/storage';
import { GuidePage } from '@/components/guide-page';
export const metadata = { title: 'Guide preview' };
export default async function Preview({ params }: { params: Promise<{ id: string }> }) { await requireAdmin(); const { id } = await params, s = await db(), { data: g } = await s.from('badge_guides').select('*, badge:badges(*), pages:badge_guide_pages(*)').eq('id', id).maybeSingle(); if (!g) notFound(); const pages = g.pages.sort((a: any, b: any) => a.position - b.position), urls = await signMany('guide-images', pages.map((p: any) => p.image_path)); return <><p className="no-print mb-5"><Link className="link" href={`/admin/guides/${id}`}>Back to the editor</Link></p><h1 className="mb-5">{g.title}</h1><div className="mx-auto grid max-w-3xl gap-6">{pages.map((p: any, i: number) => <GuidePage key={p.id} page={p} badge={g.badge} imageUrl={urls[p.image_path]} number={i + 1} />)}</div></>; }

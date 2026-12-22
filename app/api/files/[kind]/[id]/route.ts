import { NextResponse } from 'next/server';
import { SITE_URL } from '@/lib/env';
import { signMany } from '@/lib/storage';
import { serviceDb } from '@/lib/supabase/admin';
import { db } from '@/lib/supabase/server';
export const dynamic = 'force-dynamic';
/** Hands out a one-minute link to a published file, but only if row level security lets this person see its record. */
export async function GET(_: Request, { params }: { params: Promise<{ kind: string; id: string }> }) {
  const { kind, id } = await params, s = await db(); if (!/^[0-9a-f-]{36}$/i.test(id) || !['resource', 'download'].includes(kind)) return new NextResponse('Not found', { status: 404 });
  const { data: { user } } = await s.auth.getUser(); if (!user) return NextResponse.redirect(new URL('/login?next=/downloads', SITE_URL));
  const { data } = await s.from(kind === 'resource' ? 'badge_resources' : 'downloads').select('*').eq('id', id).maybeSingle(); if (!data?.file_path) return new NextResponse('This file is not available to you.', { status: 404 });
  const url = (await signMany('documents', [data.file_path], 60))[data.file_path]; if (!url) return new NextResponse('This file is missing.', { status: 404 });
  if (kind === 'download') await serviceDb().from('downloads').update({ download_count: (data.download_count ?? 0) + 1 }).eq('id', id);
  return NextResponse.redirect(url);
}

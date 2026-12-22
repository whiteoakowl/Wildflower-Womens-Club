import { NextResponse, type NextRequest } from 'next/server';
import { db } from '@/lib/supabase/server';
import { safeNext } from '@/lib/action';
import { SITE_URL } from '@/lib/env';
/** Handles links from confirmation, recovery, and email-change messages (token_hash or PKCE code). */
export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams, supabase = await db(), type = q.get('type'), hash = q.get('token_hash'), code = q.get('code');
  const next = safeNext(q.get('next'), type === 'recovery' ? '/reset-password' : '/dashboard');
  const { error } = hash && type ? await supabase.auth.verifyOtp({ type: type as any, token_hash: hash }) : code ? await supabase.auth.exchangeCodeForSession(code) : { error: new Error('missing token') };
  return NextResponse.redirect(new URL(error ? '/login?notice=link' : next, SITE_URL));
}

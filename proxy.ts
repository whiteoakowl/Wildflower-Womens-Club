import { NextResponse, type NextRequest } from 'next/server';
import { createServerClient } from '@supabase/ssr';
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from '@/lib/env';

const MEMBER = ['/dashboard', '/my-adventures', '/collection', '/badge-book', '/journal', '/certificates', '/downloads', '/community', '/notifications', '/account', '/suggest', '/admin', '/events/organize'];

/** Refreshes the auth session and sends signed-out visitors to the login page. Real authorization happens in the database and on each page. */
export async function proxy(request: NextRequest) {
  if (!isConfigured) return NextResponse.next();
  let response = NextResponse.next({ request });
  const supabase = createServerClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });
  const { data: { user } } = await supabase.auth.getUser();
  const { pathname, search } = request.nextUrl;
  if (!user && MEMBER.some((p) => pathname === p || pathname.startsWith(p + '/'))) {
    const url = request.nextUrl.clone(); url.pathname = '/login'; url.search = `?next=${encodeURIComponent(pathname + search)}`;
    return NextResponse.redirect(url);
  }
  return response;
}
export const config = { matcher: ['/((?!_next/|patches/|art/|api/stripe|api/cron|favicon|icon|robots|sitemap|site-check|sw\\.js|offline\\.html|manifest\\.webmanifest|app-icons/).*)'] };

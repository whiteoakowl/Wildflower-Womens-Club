import 'server-only';
import { cookies } from 'next/headers';
import { createServerClient } from '@supabase/ssr';
import { SUPABASE_ANON_KEY, SUPABASE_URL } from '@/lib/env';

/** A page that ignores a failed read shows an empty list, so every refused read is written to the server log. */
const logged: typeof fetch = async (input, init) => {
  const r = await fetch(input, init); const url = String(input instanceof Request ? input.url : input);
  if (r.status >= 400 && r.status !== 406 && r.status !== 416 && url.includes('/rest/v1/') && (init?.method ?? 'GET') === 'GET') console.error('Database read failed', r.status, url.split('/rest/v1/')[1].slice(0, 200), (await r.clone().text()).slice(0, 300));
  return r;
};
/** Acts as the signed-in member. Every query passes through row level security. */
export async function db() {
  const store = await cookies();
  return createServerClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: { fetch: logged },
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => { try { list.forEach(({ name, value, options }) => store.set(name, value, options)); } catch { /* read-only in server components; the proxy refreshes sessions */ } },
    },
  });
}

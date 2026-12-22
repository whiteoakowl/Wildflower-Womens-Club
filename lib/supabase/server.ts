import 'server-only';
import { cookies } from 'next/headers';
import { createServerClient } from '@supabase/ssr';
import { SUPABASE_ANON_KEY, SUPABASE_URL } from '@/lib/env';

/** A page that ignores a failed read shows an empty list, so every refused read is written to the server log. */
const logged: typeof fetch = async (input, init) => {
  const url = String(input instanceof Request ? input.url : input), read = (init?.method ?? 'GET') === 'GET' && url.includes('/rest/v1/');
  const once = () => fetch(input, init); if (!read) return once();
  // A brief outage, or a fresh sign-in token that is a second ahead of the database clock, clears up by itself. Try once more.
  const passing = async (r: Response) => r.status >= 502 || (r.status === 401 && /PGRST30[13]/.test(await r.clone().text())), wait = () => new Promise((ok) => setTimeout(ok, 1200));
  let r = await once().catch(() => null); if (!r || (await passing(r))) { await wait(); r = await once(); }
  if (r.status >= 400 && r.status !== 406 && r.status !== 416) console.error('Database read failed', r.status, url.split('/rest/v1/')[1].slice(0, 200), (await r.clone().text()).slice(0, 300));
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

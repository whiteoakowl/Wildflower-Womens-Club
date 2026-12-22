import 'server-only';
import { SITE_URL, SUPABASE_ANON_KEY, SUPABASE_URL } from '@/lib/env';
import { apiKey, settingsFault } from '@/lib/supabase/settings';
export type Check = { name: string; ok: boolean; say: string };
type Reply = { status: number; code: string; message: string; count: number };
const ask = async (path: string, key: string): Promise<Reply> => {
  try {
    const r = await fetch(SUPABASE_URL + path, { cache: 'no-store', signal: AbortSignal.timeout(8000), headers: { apikey: key, prefer: 'count=exact', ...(key.startsWith('eyJ') ? { authorization: `Bearer ${key}` } : {}) } }), t = await r.text(); let j: any = {}; try { j = JSON.parse(t); } catch { /* not JSON */ }
    return { status: r.status, code: String(j?.code ?? ''), message: String(j?.message ?? j?.msg ?? j?.hint ?? ''), count: Number(r.headers.get('content-range')?.split('/')[1] ?? 0) || 0 };
  } catch (e) { return { status: 0, code: '', message: (e as Error).message, count: 0 }; }
};
const good = (r: Reply) => r.status >= 200 && r.status < 300;
const tablesFault = (r: Reply) => {
  const missing = ['PGRST205', '42P01'].includes(r.code), hidden = missing && /table '(?!public\.)/.test(r.message); // the reply names the schema it searched
  if (missing && !hidden) return 'This Supabase project does not have the club’s tables. Either the setup query ran in a different project, or the Data API needs a moment to notice them.';
  if (hidden || r.code === 'PGRST106' || r.code === 'PGRST002' || /schema/i.test(r.message)) return 'The Data API is off, or it does not include the "public" schema. In Supabase, open Project Settings, then Data API. Turn it on, and add "public" to the exposed schemas.';
  if (r.code === '42501') return 'The tables exist, but the site is not allowed to read them. The setup query may not have finished.';
  return settingsFault(SUPABASE_URL, SUPABASE_ANON_KEY, r);
};
/** Tries each connection. Says which setting to correct, and never shows a key. */
export async function siteCheck(): Promise<Check[]> {
  const secret = apiKey(process.env.SUPABASE_SERVICE_ROLE_KEY);
  const [auth, badges, staff] = await Promise.all([ask('/auth/v1/settings', SUPABASE_ANON_KEY), ask('/rest/v1/badges?select=id&status=eq.published&limit=1', SUPABASE_ANON_KEY), secret ? ask('/rest/v1/user_roles?select=user_id&role=eq.admin&limit=1', secret) : null]);
  const note = (r: Reply) => ` (${[r.status || 'no answer', r.code].filter(Boolean).join(', ')})`;
  return [
    { name: 'Sign-in service', ok: good(auth), say: good(auth) ? 'Working.' : settingsFault(SUPABASE_URL, SUPABASE_ANON_KEY, auth) + note(auth) },
    { name: 'Badges and pages', ok: good(badges) && badges.count > 0, say: !good(badges) ? tablesFault(badges) + note(badges) : badges.count ? `Working. ${badges.count} badges are published.` : 'The tables are there, but they hold no badges. Run the setup query again.' },
    { name: 'Private server key', ok: !!staff && good(staff) && staff.count > 0, say: !staff ? 'SUPABASE_SERVICE_ROLE_KEY is empty in Netlify.' : staff.status === 401 || staff.status === 403 ? `Supabase refused SUPABASE_SERVICE_ROLE_KEY. Use the secret or service_role key.${note(staff)}` : !good(staff) ? tablesFault(staff) + note(staff) : staff.count ? 'Working.' : 'The key works, but no one is an administrator yet.' },
    { name: 'Site address', ok: SITE_URL.startsWith('https://'), say: SITE_URL.startsWith('https://') ? `Links and emails use ${SITE_URL}.` : 'NEXT_PUBLIC_SITE_URL is not set to your https:// address.' },
  ];
}

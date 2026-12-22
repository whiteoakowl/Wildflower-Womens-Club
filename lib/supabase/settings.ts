/** Forgives the usual copying slips in the two public Supabase settings, and explains the ones it cannot fix. */
const bare = (v?: string) => (v ?? '').trim().replace(/^["']+|["']+$/g, '').trim();
/** Accepts the project address, the REST address (…/rest/v1/), a dashboard link, or an address with no https://. */
export function projectUrl(v?: string) {
  const s = bare(v); if (!s) return ''; const dash = s.match(/supabase\.com\/dashboard\/project\/([a-z0-9]+)/); if (dash) return `https://${dash[1]}.supabase.co`;
  try { return new URL(/^https?:\/\//i.test(s) ? s : `https://${/^[a-z0-9]{20}$/.test(s) ? s + '.supabase.co' : s}`).origin; } catch { return ''; }
}
export const apiKey = (v?: string) => bare(v).replace(/\s+/g, '');
const claims = (key: string): { role?: string; ref?: string } => { try { return JSON.parse(atob(key.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))); } catch { return {}; } };
/** A secret key in the public slot would be sent to every visitor. */
export const isSecret = (key: string) => key.startsWith('sb_secret_') || claims(key).role === 'service_role';
/** Names the setting to correct. Never includes the values themselves. */
export function settingsFault(url: string, key: string, e: { status?: number; message?: string }) {
  const ref = claims(key).ref, host = url.replace(/^https?:\/\//, '').split('.')[0];
  if (ref && url.endsWith('.supabase.co') && ref !== host) return 'NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY come from two different Supabase projects.';
  if (e.status === 401 || e.status === 403 || /api key/i.test(e.message ?? '')) return 'Supabase refused NEXT_PUBLIC_SUPABASE_ANON_KEY.';
  if (!e.status || e.status === 404 || e.status >= 500) return 'Nothing answered correctly at NEXT_PUBLIC_SUPABASE_URL. Check the address, and that the Supabase project is not paused.';
  return `Supabase answered with error ${e.status}.`;
}

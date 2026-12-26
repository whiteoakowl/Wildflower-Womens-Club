import 'server-only';
import { serviceDb } from '@/lib/supabase/admin';
/** Takes out anything that could identify a member or open something. */
export const scrub = (s: string) => s.replace(/[^\s@"'<>]+@[^\s@"'<>]+/g, '(email)').replace(/\b(eyJ|sk_|rk_|whsec_|re_|sb_)[\w.-]+/g, '(key)').replace(/[?#]\S*/g, '').slice(0, 600);
/** Records a problem for Admin > Site health. Never throws, and never makes a visitor wait long. */
export async function report(e: unknown, place: string) {
  try { await serviceDb().rpc('record_site_error', { p_message: scrub(e instanceof Error ? e.message : String(e)) || 'Unknown problem', p_place: scrub(place) }).abortSignal(AbortSignal.timeout(3000)); } catch (x) { console.error('Could not record a problem', x); }
}

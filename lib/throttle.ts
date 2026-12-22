import 'server-only';
import { headers } from 'next/headers';
import { serviceDb } from '@/lib/supabase/admin';
import { UserError } from '@/lib/action';
/** Limits how often one address can try something. Counted in the database so it holds across server instances. */
export async function throttle(name: string, max = 10, seconds = 600) {
  const h = await headers(), ip = h.get('x-nf-client-connection-ip') ?? h.get('x-forwarded-for')?.split(',')[0] ?? 'local';
  const { error } = await serviceDb().rpc('check_rate_limit', { p_bucket: `${name}:${ip}`, p_max: max, p_seconds: seconds });
  if (error?.code === 'P0001') throw new UserError(error.message);
}

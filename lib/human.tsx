import 'server-only';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { connection } from 'next/server';
import { str, UserError } from '@/lib/action';
/** Quiet checks for forms anyone can open. People never notice them: a box only programs fill in, and a signed note of when the form was opened. */
const sign = (at: string) => createHmac('sha256', `form:${process.env.SUPABASE_SERVICE_ROLE_KEY}`).update(at).digest('hex');
export async function HumanCheck() {
  await connection(); const at = String(Date.now());
  return <><input name="website" tabIndex={-1} autoComplete="off" aria-hidden className="absolute -left-[9999px]" /><input type="hidden" name="opened" value={`${at}.${sign(at)}`} /></>;
}
/** False means a program filled in the hidden box. Answer as if it worked, so it learns nothing. */
export function isHuman(f: FormData) {
  if (str(f, 'website')) return false;
  const [at, sig = ''] = str(f, 'opened', 200).split('.'), age = Date.now() - Number(at), want = sign(at);
  if (sig.length !== want.length || !timingSafeEqual(Buffer.from(sig), Buffer.from(want)) || age > 864e5) throw new UserError('This page has been open for a long time. Please reload it and try again.');
  if (age < 1500) throw new UserError('That was very quick. Please wait a moment and press the button again.');
  return true;
}

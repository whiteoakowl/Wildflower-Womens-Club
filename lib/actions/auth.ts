'use server';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { action, bool, need, safeNext, str, UserError } from '@/lib/action';
import { db } from '@/lib/supabase/server';
import { isHuman } from '@/lib/human';
import { serviceDb } from '@/lib/supabase/admin';
import { throttle } from '@/lib/throttle';
import { SITE_URL, SUPABASE_ANON_KEY, SUPABASE_URL } from '@/lib/env';
import { settingsFault } from '@/lib/supabase/settings';
import { requireViewer } from '@/lib/auth';

const password = (f: FormData) => { const p = f.get('password'); if (typeof p !== 'string' || p.length < 10) throw new UserError('Please use a password of at least 10 characters.'); return p; };

/** The answer from the robot check, when one is set up (docs/DEPLOYMENT.md). Supabase verifies it. */
const robot = (f: FormData) => str(f, 'cf-turnstile-response', 4000) || undefined;

export const signUp = action(async (f) => {
  const name = need(f, 'display_name', 'Display name', 60), email = need(f, 'email', 'Email', 200);
  if (name.length < 2) throw new UserError('Your display name needs at least two characters.');
  if (!bool(f, 'adult')) throw new UserError('You must be at least 18 to join.');
  if (!bool(f, 'terms')) throw new UserError('Please agree to the terms and community guidelines.');
  const pass = password(f), sent = { ok: true, message: `Check ${email} for a link to confirm your account. It can take a minute or two.` };
  if (!isHuman(f)) return sent;
  await throttle('signup', 6, 3600);
  // Supabase only accepts new accounts that carry a ticket, so the checks above cannot be skipped.
  const t = await serviceDb().rpc('signup_ticket', { p_email: email }); if (t.error?.code === 'P0001') throw new UserError(t.error.message);
  const { data, error } = await (await db()).auth.signUp({ email, password: pass, options: { data: { display_name: name, adult_confirmed: 'true', ticket: t.data ?? undefined }, captchaToken: robot(f), emailRedirectTo: `${SITE_URL}/auth/confirm?next=/dashboard` } });
  if (error) throw new UserError(error.status === 429 ? 'Too many attempts. Please wait a few minutes.' : error.code === 'user_already_exists' ? 'If that address can be registered, a confirmation email is on its way.' : error.message);
  if (data.session) redirect('/dashboard');
  return sent;
});
/** A refused key or unreachable server is a setup problem. Blaming the password would send people the wrong way. */
const signInFault = (e: { status?: number; code?: string; message: string }) => { console.error('Sign in failed', e.status, e.code, e.message); return e.code === 'user_banned' ? 'This account cannot sign in. Please contact us.' : `The site could not reach the sign-in service. Your password may be fine. For the site owner: ${settingsFault(SUPABASE_URL, SUPABASE_ANON_KEY, e)}`; };
export const signIn = action(async (f) => {
  const email = need(f, 'email', 'Email', 200), limits = serviceDb(); await throttle('signin', 15);
  const wait = await limits.rpc('login_try', { p_email: email }); if (wait.error?.code === 'P0001') throw new UserError(wait.error.message);
  const { error } = await (await db()).auth.signInWithPassword({ email, password: String(f.get('password') ?? ''), options: { captchaToken: robot(f) } });
  if (error) throw new UserError(error.code === 'email_not_confirmed' ? 'Please confirm your email first. Check your inbox for our link.' : error.status === 429 ? 'Too many attempts. Please wait a few minutes.' : error.code === 'invalid_credentials' ? 'That email and password do not match.' : signInFault(error));
  await limits.rpc('login_ok', { p_email: email });
  redirect(safeNext(str(f, 'next')));
});
export const signOut = action(async () => { await (await db()).auth.signOut(); revalidatePath('/', 'layout'); redirect('/'); });
export const requestReset = action(async (f) => {
  await throttle('reset', 5);
  await (await db()).auth.resetPasswordForEmail(need(f, 'email', 'Email', 200), { redirectTo: `${SITE_URL}/auth/confirm?next=/reset-password`, captchaToken: robot(f) });
  return { ok: true, message: 'If that address has an account, a reset link is on its way.' };
});
export const updatePassword = action(async (f) => {
  const pass = password(f); if (pass !== f.get('confirm')) throw new UserError('Those passwords do not match.');
  const { error } = await (await db()).auth.updateUser({ password: pass });
  if (error) throw new UserError(error.message); redirect('/dashboard');
});
export const updateEmail = action(async (f) => {
  await requireViewer(); const { error } = await (await db()).auth.updateUser({ email: need(f, 'email', 'Email', 200) }, { emailRedirectTo: `${SITE_URL}/auth/confirm?next=/account` });
  if (error) throw new UserError(error.message); return { ok: true, message: 'Check your inbox to confirm the change.' };
});

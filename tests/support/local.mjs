import { readFileSync, existsSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
const file = new URL('../../.env.local', import.meta.url);
if (existsSync(file)) for (const l of readFileSync(file, 'utf8').split('\n')) { const i = l.indexOf('='); if (i > 0 && !l.startsWith('#')) process.env[l.slice(0, i)] ??= l.slice(i + 1).replace(/^"|"$/g, ''); }
export const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
// These tests create and delete accounts, so they only ever run against a database on this computer.
if (!/^http:\/\/(localhost|127\.0\.0\.1)[:/]/.test(URL_)) throw new Error('Refusing to run: tests need a local Supabase (NEXT_PUBLIC_SUPABASE_URL on localhost).');
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
export const anon = () => createClient(URL_, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, opts);
export const service = createClient(URL_, process.env.SUPABASE_SERVICE_ROLE_KEY, opts);
export const PASSWORD = 'wildflower-test-1';
const made = [];
/** A signed-in test account. role: 'admin' | 'moderator'. paid: gives an active subscription the way the webhook would. */
export async function member(name = 'Test Member', { role, paid, first } = {}) {
  const email = `t-${randomUUID().slice(0, 12)}@example.test`;
  const { data, error } = await service.auth.admin.createUser({ email, password: PASSWORD, email_confirm: true, user_metadata: { display_name: name, adult_confirmed: 'true' } }); if (error) throw error;
  const id = data.user.id; made.push(id); if (role) await ok(service.from('user_roles').insert({ user_id: id, role })); if (paid) await subscribe(id); if (!first) await ok(service.from('user_preferences').update({ dashboard: { app_offer: 'answered' } }).eq('user_id', id)); // `first`: has not yet seen the first sign-in offer
  const db = anon(), s = await db.auth.signInWithPassword({ email, password: PASSWORD }); if (s.error) throw s.error; return { id, email, db, name };
}
export async function subscribe(id, status = 'active', sub = `sub_test_${id.slice(0, 8)}`, slug = 'monthly') {
  const plan = await ok(service.from('membership_plans').select('id').eq('billing_interval', slug === 'annual' ? 'year' : 'month').limit(1).single());
  await ok(service.from('subscriptions').upsert({ user_id: id, plan_id: plan.id, stripe_subscription_id: sub, status, last_event_at: new Date().toISOString() }, { onConflict: 'stripe_subscription_id' }));
}
/** Unwraps a Supabase result or throws. */
export async function ok(q) { const r = await q; if (r.error) throw new Error(r.error.message); return r.data; }
/** True when a write was refused, either with an error or by touching no rows. */
export async function refused(q) { const r = await q; return Boolean(r.error) || r.data === null || (Array.isArray(r.data) && r.data.length === 0); }
const madeBadges = [];
export const badge = async (verification, extra = {}) => { const b = await ok(service.from('badges').insert({ slug: `t-${randomUUID().slice(0, 8)}`, name: `Test ${randomUUID().slice(0, 6)}`, category_id: undefined, description: 'For tests', verification, status: 'published', ...extra }).select('*').single()); madeBadges.push(b.id); return b; };
export async function newBadge(verification, extra = {}) {
  const c = await ok(service.from('categories').select('id').neq('slug', 'wildflower-challenges').limit(1).single()), b = await badge(verification, { category_id: c.id, ...extra });
  const r = await ok(service.from('badge_requirements').insert([{ badge_id: b.id, position: 1, title: 'First step', is_optional: !!extra.is_challenge }, { badge_id: b.id, position: 2, title: 'Second step', is_optional: !!extra.is_challenge }]).select('id')); return { ...b, reqs: r.map((x) => x.id) };
}
export async function doSteps(m, b) { const pid = await ok(m.db.rpc('start_badge', { p_badge: b.id })); await ok(m.db.from('badge_requirement_completions').insert(b.reqs.map((r) => ({ progress_id: pid, requirement_id: r, user_id: m.id })))); return pid; }
export async function cleanup() { for (const id of made.splice(0)) await service.auth.admin.deleteUser(id); const mine = madeBadges.splice(0); /* only this file's: others run at the same time */ await service.from('forums').delete().in('badge_id', mine); await service.from('badges').delete().in('id', mine); }

/** Asks again until the answer is truthy, so tests wait for the result and not for a guessed delay. */
export async function until(fn, ms = 12000) { for (const end = Date.now() + ms; ;) { const v = await fn(); if (v) return v; if (Date.now() > end) throw new Error('Timed out waiting for: ' + fn); await new Promise((r) => setTimeout(r, 200)); } }

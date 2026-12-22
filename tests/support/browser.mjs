import { createRequire } from 'node:module';
import Stripe from 'stripe';
import { createServerClient } from '@supabase/ssr';
import { PASSWORD, URL_ } from './local.mjs';
const need = createRequire(import.meta.url); let pw; try { pw = need('playwright'); } catch { pw = need('/opt/node22/lib/node_modules/playwright'); }
export const SITE = process.env.SITE, FAKE = process.env.STRIPE_API_URL; let browser;
/** Opens a page, signed in as the member when one is given. Any uncaught page error fails the test through page.problems. */
export async function open(m, o = {}) {
  browser ??= await pw.chromium.launch(); const c = await browser.newContext({ viewport: { width: 1280, height: 900 }, ...o });
  if (m) { const jar = {}; const s = createServerClient(URL_, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, { cookies: { getAll: () => Object.entries(jar).map(([name, value]) => ({ name, value })), setAll: (l) => l.forEach((x) => (jar[x.name] = x.value)) } }); const r = await s.auth.signInWithPassword({ email: m.email, password: PASSWORD }); if (r.error) throw r.error; await c.addCookies(Object.entries(jar).map(([name, value]) => ({ name, value, url: SITE }))); }
  const p = await c.newPage(); p.setDefaultTimeout(12000); p.problems = []; p.on('pageerror', (e) => p.problems.push(e.message)); p.on('dialog', (d) => d.accept()); p.at = (x) => p.goto(SITE + x); p.press_ = (name, scope = p) => scope.getByRole('button', { name, exact: typeof name === 'string' }).first().click(); p.see = (t) => p.getByText(t).filter({ visible: true }).first().waitFor(); return p;
}
/** A new visitor address, so repeated runs do not trip the per-address spam limits. */
export const visitor = () => ({ extraHTTPHeaders: { 'x-forwarded-for': [10, ...Array.from({ length: 3 }, () => 1 + Math.floor(Math.random() * 250))].join('.') } });
export const close = () => browser?.close();
export const fake = async (path, body) => (await fetch(`${FAKE}/_test/${path}`, body ? { method: 'POST', body: JSON.stringify(body) } : {})).json();
let n = 0; const sign = new Stripe('sk_test_x');
/** Sends a correctly signed Stripe event, or a badly signed one. */
export async function webhook(type, object, { id = `evt_${Date.now()}_${++n}_${process.pid}`, secret = process.env.STRIPE_WEBHOOK_SECRET } = {}) { const payload = JSON.stringify({ id, object: 'event', type, data: { object } }); const r = await fetch(SITE + '/api/stripe/webhook', { method: 'POST', body: payload, headers: { 'stripe-signature': sign.webhooks.generateTestHeaderString({ payload, secret }) } }); return { status: r.status, id, ...(await r.json()) }; }

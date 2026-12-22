import 'server-only';
import { SITE_URL } from '@/lib/env';
import { serviceDb } from '@/lib/supabase/admin';
export const emailReady = () => Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
export const fill = (t: string, vars: Record<string, unknown>) => t.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, k) => String(vars[k] ?? ''));
export function render(t: { subject: string; body: string; is_optional: boolean }, vars: Record<string, unknown>) {
  const link = typeof vars.link === 'string' && /^\/(?![/\\])/.test(vars.link) ? SITE_URL + vars.link : SITE_URL, body = fill(t.body, vars).trim(), foot = t.is_optional ? `Choose which emails you receive: ${SITE_URL}/account/notifications` : 'This is a service message about your account.';
  return { subject: fill(t.subject, vars).replace(/[\r\n]+/g, ' ').slice(0, 200), text: `${body}\n\n${link}\n\nWildflower Women's Club\n${foot}`,
    html: `<!doctype html><html lang="en"><body style="margin:0;background:#fbf5e9;color:#33302b;font:17px/1.55 Georgia,serif"><table role="presentation" width="100%"><tr><td align="center" style="padding:28px 14px"><table role="presentation" width="560" style="max-width:100%;background:#fffdf8;border:1px solid #e2d4b9;border-radius:14px"><tr><td style="padding:30px"><p style="margin:0 0 20px;color:#2f5d3a;font-size:22px;font-style:italic">Wildflower Women&#39;s Club</p>${body.split(/\n{2,}/).map((p) => `<p style="margin:0 0 16px">${esc(p).replace(/\n/g, '<br>')}</p>`).join('')}<p style="margin:26px 0 0"><a href="${esc(link)}" style="display:inline-block;background:#6d3a75;color:#fff;text-decoration:none;font-weight:bold;padding:12px 22px;border-radius:10px">Open the club</a></p></td></tr></table><p style="font-size:14px;color:#645d52">${esc(foot)}</p></td></tr></table></body></html>` };
}
/** Sends queued messages. Without a provider nothing is sent and nothing is marked as sent. */
export async function dispatchEmail(limit = 40) {
  const db = serviceDb(), old = new Date(Date.now() - 48 * 36e5).toISOString(); // stale news is worse than no news
  await db.from('email_outbox').update({ status: 'expired' }).in('status', ['queued', 'failed']).lt('created_at', old); await db.from('email_outbox').update({ status: 'failed', error: 'Interrupted' }).eq('status', 'sending').lt('created_at', new Date(Date.now() - 30 * 6e4).toISOString());
  if (!emailReady()) return { sent: 0, failed: 0, provider: false };
  const { data: batch, error } = await db.rpc('claim_emails', { p_limit: limit }); if (error) throw new Error(error.message); const { data: templates } = await db.from('email_templates').select('*'); let sent = 0, failed = 0;
  for (const m of (batch ?? []) as any[]) {
    const t = templates?.find((x) => x.key === m.template_key), [{ data: u }, { data: p }] = await Promise.all([db.auth.admin.getUserById(m.user_id), db.from('profiles').select('display_name').eq('id', m.user_id).maybeSingle()]);
    try { if (!t || !u.user?.email) throw new Error('No recipient'); const r = await fetch(`${process.env.RESEND_API_URL ?? 'https://api.resend.com'}/emails`, { method: 'POST', headers: { authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'content-type': 'application/json', 'idempotency-key': m.id }, body: JSON.stringify({ from: process.env.EMAIL_FROM, to: [u.user.email], ...render(t, { ...m.vars, name: p?.display_name ?? 'there' }) }) }); const j: any = await r.json().catch(() => ({})); if (!r.ok) throw new Error(`${r.status} ${j.message ?? ''}`);
      await db.from('email_outbox').update({ status: 'sent', sent_at: new Date().toISOString(), provider_id: j.id ?? null, error: null }).eq('id', m.id); sent++; }
    catch (e) { await db.from('email_outbox').update({ status: 'failed', error: String((e as Error).message).slice(0, 300) }).eq('id', m.id); failed++; }
  } return { sent, failed, provider: true };
}

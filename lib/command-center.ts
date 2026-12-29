import 'server-only';
import { createHash, createHmac, randomBytes } from 'node:crypto';
import pkg from '@/package.json' with { type: 'json' };
const PATH = '/api/v1/quality/report', origin = () => process.env.BCC_QUALITY_ORIGIN || 'https://business-dashboard-2.netlify.app';
export type Outcome = { name: 'Daily backup' | 'Practice restore'; passed: number; failed: number; failures?: string[] };
export const commandCenterReady = () => Boolean(process.env.BCC_QUALITY_KEY_ID?.trim() && process.env.BCC_QUALITY_SECRET);
/** The body and signed headers of one report. A new time and random value are used for every try. */
export function signedReport(o: Outcome, at = Date.now(), nonce = randomBytes(24).toString('hex')) {
  const body = JSON.stringify({ version: pkg.version, category: 'backup', name: o.name, passed: o.passed, failed: o.failed, skipped: 0, ...(o.failed && o.failures?.length ? { failures: o.failures.slice(0, 25) } : {}) });
  const text = ['v1', 'POST', PATH, String(at), nonce, createHash('sha256').update(body).digest('hex')].join('\n');
  return { body, headers: { 'Content-Type': 'application/json', 'X-BCC-Key': process.env.BCC_QUALITY_KEY_ID!.trim(), 'X-BCC-Timestamp': String(at), 'X-BCC-Nonce': nonce, 'X-BCC-Signature': 'v1=' + createHmac('sha256', process.env.BCC_QUALITY_SECRET!).update(text).digest('hex') } };
}
/** Tells the owner's Command Center how a run went: up to three tries. Returns the last answer (0 when nothing answered), and never throws. */
export async function tellCommandCenter(o: Outcome, pause = 1500): Promise<{ status: number | null; tries: number }> {
  if (!commandCenterReady()) return { status: null, tries: 0 };
  let status = 0; for (let i = 1; i <= 3; i++) {
    try { status = (await fetch(origin() + PATH, { method: 'POST', ...signedReport(o), redirect: 'manual', signal: AbortSignal.timeout(6000) })).status; } catch { status = 0; }
    if (status === 202 || i === 3) return { status, tries: i }; await new Promise((r) => setTimeout(r, pause * i));
  }
  return { status, tries: 3 };
}

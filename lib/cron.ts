import 'server-only';
import { createHash, timingSafeEqual } from 'node:crypto';
const h = (s: string) => createHash('sha256').update(s).digest();
/** True only for our own scheduled jobs. */
export const fromSchedule = (req: Request) => { const secret = process.env.CRON_SECRET; return Boolean(secret) && timingSafeEqual(h(req.headers.get('authorization') ?? ''), h(`Bearer ${secret}`)); };

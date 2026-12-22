import { createHash, timingSafeEqual } from 'node:crypto';
import { NextResponse } from 'next/server';
import { dispatchEmail } from '@/lib/email';
import { serviceDb } from '@/lib/supabase/admin';
export const runtime = 'nodejs'; export const dynamic = 'force-dynamic';
const h = (s: string) => createHash('sha256').update(s).digest();
/** Called every few minutes by netlify/functions/scheduled.mts. Queues meetup reminders, then sends waiting email. */
export async function POST(req: Request) {
  const secret = process.env.CRON_SECRET; if (!secret || !timingSafeEqual(h(req.headers.get('authorization') ?? ''), h(`Bearer ${secret}`))) return NextResponse.json({ error: 'Not allowed' }, { status: 401 });
  const { data: reminders, error } = await serviceDb().rpc('queue_event_reminders'); if (error) return NextResponse.json({ error: 'Reminders failed' }, { status: 500 });
  return NextResponse.json({ reminders, ...(await dispatchEmail()) });
}

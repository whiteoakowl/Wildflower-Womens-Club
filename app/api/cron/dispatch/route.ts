import { NextResponse } from 'next/server';
import { fromSchedule } from '@/lib/cron';
import { dispatchEmail } from '@/lib/email';
import { report } from '@/lib/report';
import { serviceDb } from '@/lib/supabase/admin';
export const runtime = 'nodejs'; export const dynamic = 'force-dynamic';
/** Called every few minutes by netlify/functions/scheduled.mts. Queues meetup reminders, sends waiting email, and tidies up. */
export async function POST(req: Request) {
  if (!fromSchedule(req)) return NextResponse.json({ error: 'Not allowed' }, { status: 401 });
  const db = serviceDb(), { data: reminders, error } = await db.rpc('queue_event_reminders'); if (error) { await report(error.message, 'Meetup reminders'); return NextResponse.json({ error: 'Reminders failed' }, { status: 500 }); }
  await db.rpc('housekeeping'); return NextResponse.json({ reminders, ...(await dispatchEmail()) });
}

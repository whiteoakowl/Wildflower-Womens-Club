import { NextResponse } from 'next/server';
import { makeBackup } from '@/lib/backup';
import { fromSchedule } from '@/lib/cron';
import { report } from '@/lib/report';
export const runtime = 'nodejs'; export const dynamic = 'force-dynamic'; export const maxDuration = 60;
/** Called once a day by netlify/functions/backup.mts. */
export async function POST(req: Request) {
  if (!fromSchedule(req)) return NextResponse.json({ error: 'Not allowed' }, { status: 401 });
  try { return NextResponse.json(await makeBackup()); } catch (e) { await report(e, 'Daily backup'); return NextResponse.json({ error: 'Backup failed' }, { status: 500 }); }
}

import { NextResponse } from 'next/server';
import { runBackups } from '@/lib/backup';
import { fromSchedule } from '@/lib/cron';
import { report } from '@/lib/report';
export const runtime = 'nodejs'; export const dynamic = 'force-dynamic'; export const maxDuration = 60;
/** Called once a day by netlify/functions/backup.mts (?start=backup), and every ten minutes by scheduled.mts to carry on an unfinished run or start an overdue one. */
export async function POST(req: Request) {
  if (!fromSchedule(req)) return NextResponse.json({ error: 'Not allowed' }, { status: 401 });
  const start = new URL(req.url).searchParams.get('start') === 'backup' ? 'backup' : null;
  try { const r = await runBackups({ start }); return NextResponse.json(r ? { kind: r.kind, status: r.status, tables: r.tables_passed, failed: r.tables_failed, report: r.report_status } : { status: 'nothing to do' }); } catch (e) { await report(e, 'Daily backup'); return NextResponse.json({ error: 'Backup failed' }, { status: 500 }); }
}

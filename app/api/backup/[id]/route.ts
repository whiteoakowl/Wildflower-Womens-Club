import { NextResponse } from 'next/server';
import { getViewer } from '@/lib/auth';
import { newestGood, type Run } from '@/lib/backup';
import { serviceDb } from '@/lib/supabase/admin';
export const dynamic = 'force-dynamic';
const no = (error: string, status: number) => NextResponse.json({ error }, { status, headers: { 'Cache-Control': 'no-store' } });
/** Administrators only. /api/backup/newest or /api/backup/ID, with ?part=2 when there is more than one file. Notes the download in the audit log, then hands over a link that works for one minute. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const v = await getViewer(), { id } = await params; if (!v?.isAdmin) return no('Not allowed', 403);
  if (id !== 'newest' && !/^[0-9a-f-]{36}$/.test(id)) return no('Not found', 404);
  const db = serviceDb(), run = id === 'newest' ? await newestGood() : ((await db.from('backups').select('*').eq('id', id).eq('kind', 'backup').eq('status', 'passed').is('removed_at', null).maybeSingle()).data as Run | null), n = Number(new URL(req.url).searchParams.get('part') ?? 1), part = run?.parts[n - 1]; if (!run || !part) return no('Not found', 404);
  const { data } = await db.storage.from('backups').createSignedUrl(part.name, 60, { download: `wilderwyn-backup-${run.started_at.slice(0, 10)}-${n}-of-${run.parts.length}.jsonl.gz` }); if (!data) return no('Not found', 404);
  const log = await db.from('audit_logs').insert({ actor_id: v.id, action: 'download_backup', entity: 'backups', entity_id: run.id }); if (log.error) return no('Try again', 500);
  return NextResponse.redirect(data.signedUrl, { headers: { 'Cache-Control': 'no-store' } });
}

import { NextResponse } from 'next/server';
import { getViewer } from '@/lib/auth';
import { serviceDb } from '@/lib/supabase/admin';
export const dynamic = 'force-dynamic';
/** Administrators only. Notes the download in the audit log, then hands over a link that works for one minute. */
export async function GET(_: Request, { params }: { params: Promise<{ name: string }> }) {
  const v = await getViewer(), { name } = await params; if (!v?.isAdmin) return NextResponse.json({ error: 'Not allowed' }, { status: 403 });
  if (!/^club-[\d-]+\.json\.gz$/.test(name)) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  const db = serviceDb(), { data } = await db.storage.from('backups').createSignedUrl(name, 60, { download: name }); if (!data) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  const log = await db.from('audit_logs').insert({ actor_id: v.id, action: 'download_backup', entity: 'backups', entity_id: name }); if (log.error) return NextResponse.json({ error: 'Try again' }, { status: 500 });
  return NextResponse.redirect(data.signedUrl, { headers: { 'Cache-Control': 'no-store' } });
}

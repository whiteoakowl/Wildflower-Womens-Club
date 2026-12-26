import 'server-only';
import { gzipSync } from 'node:zlib';
import { serviceDb } from '@/lib/supabase/admin';
const KEEP = 14, STEP = 2000;
/** Copies every table into one compressed file in the private "backups" bucket, and keeps the newest fourteen. Photos and passwords are not in it. */
export async function makeBackup() {
  const db = serviceDb(), get = async (fn: string, args = {}) => { const { data, error } = await db.rpc(fn, args); if (error) throw new Error(`Backup, ${fn}: ${error.message}`); return data as any; };
  const names: string[] = await get('backup_tables'), tables: Record<string, any[]> = {};
  const one = async (t: string) => { const rows: any[] = []; for (let at = 0; ; at += STEP) { const part = await get('backup_rows', { p_table: t, p_offset: at, p_limit: STEP }); rows.push(...part); if (part.length < STEP) break; } tables[t] = rows; };
  const queue = [...names]; await Promise.all(Array.from({ length: 6 }, async () => { for (let t; (t = queue.shift());) await one(t); }));
  const at = new Date().toISOString(), name = `club-${at.slice(0, 19).replace(/[:T]/g, '-')}.json.gz`, body = gzipSync(JSON.stringify({ format: 1, at, tables: Object.fromEntries(names.map((n) => [n, tables[n]])) }));
  const box = db.storage.from('backups'), up = await box.upload(name, body, { contentType: 'application/gzip' }); if (up.error) throw new Error(`Backup could not be saved: ${up.error.message}`);
  const old = (await listBackups()).slice(KEEP).map((f) => f.name); if (old.length) await box.remove(old);
  return { name, size: body.length, rows: Object.values(tables).reduce((n, t) => n + t.length, 0) };
}
export async function listBackups() { const { data } = await serviceDb().storage.from('backups').list('', { limit: 100, sortBy: { column: 'name', order: 'desc' } }); return (data ?? []).filter((f) => /^club-[\d-]+\.json\.gz$/.test(f.name)).map((f) => ({ name: f.name, at: f.created_at ?? '', size: Number(f.metadata?.size ?? 0) })); }

// Puts copied photos and other uploads back where they were, when they are missing. Never replaces a file that is there.
// Run it after the tables are back. The copies are read from the project that holds the backups, and may be written to another project.
// Usage: FROM_URL=… FROM_KEY=… TO_URL=… TO_KEY=… node scripts/restore-files.mjs (each KEY is that project's service role key; type them on your own computer only)
import { createHash } from 'node:crypto';
import { gunzipSync } from 'node:zlib';
import { createClient } from '@supabase/supabase-js';
const { FROM_URL, FROM_KEY, TO_URL = FROM_URL, TO_KEY = FROM_KEY } = process.env; if (!FROM_URL || !FROM_KEY) throw new Error('Set FROM_URL and FROM_KEY.');
const o = { auth: { persistSession: false } }, from = createClient(FROM_URL, FROM_KEY, o), to = createClient(TO_URL, TO_KEY, o); let back = 0, there = 0; const bad = [], done = new Set();
for (let at = 0; ; at += 500) {
  const { data, error } = await from.from('backup_files').select('*').order('last_seen_at', { ascending: false }).order('copied_at', { ascending: false }).order('path').range(at, at + 499); if (error) throw error;
  for (const f of data) {
    const place = `${f.bucket}/${f.path}`; if (done.has(place)) continue; done.add(place); // the newest version of each file
    const got = await from.storage.from('backups').download(f.copy); let raw; try { raw = gunzipSync(Buffer.from(await got.data.arrayBuffer())); } catch { bad.push(place); continue; } if (createHash('sha256').update(raw).digest('hex') !== f.sha256) { bad.push(place); continue; }
    const up = await to.storage.from(f.bucket).upload(f.path, raw, { contentType: f.mime_type ?? undefined, upsert: false }); if (!up.error) back++; else if (/exists/i.test(up.error.message)) there++; else bad.push(place);
  }
  if (data.length < 500) break;
}
console.log(`${back} files put back, ${there} were already there, ${bad.length} could not be put back.`); if (bad.length) { console.log(bad.join('\n')); process.exitCode = 1; }

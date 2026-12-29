import 'server-only';
import { createHash } from 'node:crypto';
import { gunzipSync, gzipSync } from 'node:zlib';
import { serviceDb } from '@/lib/supabase/admin';
import { commandCenterReady, tellCommandCenter, type Outcome } from '@/lib/command-center';
import { report, scrub } from '@/lib/report';

// Every file is made of lines, one page of rows each: {"t":"badges","n":2000,"rows":[...]}. Work is done in short steps: whatever is not finished when the time is up is carried on by the next scheduled call.
const PAGE = 1000, PART = 24_000_000, GIVE_UP = 6 * 36e5, FILES = 'storage.objects';
type Part = { name: string; sha: string; bytes: number; first: string; rows: Record<string, number> };
type State = { phase?: 'files' | 'tables' | 'check' | 'load' | 'copies' | 'done'; skip?: string[]; queue?: string[]; after?: unknown; part?: number; line?: number; bad?: string[]; at?: { bucket: string; path: string; version: string } | null };
export type Run = { id: string; kind: 'backup' | 'practice'; status: 'running' | 'passed' | 'failed'; by_hand: boolean; started_at: string; finished_at: string | null; checked_at: string | null; row_counts: Record<string, number>; size_bytes: number; tables_passed: number; tables_failed: number; failures: string[]; error: string | null; source_id: string | null; parts: Part[]; state: State; tries: number; removed_at: string | null; report_status: number | null; report_tries: number };

const sha = (b: Uint8Array) => createHash('sha256').update(b).digest('hex'), add = (l: string[] | undefined, x: string) => [...new Set([...(l ?? []), x])];
const total = (r: Record<string, number>) => Object.values(r).reduce((n, x) => n + x, 0);
/** The backup itself is wrong. Trying the same step again would not help. */
class Damaged extends Error {}

export async function runBackups({ start = null, byHand = false, budget = 20_000 }: { start?: 'backup' | 'practice' | null; byHand?: boolean; budget?: number } = {}): Promise<Run | null> {
  const db = serviceDb(), box = db.storage.from('backups'), end = Date.now() + budget, late = () => Date.now() > end;
  const call = async (fn: string, args = {}) => { const { data, error } = await db.rpc(fn, args); if (error) throw new Error(`${fn}: ${error.message}`); return data as any; };
  let run = (await call('backup_claim', { p_start: start, p_by_hand: byHand }))[0] as Run | undefined; if (!run) { await sendMissed(); return null; }
  const save = async (x: Partial<Run> & { locked_until?: string | null }) => { const { data, error } = await db.from('backups').update(x).eq('id', run!.id).select('*').single(); if (error) throw new Error(`Saving progress: ${error.message}`); run = data as Run; };
  const step = (state: State, x: Partial<Run> = {}) => save({ ...x, state });
  const put = async (name: string, body: Buffer) => { const { error } = await box.upload(name, body, { contentType: 'application/gzip', upsert: true }); if (error) throw new Error(`Saving a file: ${error.message}`); };
  /** Reads a saved file back. A missing or changed file gives null; a connection problem is worth another try. */
  const readBack = async (name: string, want: string) => {
    const { data, error } = await box.download(name); if (error) { const s = Number((error as any).status ?? (error as any).originalError?.status); if (s === 400 || s === 404) return null; throw new Error(`Reading a file back: ${error.message}`); }
    const raw = Buffer.from(await data.arrayBuffer()); return sha(raw) === want ? raw : null;
  };
  const lines = (raw: Buffer) => gunzipSync(raw).toString('utf8').split('\n').filter(Boolean);

  /** Copies uploads that have no copy yet, and reads each one back. */
  const copyFiles = async () => {
    for (;;) {
      const todo: { bucket: string; path: string; version: string; mime_type: string | null }[] = await call('backup_files_todo', { p_skip: run!.state.skip ?? [], p_limit: 20 }); if (!todo.length) return step({ phase: 'tables', queue: await call('backup_tables'), after: null, bad: run!.state.skip?.length ? [FILES] : [] });
      for (const f of todo) {
        if (late()) return;
        const got = await db.storage.from(f.bucket).download(f.path);
        if (got.error) { const still = await db.storage.from(f.bucket).exists(f.path); if (still.data) { await step({ ...run!.state, skip: add(run!.state.skip, `${f.bucket}/${f.path}`) }); } continue; } // removed since the list was made, or unreadable
        const raw = Buffer.from(await got.data.arrayBuffer()), id = sha(raw), name = `files/${id}.gz`, body = gzipSync(raw); await put(name, body);
        const back = await readBack(name, sha(body)); if (!back || sha(gunzipSync(back)) !== id) { await step({ ...run!.state, skip: add(run!.state.skip, `${f.bucket}/${f.path}`) }); continue; }
        const { error } = await db.from('backup_files').upsert({ ...f, copy: name, sha256: id, size_bytes: raw.length, copied_at: new Date().toISOString(), last_seen_at: new Date().toISOString() }); if (error) throw new Error(`Recording a file: ${error.message}`);
      }
    }
  };
  /** Copies every table, a page at a time, into compressed files. */
  const copyTables = async () => {
    let { queue = [], after = null } = run!.state, buf: string[] = [], size = 0, rows: Record<string, number> = {};
    while (queue.length || buf.length) {
      while (queue.length && size < PART && !late()) {
        const t = queue[0], [p] = await call('backup_page', { p_table: t, p_after: after, p_limit: PAGE }) as { page: string; n: number; next: unknown }[], line = `{"t":${JSON.stringify(t)},"n":${p.n},"rows":${p.page}}`;
        buf.push(line); size += line.length; rows[t] = (rows[t] ?? 0) + p.n; if (p.n < PAGE) { queue = queue.slice(1); after = null; } else after = p.next;
      }
      if (buf.length) {
        const body = gzipSync(buf.join('\n') + '\n'), first = JSON.parse(buf[0].slice(0, buf[0].indexOf(',"n"')) + '}').t as string, name = `club-${run!.started_at.slice(0, 19).replace(/[:T]/g, '-')}/part-${String(run!.parts.length + 1).padStart(3, '0')}.jsonl.gz`; await put(name, body);
        const counts = { ...run!.row_counts }; for (const [t, n] of Object.entries(rows)) counts[t] = (counts[t] ?? 0) + n;
        await step({ ...run!.state, queue, after }, { parts: [...run!.parts, { name, sha: sha(body), bytes: body.length, first, rows }], row_counts: counts, size_bytes: run!.size_bytes + body.length }); buf = []; size = 0; rows = {};
      }
      if (late()) break;
    }
    if (!queue.length) await step({ phase: 'check', part: 0, bad: run!.state.bad });
  };
  /** Reads every file back, and compares its checksum and the number of rows of each table. */
  const check = async () => {
    for (let i = run!.state.part ?? 0; i < run!.parts.length; i++) {
      if (late()) return; const p = run!.parts[i], raw = await readBack(p.name, p.sha), seen: Record<string, number> = {}; let bad = run!.state.bad ?? [];
      if (raw) for (const l of lines(raw)) { const x = JSON.parse(l) as { t: string; rows: unknown[] }; seen[x.t] = (seen[x.t] ?? 0) + x.rows.length; }
      for (const t of Object.keys(p.rows)) if (seen[t] !== p.rows[t]) bad = add(bad, t);
      await step({ ...run!.state, part: i + 1, bad });
    }
    await step({ phase: 'done', bad: run!.state.bad }, { checked_at: new Date().toISOString() });
  };
  /** Puts the newest backup into practice tables, compares every row, and removes them. Real tables are never touched. */
  const practice = async () => {
    const src = (await db.from('backups').select('*').eq('id', run!.source_id!).maybeSingle()).data as Run | null; if (!src || src.removed_at) throw new Damaged('The backup to practice with is gone.');
    if (!run!.state.phase) { await call('practice_clear', { p_table: null }); await step({ phase: 'load', part: 0, line: 0, bad: [] }); }
    for (let i = run!.state.part ?? 0; i < src.parts.length; i++) {
      const raw = await readBack(src.parts[i].name, src.parts[i].sha); if (!raw) throw new Damaged(`File ${i + 1} of the backup is damaged or missing.`);
      const all = lines(raw), name = (l?: string) => (l ? (/^\{"t":"([^"]+)"/.exec(l)?.[1] ?? '') : ''), next = i + 1 < src.parts.length ? src.parts[i + 1].first : '';
      for (let n = i === run!.state.part ? (run!.state.line ?? 0) : 0; n < all.length; n++) {
        if (late()) return step({ ...run!.state, part: i, line: n }); const l = all[n], t = name(l), rows = l.slice(l.indexOf('"rows":') + 7, -1); let bad = run!.state.bad ?? [];
        const wrong = await db.rpc('practice_load', { p_table: t, p_rows: rows }); if (wrong.error && !/^[0-9A-Z]{5}$/.test(wrong.error.code ?? '')) throw new Error(`practice_load: ${wrong.error.message}`); const page = JSON.parse(l) as { n: number; rows: unknown[] }; if (wrong.error || wrong.data || page.rows.length !== page.n) bad = add(bad, t);
        if ((n + 1 < all.length ? name(all[n + 1]) : next) !== t) { // the table is complete
          if (!bad.includes(t) && Number(await call('practice_count', { p_table: t })) !== src.row_counts[t]) bad = add(bad, t);
          await step({ ...run!.state, part: i, line: n + 1, bad }, { row_counts: { ...run!.row_counts, [t]: src.row_counts[t] } }); await call('practice_clear', { p_table: t });
        } else if (bad.length !== run!.state.bad?.length) await step({ ...run!.state, bad });
      }
      await step({ ...run!.state, part: i + 1, line: 0 });
    }
    await step({ phase: 'copies', at: null, bad: run!.state.bad });
  };
  /** Once a month, every copied upload is read again as well. */
  const checkCopies = async () => {
    for (;;) {
      const a = run!.state.at; let q = db.from('backup_files').select('bucket, path, version, copy, sha256').order('copy').order('bucket').order('path').order('version').limit(1); if (a) q = q.gt('copy', a.path);
      const { data, error } = await q; if (error) throw new Error(`Listing copied files: ${error.message}`); const f = data[0]; if (!f) break; if (late()) return;
      const got = await box.download(f.copy); let ok = false; if (!got.error) try { ok = sha(gunzipSync(Buffer.from(await got.data.arrayBuffer()))) === f.sha256; } catch { ok = false; }
      await step({ ...run!.state, at: { bucket: '', path: f.copy, version: '' }, bad: ok ? run!.state.bad : add(run!.state.bad, FILES) });
    }
    await step({ phase: 'done', bad: run!.state.bad }, { checked_at: new Date().toISOString() });
  };
  /** Ends the run, tells the Command Center, and only then tidies up. */
  const finish = async (error: string | null) => {
    const bad = run!.state.bad ?? [], tables = Object.keys(run!.row_counts), done = run!.state.phase === 'done', failed = done ? bad.length : Math.max(1, bad.length), good = done ? tables.filter((t) => !bad.includes(t)).length : 0, ok = done && !failed && good > 0;
    if (run!.kind === 'practice') await call('practice_clear', { p_table: null }).catch(() => {});
    await save({ status: ok ? 'passed' : 'failed', finished_at: new Date().toISOString(), tables_passed: good, tables_failed: ok ? 0 : Math.max(1, failed), failures: bad.slice(0, 200), error: ok ? null : (error ?? `Did not match: ${bad.join(', ') || 'nothing was checked'}`).slice(0, 600), locked_until: null });
    const said = await tell(run!); run = { ...run!, report_status: said.status, report_tries: said.tries };
    if (!ok) await report(run!.error, run!.kind === 'backup' ? 'Daily backup' : 'Practice restore'); if (said.tries && said.status !== 202) await report(`The Command Center did not accept a report (answer ${said.status || 'none'}).`, 'Backup report');
    if (ok && run!.kind === 'backup') await tidy().catch((e) => report(e, 'Removing old backups'));
  };
  const tidy = async () => {
    for (const id of (await call('backup_expired')) as string[]) { const { data } = await db.from('backups').select('parts').eq('id', id).single(), names = ((data?.parts ?? []) as Part[]).map((p) => p.name); if (names.length) { const { error } = await box.remove(names); if (error) throw new Error(error.message); } await db.from('backups').update({ removed_at: new Date().toISOString() }).eq('id', id); }
    const old = (await call('backup_files_expired')) as string[]; if (old.length) { const { error } = await box.remove(old); if (error) throw new Error(error.message); await db.from('backup_files').delete().in('copy', old); }
    // Copies made by the first version of this job: one file each at the top of the bucket.
    const { data } = await box.list('', { limit: 100 }), first = (data ?? []).filter((f) => /^club-[\d-]+\.json\.gz$/.test(f.name) && Date.now() - Date.parse(f.created_at ?? '') > 30 * 864e5).map((f) => f.name); if (first.length) await box.remove(first);
  };

  try {
    if (Date.now() - Date.parse(run.started_at) > GIVE_UP) throw new Damaged('It did not finish within six hours.');
    if (run.kind === 'backup' && !run.state.phase) { const b = await db.storage.getBucket('backups'); if (b.error) throw new Error(b.error.message); if (b.data.public) throw new Damaged('The backups bucket is public, so nothing was saved. Make it private in Supabase.'); await step({ phase: 'files', skip: [] }); }
    if (run.state.phase === 'files') await copyFiles();
    if (run.state.phase === 'tables' && !late()) await copyTables();
    if (run.state.phase === 'check' && !late()) await check();
    if (run.kind === 'practice' && (!run.state.phase || run.state.phase === 'load')) await practice();
    if (run.state.phase === 'copies' && !late()) await checkCopies();
    if (run.state.phase === 'done') await finish(null); else await save({ locked_until: null, tries: 0 });
  } catch (e) {
    const why = scrub(e instanceof Error ? e.message : String(e)); console.error('Backup', why);
    // A passing problem gets three tries, ten minutes apart. The work continues where it stopped.
    if (e instanceof Damaged || run.tries >= 2) await finish(why); else await save({ tries: run.tries + 1, error: why, locked_until: null });
  }
  return run;
}
const outcome = (r: Run): Outcome => ({ name: r.kind === 'backup' ? 'Daily backup' : 'Practice restore', passed: r.tables_passed, failed: r.tables_failed, failures: r.failures });
async function tell(r: Run) { const said = await tellCommandCenter(outcome(r)); await serviceDb().from('backups').update({ report_status: said.status, report_tries: said.tries, reported_at: said.status === 202 ? new Date().toISOString() : null }).eq('id', r.id); return said; }
/** A run that ended but was cut off before it could report is reported on the next call. */
async function sendMissed() {
  if (!commandCenterReady()) return; const at = (min: number) => new Date(Date.now() - min * 6e4).toISOString();
  const { data } = await serviceDb().from('backups').select('*').neq('status', 'running').eq('report_tries', 0).gt('finished_at', at(1440)).lt('finished_at', at(2)).order('started_at').limit(3); for (const r of (data ?? []) as Run[]) await tell(r);
}
/** The newest runs, for Admin > Site health. */
export async function recentRuns(n = 12): Promise<Run[]> { const { data, error } = await serviceDb().from('backups').select('*').order('started_at', { ascending: false }).limit(n); if (error) throw new Error(error.message); return data as Run[]; }
export async function newestGood(kind: 'backup' | 'practice' = 'backup'): Promise<Run | null> { const { data } = await serviceDb().from('backups').select('*').eq('kind', kind).eq('status', 'passed').is('removed_at', null).order('started_at', { ascending: false }).limit(1).maybeSingle(); return data as Run | null; }
/** One plain sentence about a run, for the person who pressed the button. */
export function describe(r: Run | null, what: 'backup' | 'practice'): string {
  if (!r) return what === 'practice' ? 'There is no checked backup to practice with yet, or another run is still working. Try again in a few minutes.' : 'Another run is still working. Try again in a few minutes.';
  const center = r.report_status === 202 ? 'Your Command Center accepted the report (202).' : r.report_status === null ? 'The Command Center keys are not set, so nothing was reported.' : `Your Command Center did not accept the report (answer ${r.report_status || 'none'}).`;
  if (r.status === 'running') return r.error ? 'It hit a problem and will try again within ten minutes.' : 'It is still working and will finish by itself. Look here again in ten minutes.';
  if (r.status === 'failed') return `It did not pass: ${r.error} ${center}`;
  return `${r.kind === 'backup' ? 'Saved and checked' : 'Practice restore passed'}: ${r.tables_passed} tables, ${total(r.row_counts).toLocaleString('en-US')} records. ${center}`;
}

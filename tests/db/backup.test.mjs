import '../support/register.mjs';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { gunzipSync, gzipSync } from 'node:zlib';
import { member, anon, service, ok, cleanup, URL_ } from '../support/local.mjs';
import { CENTER, fakes } from '../support/fakes.mjs';
const PORT = 4311; Object.assign(process.env, { BCC_QUALITY_ORIGIN: `http://127.0.0.1:${PORT}`, BCC_QUALITY_KEY_ID: CENTER.key, BCC_QUALITY_SECRET: CENTER.secret });
const { runBackups, newestGood } = await import('../../lib/backup.ts'), { signedReport, tellCommandCenter } = await import('../../lib/command-center.ts');
const box = service.storage.from('backups'), sha = (b) => createHash('sha256').update(b).digest('hex'), get = async (n) => Buffer.from(await (await ok(box.download(n))).arrayBuffer()), row = (id) => ok(service.from('backups').select('*').eq('id', id).single());
const png = (n) => Buffer.concat([Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'), Buffer.from(String(n))]);
let web, m, mod, admin, good; const made = [];
const wipe = async () => { const rows = await ok(service.from('backups').select('parts')); const names = rows.flatMap((r) => r.parts.map((p) => p.name)); if (names.length) await box.remove(names); await ok(service.from('backups').delete().not('id', 'is', null)); };
const finish = async (o) => { let r = await runBackups(o), n = 1; for (; r?.status === 'running' && n < 400; n++) r = await runBackups({ budget: o?.budget }); return { r, n }; };
const center = async () => (await fetch(`http://127.0.0.1:${PORT}/_test/state`)).json(), down = (n) => fetch(`http://127.0.0.1:${PORT}/_test/center`, { method: 'POST', body: JSON.stringify({ down: n }) });
/** A run that has saved its files and is about to check them, with the given files. */
const saved = async (parts, more = {}) => (await ok(service.from('backups').insert({ kind: 'backup', state: { phase: 'check', part: 0, bad: [] }, parts, row_counts: Object.assign({}, ...parts.map((p) => p.rows)), ...more }).select('id').single())).id;
const twin = async (change) => { const [p] = good.parts, name = `club-test-${Date.now()}/part-001.jsonl.gz`; const raw = await change(await get(p.name)); if (raw) await ok(box.upload(name, raw, { contentType: 'application/gzip' })); made.push(name); return { ...p, name, raw }; };
before(async () => { web = await fakes(PORT); await wipe(); [m, mod, admin] = await Promise.all([member('Fern'), member('Mo', { role: 'moderator' }), member('Ann', { role: 'admin' })]); for (const [b, f] of [['member-uploads', 'one.png'], ['avatars', 'two.png']]) await ok(service.storage.from(b).upload(`${m.id}/${f}`, png(b), { contentType: 'image/png' })); });
after(async () => { await wipe(); if (made.length) await box.remove(made); const f = await ok(service.from('backup_files').select('copy, path')); const mine = f.filter((x) => x.path.startsWith(m.id)); if (mine.length) { await box.remove(mine.map((x) => x.copy)); await service.from('backup_files').delete().like('path', m.id + '/%'); } for (const b of ['member-uploads', 'avatars']) await service.storage.from(b).remove([`${m.id}/one.png`, `${m.id}/two.png`]); await cleanup(); web.close(); });

test('a good backup: many short steps, every table, every upload, read back, and reported', async () => {
  const { r, n } = await finish({ start: 'backup', budget: 150 }); assert.equal(r.status, 'passed', r.error); assert.ok(n > 2, `carried on over ${n} steps`); good = r; assert.ok(r.checked_at && r.finished_at && r.size_bytes > 1000); assert.equal(r.report_status, 202);
  const names = await ok(service.rpc('backup_tables')); assert.deepEqual(Object.keys(r.row_counts).sort(), names.sort()); assert.equal(r.tables_passed, names.length); for (const t of ['backups', 'backup_files', 'site_errors']) assert.ok(names.includes(t));
  for (const t of ['badges', 'badge_guide_pages', 'audit_logs']) { const rows = []; for (const p of r.parts) { const raw = await get(p.name); assert.equal(sha(raw), p.sha); for (const l of gunzipSync(raw).toString().split('\n').filter(Boolean)) { const x = JSON.parse(l); if (x.t === t) rows.push(...x.rows); } } assert.equal(rows.length, r.row_counts[t]); assert.equal(new Set(rows.map((x) => x.id)).size, rows.length, 'no row twice'); if (t !== 'audit_logs') assert.equal((await service.from(t).select('*', { count: 'exact', head: true })).count, rows.length, t); }
  const f = await ok(service.from('backup_files').select('*').like('path', m.id + '/%')); assert.equal(f.length, 2); for (const x of f) assert.deepEqual(gunzipSync(await get(x.copy)), png(x.bucket)); const [u] = (await center()).reports.slice(-1); assert.deepEqual(u, { code: 202, body: { version: '1.0.0', category: 'backup', name: 'Daily backup', passed: names.length, failed: 0, skipped: 0 } });
  const all = (await Promise.all(r.parts.map((p) => get(p.name)))).map((x) => gunzipSync(x).toString()).join(''); for (const w of ['encrypted_password', 'refresh_token', 'confirmation_token']) assert.ok(!all.includes(`"${w}"`), w);
});
test('nobody but the server can see, start, or open a backup', async () => {
  for (const c of [anon(), m.db, mod.db, admin.db]) {
    for (const t of ['backups', 'backup_files']) { const r = await c.from(t).select('*'); assert.ok(r.error || !r.data.length, t); assert.ok((await c.from(t).insert({}).select()).error, t); }
    for (const [f, a] of [['backup_tables', {}], ['backup_page', { p_table: 'orders', p_after: null, p_limit: 1 }], ['backup_files_todo', { p_skip: [], p_limit: 1 }], ['backup_claim', { p_start: 'backup', p_by_hand: true }], ['backup_expired', {}], ['backup_files_expired', {}], ['practice_load', { p_table: 'badges', p_rows: '[]' }], ['practice_count', { p_table: 'badges' }], ['practice_clear', { p_table: null }]]) assert.ok((await c.rpc(f, a)).error, f);
    assert.equal((await c.storage.from('backups').list()).data?.length ?? 0, 0); assert.ok((await c.storage.from('backups').download(good.parts[0].name)).error); assert.ok((await c.storage.from('backups').createSignedUrl(good.parts[0].name, 60)).error);
  }
  assert.equal((await ok(service.storage.getBucket('backups'))).public, false); assert.ok(!(await fetch(`${URL_}/storage/v1/object/public/backups/${good.parts[0].name}`)).ok); assert.ok((await service.rpc('backup_page', { p_table: 'pg_authid', p_after: null, p_limit: 1 })).error);
});
test('practice restore: a table split over several files is put back whole', async () => { assert.ok(good.parts.length > 1); const { r } = await finish({ start: 'practice' }); assert.equal(r.status, 'passed', r.error); assert.deepEqual(r.row_counts, good.row_counts); });
test('a backup in one go is one file', async () => { good = (await finish({ start: 'backup' })).r; assert.equal(good.status, 'passed', good.error); assert.equal(good.parts.length, 1); });
test('a damaged, missing, or short file is noticed, and the failure is reported', async () => {
  const flip = await twin((b) => { const c = Buffer.from(b); c[c.length >> 1] ^= 1; return c; }), gone = await twin(() => null), short = await twin((b) => { const l = gunzipSync(b).toString().split('\n'); const i = l.findIndex((x) => x.startsWith('{"t":"badges"')), x = JSON.parse(l[i]); x.rows.pop(); l[i] = JSON.stringify(x); return gzipSync(l.join('\n')); });
  for (const [p, want] of [[flip, 'badges'], [gone, 'badges'], [{ ...short, sha: sha(short.raw) }, 'badges']]) { const { raw, ...part } = p, id = await saved([part]); await finish(); const r = await row(id); assert.equal(r.status, 'failed'); assert.ok(r.failures.includes(want)); assert.ok(r.tables_failed >= 1 && r.error); const [u] = (await center()).reports.slice(-1); assert.equal(u.code, 202); assert.equal(u.body.failed, r.tables_failed); assert.ok(u.body.failures.length <= 25 && u.body.failures.every((x) => /^[a-z_.]+$/.test(x))); }
  assert.equal((await newestGood()).id, good.id, 'a failed backup is never the newest good one');
});
test('practice restore: every row matches, real tables are untouched, and nothing is left behind', async () => {
  const look = async () => JSON.stringify(await Promise.all(['badges', 'badge_requirements', 'user_roles', 'profiles'].map(async (t) => sha(JSON.stringify((await ok(service.rpc('backup_page', { p_table: t, p_after: null, p_limit: 5000 }))).map((x) => x.page)))))), was = await look();
  const { r, n } = await finish({ start: 'practice', budget: 400 }); assert.equal(r.status, 'passed', r.error); assert.ok(n > 1); assert.equal(r.source_id, good.id); assert.equal(r.tables_passed, good.tables_passed); assert.deepEqual(r.row_counts, good.row_counts); assert.equal(await look(), was); assert.ok((await service.rpc('practice_count', { p_table: 'badges' })).error, 'practice tables are gone');
  const [u] = (await center()).reports.slice(-1); assert.equal(u.body.name, 'Practice restore'); assert.equal(u.body.passed, good.tables_passed);
});
test('practice restore: a changed row, a doubled row, and a damaged file all fail', async () => {
  const edit = (fn) => twin((b) => gzipSync(gunzipSync(b).toString().split('\n').map((l) => { if (!l.startsWith('{"t":"award_rules"') && !l.startsWith('{"t":"awards"')) return l; const x = JSON.parse(l); fn(x); return JSON.stringify(x); }).join('\n')));
  const cases = [[await edit((x) => { if (x.t === 'awards') x.rows[0].name = null; }), 'awards'], [await edit((x) => { if (x.t === 'awards') x.rows.push(x.rows[0]); }), 'awards'], [await twin((b) => b.subarray(0, b.length - 40)), null]];
  for (const [{ raw, ...p }, want] of cases) { const id = await saved([{ ...p, sha: want ? sha(raw) : p.sha }], { status: 'passed', state: { phase: 'done' }, finished_at: new Date().toISOString(), report_tries: 1 }), { r } = await finish({ start: 'practice' }); assert.equal(r.source_id, id); assert.equal(r.status, 'failed'); if (want) assert.deepEqual(r.failures, [want]); assert.ok(r.tables_failed >= 1); await ok(service.from('backups').delete().eq('id', id)); }
});
test('reports: signed exactly as asked, tried three times, and a refusal never fails the backup', async () => {
  const s = signedReport({ name: 'Daily backup', passed: 42, failed: 0 }, 1767000000000, 'abcdefgh12345678'); assert.equal(s.body, '{"version":"1.0.0","category":"backup","name":"Daily backup","passed":42,"failed":0,"skipped":0}'); assert.match(s.headers['X-BCC-Signature'], /^v1=[0-9a-f]{64}$/);
  await down(2); assert.deepEqual(await tellCommandCenter({ name: 'Daily backup', passed: 1, failed: 0 }, 5), { status: 202, tries: 3 });
  await down(3); const { r } = await finish({ start: 'backup' }); assert.equal(r.status, 'passed'); assert.equal(r.report_status, 503); assert.equal(r.report_tries, 3); await service.from('site_errors').delete().eq('place', 'Backup report');
  const right = process.env.BCC_QUALITY_SECRET; process.env.BCC_QUALITY_SECRET = 'wrong'; assert.equal((await tellCommandCenter({ name: 'Daily backup', passed: 1, failed: 0 }, 5)).status, 401); process.env.BCC_QUALITY_SECRET = '';
  assert.deepEqual(await tellCommandCenter({ name: 'Daily backup', passed: 1, failed: 0 }, 5), { status: null, tries: 0 }); process.env.BCC_QUALITY_SECRET = right;
  await ok(service.from('backups').update({ report_tries: 0, report_status: null, finished_at: new Date(Date.now() - 3e5).toISOString() }).eq('id', r.id)); while (await runBackups()); assert.equal((await row(r.id)).report_status, 202, 'a report that was cut off is sent later');
});
test('an unfinished run is given up after six hours, and only one runs at a time', async () => {
  const id = await saved(good.parts, { started_at: new Date(Date.now() - 7 * 36e5).toISOString(), locked_until: new Date(Date.now() + 6e4).toISOString() }); assert.equal(await runBackups({ start: 'backup' }), null); await ok(service.from('backups').update({ locked_until: null }).eq('id', id)); const r = await runBackups(); assert.equal(r.id, id); assert.equal(r.status, 'failed'); assert.match(r.error, /six hours/); assert.ok(r.tables_failed >= 1); assert.equal(r.tables_passed, 0);
});
test('old copies: 30 days, then the first of each month for a year, and never the newest good one', async () => {
  await wipe(); const at = (d) => new Date(d).toISOString(), now = new Date(), day = (n) => at(Date.now() - n * 864e5), month = (n, d) => at(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - n, d, 8)), put = async (started_at, status = 'passed') => (await ok(service.from('backups').insert({ kind: 'backup', status, started_at }).select('id').single())).id, gone = async () => new Set(await ok(service.rpc('backup_expired')));
  const only = await put(day(500)); assert.equal((await gone()).size, 0, 'the only good one stays, however old'); await put(day(1), 'failed'); assert.equal((await gone()).size, 0);
  const keep = [await put(day(2)), await put(day(29)), await put(month(3, 1)), await put(month(8, 1))], drop = [only, await put(month(3, 2)), await put(month(3, 20)), await put(month(14, 1)), await put(day(45), 'failed')], g = await gone(); for (const k of keep) assert.ok(!g.has(k)); for (const d of drop) assert.ok(g.has(d));
});
test('uploads can be put back from their copies', async () => {
  const p = `${m.id}/one.png`; await ok(service.storage.from('member-uploads').remove([p])); const out = execFileSync('node', ['scripts/restore-files.mjs'], { env: { ...process.env, FROM_URL: URL_, FROM_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY } }).toString(); assert.match(out, /1 files put back, \d+ were already there, 0 could not/); assert.deepEqual(Buffer.from(await (await ok(service.storage.from('member-uploads').download(p))).arrayBuffer()), png('member-uploads'));
});

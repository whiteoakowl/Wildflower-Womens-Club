import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { cleanup, member, newBadge, ok, refused, service, subscribe } from '../support/local.mjs';
const made = []; after(async () => { await service.from('badges').delete().in('slug', made); await cleanup(); });
const sample = () => { const x = JSON.parse(readFileSync('content/expansion/build/gardening-and-homesteading.json', 'utf8'))[0], slug = `t-${randomUUID().slice(0, 8)}`; made.push(slug); return { ...x, slug, name: `Test ${slug}` }; };
test('only an administrator can add badges, and a badge that exists is left alone', async () => {
  const a = await member('Ann', { role: 'admin' }), m = await member('Fern'), mod = await member('Mo', { role: 'moderator' }), x = sample();
  for (const w of [m, mod]) { assert.ok(await refused(w.db.rpc('install_badges', { p_badges: [x] }))); assert.ok(await refused(w.db.rpc('set_order', { p_kind: 'badges', p_ids: [] }))); }
  assert.equal(await ok(a.db.rpc('install_badges', { p_badges: [x] })), 1); const b = await ok(service.from('badges').select('id, status, requirements:badge_requirements(id), guide:badge_guides(status, pages:badge_guide_pages(id)), assets:digital_patch_assets(thread_colors, production_notes)').eq('slug', x.slug).single()), g = Array.isArray(b.guide) ? b.guide[0] : b.guide;
  assert.equal(b.status, 'published'); assert.equal(b.requirements.length, x.requirements.length); assert.equal(g.status, 'published'); assert.equal(g.pages.length, x.pages.length); assert.ok(b.assets[0].production_notes); const threads = (w) => ok(w.db.from('digital_patch_assets').select('thread_colors').eq('badge_id', b.id)); assert.equal((await threads(a)).length, 1); assert.deepEqual(await threads(m), []);
  await ok(service.from('badges').update({ name: 'My own name' }).eq('id', b.id)); assert.equal(await ok(a.db.rpc('install_badges', { p_badges: [x] })), 0); assert.equal((await ok(service.from('badges').select('name').eq('id', b.id).single())).name, 'My own name'); assert.equal((await ok(service.from('badge_requirements').select('id').eq('badge_id', b.id))).length, x.requirements.length);
  assert.match((await a.db.rpc('install_badges', { p_badges: [{ ...sample(), category: 'nowhere' }] })).error.message, /category nowhere is missing/); assert.match((await a.db.rpc('install_badges', { p_badges: Array(41).fill(x) })).error.message, /40/);
});
test('uploading a new version replaces the one in use, members see only that one, and an older one can come back', async () => {
  const a = await member('Ann', { role: 'admin' }), m = await member('Fern'), paid = await member('Ivy'), b = await newBadge('self'); await subscribe(paid.id);
  const add = (n) => ok(a.db.from('badge_resources').insert({ badge_id: b.id, title: `Guide ${n}`, kind: 'pdf', replaces: 'guide', file_path: `t/${n}.pdf` }).select('id, version, is_current').single()), one = await add(1), two = await add(2); assert.deepEqual([one.version, two.version, two.is_current], [1, 2, true]);
  const seen = async (w) => (await ok(w.db.from('badge_resources').select('id').eq('badge_id', b.id))).map((r) => r.id); assert.deepEqual(await seen(paid), [two.id]); assert.deepEqual(await seen(m), []);
  await ok(a.db.from('badge_resources').update({ is_current: true }).eq('id', one.id)); assert.deepEqual(await seen(paid), [one.id]); assert.ok(await refused(paid.db.from('badge_resources').insert({ badge_id: b.id, title: 'x', kind: 'link', url: 'https://example.test' }).select('id')));
  assert.ok((await a.db.from('badge_resources').insert({ badge_id: b.id, title: 'No file', kind: 'pdf', replaces: 'guide' })).error, 'a stand-in needs a file');
});

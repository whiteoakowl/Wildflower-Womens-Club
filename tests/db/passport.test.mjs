import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { member, anon, service, ok, refused, cleanup } from '../support/local.mjs';
let a, b, mod, admin, once, many; const today = new Date().toISOString().slice(0, 10), mine = [];
before(async () => {
  [a, b, mod, admin] = await Promise.all([member('Ada'), member('Bea'), member('Mo', { role: 'moderator' }), member('Ann', { role: 'admin' })]); const c = await ok(service.from('adventure_categories').select('id').limit(1).single());
  [once, many] = await ok(service.from('adventure_experiences').insert([false, true].map((is_repeatable) => ({ category_id: c.id, slug: 't-' + randomUUID().slice(0, 8), title: 'Test adventure', is_repeatable, status: 'published' }))).select('*')); mine.push(once.id, many.id);
});
after(async () => { await cleanup(); await service.from('adventure_experiences').delete().in('id', mine); });
const done = (m, e, x = {}) => m.db.from('member_completed_experiences').insert({ user_id: m.id, experience_id: e.id, completed_on: today, ...x }).select('*').single();

test('all 135 experiences are there, each with its own stamp, patch, and picture', async () => {
  const cats = JSON.parse(readFileSync('content/passport/experiences.json')), all = cats.flatMap((c) => c.list); assert.deepEqual(cats.map((c) => c.list.length), [20, 15, 15, 15, 15, 15, 15, 15, 10]); assert.equal(new Set(all.map((e) => e.title)).size, 135);
  for (const k of ['stamp_path', 'patch_path', 'patch_print_path', 'art_path']) { assert.equal(new Set(all.map((e) => e[k])).size, 135, k); for (const e of all) assert.ok(existsSync('public' + e[k]), e[k]); }
  const rows = await ok(anon().from('adventure_experiences').select('title').in('slug', all.map((e) => e.slug))); assert.deepEqual(rows.map((r) => r.title).sort(), all.map((e) => e.title).sort()); for (const e of all) assert.ok(e.requirements.length && e.alternative && e.ways.length && e.places.length, e.title);
});
test('each member has one passport with its own number', async () => {
  const [x, y, z] = [await ok(a.db.rpc('open_passport')), await ok(a.db.rpc('open_passport')), await ok(b.db.rpc('open_passport'))]; assert.equal(x.number, y.number); assert.notEqual(x.number, z.number); assert.match(x.number, /^WAP-\d{6}$/); assert.ok((await anon().rpc('open_passport')).error);
  assert.ok(await refused(a.db.from('member_adventure_passports').update({ number: 'WAP-1' }).eq('user_id', a.id).select())); assert.ok((await a.db.from('member_adventure_passports').insert({ user_id: b.id, number: 'x' })).error);
});
test('passports, wishlists, memories, and photos are private, even from staff', async () => {
  const c = await ok(done(a, many, { journal: 'mine', location: 'Knoxville' })); await ok(a.db.from('member_adventure_photos').insert({ completion_id: c.id, user_id: a.id, path: `${a.id}/p.jpg` }).select()); await ok(a.db.from('member_adventure_wishlist').insert({ user_id: a.id, experience_id: once.id }).select());
  for (const t of ['member_adventure_passports', 'member_adventure_wishlist', 'member_completed_experiences', 'member_adventure_photos']) { assert.ok((await ok(a.db.from(t).select('*').eq('user_id', a.id))).length, t); for (const m of [b, mod, admin]) { assert.equal((await ok(m.db.from(t).select('*').eq('user_id', a.id))).length, 0, t); assert.ok(await refused(m.db.from(t).delete().eq('user_id', a.id).select()), t); } assert.ok((await anon().from(t).select('*')).error, t); }
  assert.ok(await refused(b.db.from('member_completed_experiences').update({ journal: 'x' }).eq('id', c.id).select())); assert.ok((await done(b, many, { user_id: a.id })).error); assert.ok((await b.db.from('member_adventure_photos').insert({ completion_id: c.id, user_id: b.id, path: `${b.id}/p.jpg` })).error, "adding to someone else's memory");
  const d = await ok(done(b, many)); assert.ok((await b.db.from('member_adventure_photos').insert({ completion_id: d.id, user_id: b.id, path: `${a.id}/p.jpg` })).error, "using someone else's photo");
});
test('completing takes it off the wishlist, repeats when allowed, and keeps honest dates', async () => {
  await a.db.from('member_adventure_wishlist').upsert({ user_id: a.id, experience_id: once.id }); const c = await ok(done(a, once)); assert.equal((await ok(a.db.from('member_adventure_wishlist').select('*').eq('experience_id', once.id))).length, 0);
  assert.match((await done(a, once)).error.message, /already in your passport/); await ok(done(a, many)); assert.match((await done(a, many, { completed_on: '2099-01-01' })).error.message, /not happened yet/);
  const e = await ok(a.db.from('member_completed_experiences').update({ experience_id: many.id, notes: 'n' }).eq('id', c.id).select('*').single()); assert.equal(e.experience_id, once.id, 'a memory cannot be moved to another experience');
  await ok(a.db.from('member_adventure_photos').insert(Array.from({ length: 12 }, (_, i) => ({ completion_id: c.id, user_id: a.id, path: `${a.id}/${i}.jpg` }))).select()); assert.match((await a.db.from('member_adventure_photos').insert({ completion_id: c.id, user_id: a.id, path: `${a.id}/z.jpg` })).error.message, /12 photos/);
});
test('retired experiences stay with members who completed them and nobody else', async () => {
  await ok(service.from('adventure_experiences').update({ status: 'archived' }).eq('id', once.id).select()); const seen = async (m) => (await ok(m.db.from('adventure_experiences').select('id').eq('id', once.id))).length;
  assert.equal(await seen(a), 1); assert.equal(await seen(b), 0); assert.equal(await seen(admin), 1); assert.ok((await done(b, once)).error, 'completing a retired experience');
});
test('only administrators change content, and statistics are counts for staff', async () => {
  for (const m of [a, mod]) { assert.ok(await refused(m.db.from('adventure_experiences').update({ title: 'Hacked' }).eq('id', many.id).select())); assert.ok((await m.db.from('adventure_categories').insert({ slug: 'x', name: 'x' })).error); assert.ok((await m.db.from('adventure_downloads').insert({ title: 'x', file_path: 'x' })).error); }
  assert.ok((await a.db.rpc('adventure_stats')).error); assert.ok((await anon().rpc('adventure_stats')).error); const s = (await ok(admin.db.rpc('adventure_stats'))).find((x) => x.experience_id === many.id); assert.deepEqual(Object.keys(s).sort(), ['completions', 'experience_id', 'members', 'wishes']); assert.equal(s.members, 2); assert.equal(s.completions, 3);
  assert.equal((await ok(admin.db.from('adventure_experiences').update({ why: 'Because' }).eq('id', many.id).select())).length, 1);
});

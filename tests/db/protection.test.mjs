import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { member, anon, service, ok, refused, cleanup } from '../support/local.mjs';
let a, mod, admin, forum; before(async () => { [a, mod, admin] = await Promise.all([member('Ada', { paid: true }), member('Mo', { role: 'moderator' }), member('Ann', { role: 'admin' })]); forum = (await ok(service.from('forums').select('id').eq('status', 'open').limit(1).single())).id; }); after(cleanup);
const old = (id, days) => ok(service.from('profiles').update({ created_at: new Date(Date.now() - days * 864e5).toISOString() }).eq('id', id));

test('accounts can only be made through the site: no ticket, a borrowed ticket, or a used ticket is refused', async () => {
  const e = `gate-${Date.now()}@example.test`, up = async (email, ticket) => (await anon().auth.signUp({ email, password: 'wildflower-1234', options: { data: { display_name: 'Gate', ticket } } })), t = await ok(service.rpc('signup_ticket', { p_email: e }));
  assert.ok((await up(e)).error); assert.ok((await up('x' + e, t)).error); const good = await up(e, t); assert.equal(good.error, null); await service.auth.admin.deleteUser(good.data.user.id); assert.ok((await up(e, t)).error);
  assert.match((await service.rpc('signup_ticket', { p_email: 'Someone@Box.Mailinator.com' })).error.message, /cannot be used/); assert.ok((await a.db.rpc('signup_ticket', { p_email: e })).error); assert.ok((await anon().rpc('signup_ticket', { p_email: e })).error);
});
test('only an administrator keeps the block list, and entries are tidied', async () => {
  assert.ok(await refused(a.db.from('blocked_emails').insert({ address: 'x.test' }).select())); assert.equal((await a.db.from('blocked_emails').select('*')).data?.length ?? 0, 0); assert.ok(await refused(mod.db.from('blocked_emails').insert({ address: 'x.test' }).select()));
  const r = await ok(admin.db.from('blocked_emails').insert({ address: ' @Bad-Box.test ' }).select().single()); assert.equal(r.address, 'bad-box.test'); assert.ok((await service.rpc('signup_ticket', { p_email: 'q@bad-box.test' })).error); assert.equal((await service.rpc('signup_ticket', { p_email: 'q@notbad-box.test' })).error, null); await ok(admin.db.from('blocked_emails').delete().eq('id', r.id));
});
test('links cannot be added by editing, or hidden in a new member’s name and introduction', async () => {
  const p = await ok(a.db.from('forum_posts').insert({ forum_id: forum, author_id: a.id, kind: 'discussion', title: 'Hello', body: 'A clean first post' }).select('id').single()), edit = (body) => a.db.from('forum_posts').update({ body }).eq('id', p.id).select('id');
  assert.match((await edit('buy at pills.shop and also www.pills.xyz')).error.message, /links/); assert.equal((await ok(edit('A clean first post, with my notes at example.com'))).length, 1);
  const me = (x) => a.db.from('profiles').update(x).eq('id', a.id).select('id'); assert.match((await me({ display_name: 'www.pills.shop' })).error.message, /web address/); assert.match((await me({ bio: 'See https://pills.shop' })).error.message, /web addresses/); await ok(me({ display_name: 'Dr. Ada B.', bio: 'I sew. I garden. I hike.' }));
  await old(a.id, 30); await ok(me({ bio: 'My sewing notes: example.com' }));
});
test('other things members send have limits too', async () => {
  let hit; for (let i = 0; i < 7 && !hit; i++) hit = (await a.db.from('badge_requests').insert({ user_id: a.id, name: `Idea ${i}`, description: 'A badge idea' })).error; assert.match(hit.message, /too quickly/);
});
test('removing a spam account: staff only, never staff accounts, and everything it posted is hidden', async () => {
  const s = await member('Spammy', { paid: true }); await ok(s.db.from('forum_posts').insert({ forum_id: forum, author_id: s.id, kind: 'discussion', title: 'Deal', body: 'Great deal here' })); assert.ok((await a.db.rpc('remove_spammer', { p_user: s.id })).error); assert.ok((await mod.db.rpc('remove_spammer', { p_user: admin.id })).error);
  assert.equal(await ok(mod.db.rpc('remove_spammer', { p_user: s.id })), 1); assert.equal((await ok(a.db.from('forum_posts').select('id').eq('author_id', s.id))).length, 0); assert.ok((await s.db.from('forum_posts').insert({ forum_id: forum, author_id: s.id, kind: 'discussion', title: 'Again', body: 'Another great deal' })).error);
});
test('problems are recorded once each, administrators are told once, and members see none of it', async () => {
  const say = (n) => ok(service.rpc('record_site_error', { p_message: `Test fault ${n}`, p_place: 'GET /test-fault' })), read = async (c) => (await c.from('site_errors').select('*').eq('place', 'GET /test-fault')).data ?? []; await service.from('site_errors').delete().eq('place', 'GET /test-fault');
  await say(1); await say(2); const [r] = await read(admin.db); assert.equal(r.times, 2); assert.equal((await read(a.db)).length + (await read(mod.db)).length + (await read(anon())).length, 0); assert.ok((await a.db.rpc('record_site_error', { p_message: 'x', p_place: 'y' })).error);
  assert.ok((await ok(admin.db.from('notifications').select('id').eq('kind', 'site_error').eq('body', 'GET /test-fault'))).length <= 1); await ok(admin.db.from('site_errors').update({ resolved_at: new Date().toISOString() }).eq('id', r.id)); await say(3); assert.equal((await read(admin.db))[0].resolved_at, null, 'comes back if it happens again'); await service.from('site_errors').delete().eq('id', r.id);
});
test('backups: the server only, every table, and never a password', async () => {
  for (const c of [anon(), a.db, mod.db, admin.db]) { assert.ok((await c.rpc('backup_tables')).error); assert.ok((await c.rpc('backup_rows', { p_table: 'orders', p_offset: 0, p_limit: 1 })).error); assert.equal((await c.storage.from('backups').list()).data?.length ?? 0, 0); assert.ok((await c.storage.from('backups').upload('x.json.gz', new Blob(['x'], { type: 'application/gzip' }))).error); }
  const names = await ok(service.rpc('backup_tables')); for (const t of ['auth.users', 'profiles', 'orders', 'earned_badges', 'badge_guide_pages', 'member_completed_experiences']) assert.ok(names.includes(t), t); const [u] = await ok(service.rpc('backup_rows', { p_table: 'auth.users', p_offset: 0, p_limit: 1 })); assert.ok(u.email); assert.ok(!Object.keys(u).some((k) => /password|token/.test(k))); assert.ok((await service.rpc('backup_rows', { p_table: 'pg_authid', p_offset: 0, p_limit: 1 })).error);
});

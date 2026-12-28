import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { member, anon, service, ok, refused, newBadge, doSteps, cleanup, PASSWORD } from '../support/local.mjs';
let a, b, mod, admin; before(async () => { [a, b, mod, admin] = await Promise.all([member('Ada'), member('Bea'), member('Mo', { role: 'moderator' }), member('Ann', { role: 'admin' })]); }); after(cleanup);

test('visitors cannot read private tables', async () => {
  for (const t of ['profiles', 'user_preferences', 'journals', 'journal_entries', 'subscriptions', 'membership_payments', 'orders', 'order_items', 'notifications', 'forum_posts', 'forum_comments', 'event_private_details', 'event_rsvps', 'badge_progress', 'progress_files', 'badge_submissions', 'badge_requests', 'custom_badge_proposals', 'forum_reports', 'blocked_users', 'certificates', 'downloads', 'order_notes'])
    assert.ok(await refused(anon().from(t).select('*').limit(1)), t);
  for (const t of ['stripe_events', 'email_outbox', 'audit_logs', 'contact_messages', 'user_roles', 'badge_quiz_questions']) assert.ok((await anon().from(t).select('*').limit(1)).error, t);
});
test('visitors cannot write to the catalogue', async () => {
  for (const t of ['badges', 'products', 'site_settings', 'membership_plans', 'awards', 'forums']) assert.ok((await anon().from(t).insert({}).select()).error, t);
});
test('members cannot give themselves power, money, or achievements', async () => {
  const bd = await newBadge('self'), plan = await ok(service.from('membership_plans').select('id').limit(1).single());
  assert.ok((await a.db.from('user_roles').insert({ user_id: a.id, role: 'admin' })).error);
  assert.ok((await a.db.from('subscriptions').insert({ user_id: a.id, plan_id: plan.id, stripe_subscription_id: 'sub_fake', status: 'active' })).error);
  assert.ok((await a.db.from('earned_badges').insert({ user_id: a.id, badge_id: bd.id, badge_name: 'x', method: 'self' })).error);
  assert.ok((await a.db.from('certificates').insert({ user_id: a.id, kind: 'badge', title: 'x', recipient_name: 'x', certificate_number: 'x' })).error);
  assert.ok((await a.db.from('badge_progress').insert({ user_id: a.id, badge_id: bd.id, status: 'completed' })).error);
  for (const patch of [{ suspended_until: null }, { stripe_customer_id: 'cus_x' }, { deleted_at: null }]) assert.ok((await a.db.from('profiles').update(patch).eq('id', a.id)).error, JSON.stringify(patch));
  for (const t of ['badges', 'badge_requirements', 'products', 'product_variants', 'inventory', 'membership_plans', 'site_settings', 'email_templates', 'awards', 'announcements']) assert.ok(await refused(a.db.from(t).delete().not(t === 'inventory' ? 'variant_id' : ['site_settings', 'email_templates'].includes(t) ? 'key' : 'id', 'is', null).select()), t);
});
test('privileged functions refuse members, and billing functions refuse everyone but the server', async () => {
  const z = a.id, calls = [['set_member_role', { p_user: z, p_role: 'admin', p_grant: true }], ['admin_award_badge', { p_user: z, p_badge: z }], ['admin_member_email', { p_user: b.id }], ['admin_find_member', { p_email: b.email }], ['set_member_suspension', { p_user: b.id, p_until: null, p_reason: null }], ['create_patch_products', { p_price_cents: 500, p_quantity: 1 }], ['review_organizer', { p_user: z, p_status: 'approved', p_note: null }]];
  for (const [f, args] of calls) assert.ok((await a.db.rpc(f, args)).error, f);
  for (const f of ['set_member_role', 'admin_member_email', 'admin_award_badge']) assert.ok((await mod.db.rpc(f, calls.find((c) => c[0] === f)[1])).error, 'moderator ' + f);
  const server = [['create_order_once', { p_user: z, p_email: 'x', p_items: [], p_key: z }], ['create_order', { p_user: z, p_email: 'x', p_items: [] }], ['expire_order', { p_order: z }], ['sync_subscription', { p_user: z, p_sub: 's', p_price: 'p', p_status: 'active', p_start: null, p_end: null, p_cancel_at_end: false, p_canceled_at: null, p_event_at: new Date() }], ['apply_order_refund', { p_payment_intent: 'x', p_refunded: 1 }], ['claim_emails', { p_limit: 1 }], ['queue_event_reminders', {}], ['check_rate_limit', { p_bucket: 'x', p_max: 1, p_seconds: 1 }]];
  for (const [f, args] of server) for (const c of [anon(), a.db, admin.db]) assert.match((await c.rpc(f, args)).error?.message ?? '', /permission denied/, f);
});
test('journals are private, even from staff', async () => {
  const j = await ok(a.db.from('journals').select('id').limit(1).single()); await ok(a.db.from('journal_entries').insert({ user_id: a.id, journal_id: j.id, title: 'Secret', body: 'mine', entry_date: '2026-05-01' }));
  for (const m of [b, mod, admin]) assert.equal((await ok(m.db.from('journal_entries').select('id').eq('user_id', a.id))).length, 0);
  assert.ok((await b.db.from('journal_entries').insert({ user_id: b.id, journal_id: j.id, title: 'x', body: 'x', entry_date: '2026-05-01' })).error, 'writing into another journal');
  const mine = await ok(b.db.from('journals').select('id').limit(1).single()); assert.ok((await b.db.from('journal_entries').insert({ user_id: b.id, journal_id: mine.id, title: 'x', body: 'x', entry_date: '2026-05-01', photo_paths: [`${a.id}/photo.jpg`] })).error, "claiming someone else's photo");
});
test('files: own folder only; staff open review files but never journal photos', async () => {
  const jpg = new Blob([new Uint8Array([255, 216, 255, 224])], { type: 'image/jpeg' }), up = (m, p, bucket = 'member-uploads') => m.db.storage.from(bucket).upload(p, jpg, { contentType: 'image/jpeg' });
  assert.equal((await up(a, `${a.id}/journal.jpg`)).error, null); assert.equal((await up(a, `${a.id}/work.jpg`)).error, null);
  assert.ok((await up(b, `${a.id}/sneaky.jpg`)).error); assert.ok((await up(a, `${a.id}/x.jpg`, 'badge-artwork')).error); assert.ok((await a.db.storage.from('member-uploads').upload(`${a.id}/x.html`, new Blob(['<b>'], { type: 'text/html' }), { contentType: 'text/html' })).error);
  const bd = await newBadge('review'), pid = await doSteps(a, bd); await ok(a.db.from('progress_files').insert({ progress_id: pid, user_id: a.id, file_path: `${a.id}/work.jpg`, file_name: 'work.jpg', mime_type: 'image/jpeg' }));
  const can = async (m, f) => !(await m.db.storage.from('member-uploads').download(`${a.id}/${f}`)).error;
  assert.deepEqual([await can(a, 'journal.jpg'), await can(b, 'work.jpg'), await can(mod, 'work.jpg'), await can(mod, 'journal.jpg'), await can(admin, 'journal.jpg')], [true, false, true, false, false]);
  assert.ok((await anon().storage.from('member-uploads').download(`${a.id}/work.jpg`)).error); await a.db.storage.from('member-uploads').remove([`${a.id}/journal.jpg`, `${a.id}/work.jpg`]);
});
test('the member directory honours privacy choices', async () => {
  await ok(a.db.from('profiles').update({ bio: 'hello', city: 'Knoxville', state_code: 'TN', show_location: false, visibility: 'members' }).eq('id', a.id)); const see = async (c) => ok(c.from('member_directory').select('*').eq('id', a.id).maybeSingle());
  assert.equal(await see(anon()), null); let r = await see(b.db); assert.equal(r.bio, 'hello'); assert.equal(r.city, null); await ok(a.db.from('profiles').update({ show_location: true }).eq('id', a.id)); assert.equal((await see(b.db)).city, 'Knoxville');
  await ok(a.db.from('profiles').update({ visibility: 'private' }).eq('id', a.id)); r = await see(b.db); assert.equal(r.bio, null); assert.equal(r.city, null); assert.ok(!('email' in r) && !('suspended_until' in r));
});
test('order notes stay with administrators', async () => {
  const o = await ok(service.from('orders').insert({ user_id: a.id }).select('id').single()); await ok(admin.db.from('order_notes').upsert({ order_id: o.id, note: 'internal' }));
  assert.equal((await ok(a.db.from('orders').select('*').eq('id', o.id))).length, 1); for (const m of [a, b, mod]) assert.equal((await ok(m.db.from('order_notes').select('*').eq('order_id', o.id))).length, 0); assert.ok(await refused(a.db.from('orders').update({ status: 'paid' }).eq('id', o.id).select())); await service.from('orders').delete().eq('id', o.id);
});
test('suspending someone ends their open sessions at once, keeps their history, and can be lifted', async () => {
  const c = await member('Cass', { paid: true }), bd = await newBadge('self'), until = new Date(Date.now() + 864e5).toISOString(), enter = () => anon().auth.signInWithPassword({ email: c.email, password: PASSWORD }); await ok(c.db.rpc('start_badge', { p_badge: bd.id }));
  await ok(mod.db.rpc('set_member_suspension', { p_user: c.id, p_until: until, p_reason: 'test' }));
  const read = await c.db.from('profiles').select('id'); assert.equal(read.status, 401); assert.match(read.error.message, /sign in again/); assert.match((await c.db.rpc('start_badge', { p_badge: bd.id })).error.message, /sign in again/); assert.ok((await c.db.auth.refreshSession()).error); assert.equal((await enter()).error.code, 'user_banned');
  assert.equal((await ok(service.from('badge_progress').select('id').eq('user_id', c.id))).length, 1);
  await ok(mod.db.rpc('set_member_suspension', { p_user: c.id, p_until: null, p_reason: null })); assert.equal((await enter()).error, null);
  assert.ok((await mod.db.rpc('set_member_suspension', { p_user: admin.id, p_until: until, p_reason: 'x' })).error);
});
test('a suspended moderator loses staff powers even in a session that is still open', async () => {
  const c = await member('Mel', { role: 'moderator' }); await ok(c.db.rpc('staff_members').limit(1)); await ok(service.from('profiles').update({ suspended_until: new Date(Date.now() + 864e5).toISOString() }).eq('id', c.id).select('id')); assert.ok((await c.db.rpc('staff_members')).error);
  const sql = await service.from('user_roles').select('role').eq('user_id', c.id); assert.equal(sql.data.length, 1, 'the role itself is kept on record');
});
test('moderators see what moderating needs, never private details', async () => {
  const c = await member('Priv'); await ok(service.from('profiles').update({ bio: 'secret bio', city: 'Hideaway', state_code: 'TN', visibility: 'private', stripe_customer_id: 'cus_' + c.id }).eq('id', c.id).select('id'));
  assert.equal((await ok(mod.db.from('profiles').select('*').eq('id', c.id))).length, 0); const r = await ok(mod.db.rpc('staff_members').eq('id', c.id).single()); assert.equal(r.display_name, 'Priv'); assert.equal(r.city, null); assert.deepEqual(Object.keys(r).sort(), ['city', 'created_at', 'display_name', 'id', 'state_code', 'suspended_reason', 'suspended_until']);
  assert.equal((await ok(admin.db.from('profiles').select('bio').eq('id', c.id).single())).bio, 'secret bio'); assert.ok(await refused(a.db.rpc('staff_members'))); assert.ok(await refused(anon().rpc('staff_members')));
});
test('password tries are counted for each account, and only by the server', async () => {
  const e = `guess-${Date.now()}@example.test`, go = (x) => service.rpc('login_try', { p_email: x }); for (let i = 0; i < 10; i++) await ok(go(i % 2 ? e : ` ${e.toUpperCase()} `)); assert.match((await go(e)).error.message, /paused/); await ok(go('other-' + e)); await ok(service.rpc('login_ok', { p_email: e })); await ok(go(e));
  for (const x of [anon(), a.db]) for (const f of ['login_try', 'login_ok']) assert.ok((await x.rpc(f, { p_email: e })).error, f);
});
test('a meetup and its private address save together or not at all', async () => {
  const c = await member('Org'); await ok(service.from('event_organizers').insert({ user_id: c.id, state_code: 'TN', city: 'Nashville', experience: 'Led walks for years at the local park', agreed_to_guidelines: true, status: 'approved' }));
  const row = { title: 'Fern walk', description: 'A slow walk among ferns', kind: 'crafting', starts_at: new Date(Date.now() + 864e5).toISOString(), ends_at: new Date(Date.now() + 9e7).toISOString(), timezone: 'America/New_York', is_online: false, city: 'Nashville', state_code: 'TN', status: 'draft' }, save = (who, id, r, p) => who.db.rpc('save_meetup', { p_id: id, p_row: { ...row, ...r }, p_private: p });
  assert.ok((await save(c, null, {}, { address: 'x', online_url: 'http://bad' })).error); assert.equal((await ok(service.from('events').select('id').eq('organizer_id', c.id))).length, 0);
  const id = await ok(save(c, null, {}, { address: '1 Fern Lane' })); assert.ok((await save(c, id, { title: 'Changed' }, { address: '2', online_url: 'http://bad' })).error); const e = await ok(service.from('events').select('title, priv:event_private_details(address)').eq('id', id).single()); assert.equal(e.title, 'Fern walk'); assert.equal([e.priv].flat()[0].address, '1 Fern Lane');
  assert.ok((await save(a, id, { title: 'Hijack' }, {})).error); await ok(save(c, id, { title: 'Moss walk' }, { address: '3 Moss Way' })); await service.from('events').delete().eq('id', id);
});
test('staff changes are written to the audit log', async () => { const f = await ok(admin.db.from('forum_categories').select('id').limit(1).single()); assert.ok(f); const h = await ok(admin.db.from('city_hubs').insert({ city: 'Testville', state_code: 'TN', slug: 't-testville' }).select('id').single()); await ok(admin.db.from('city_hubs').delete().eq('id', h.id).select()); const l = await ok(admin.db.from('audit_logs').select('action').eq('entity', 'city_hubs').eq('entity_id', h.id)); assert.deepEqual(l.map((x) => x.action).sort(), ['delete', 'insert']); assert.equal((await ok(mod.db.from('audit_logs').select('id').limit(1))).length, 0); });

test('city totals for the map: server only, and private or hidden locations are left out', async () => {
  const town = `Mapton ${Date.now()}`, [a, b, c, d] = await Promise.all(['Ann', 'Bo', 'Cy', 'Di'].map((n) => member(n))), put = (m, x) => ok(service.from('profiles').update({ city: town, state_code: 'TN', ...x }).eq('id', m.id).select('id'));
  await Promise.all([put(a), put(b, { city: ` ${town.toUpperCase()} ` }), put(c, { visibility: 'private' }), put(d, { show_location: false })]);
  const rows = (await ok(service.rpc('member_places'))).filter((r) => r.city === town.toLowerCase()); assert.equal(rows.length, 1); assert.deepEqual(rows[0], { city: town.toLowerCase(), state_code: 'TN', state: 'Tennessee', members: 2 });
  assert.ok(await refused(anon().rpc('member_places'))); assert.ok(await refused(a.db.rpc('member_places')));
});

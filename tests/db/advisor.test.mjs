import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { anon, member, service, ok, refused, cleanup } from '../support/local.mjs';
after(cleanup);
test('the member list follows access rules, keeps up with changes, and never copies what is private', async () => {
  const a = await member('Ada'), b = await member('Bea'), set = (x) => ok(a.db.from('profiles').update(x).eq('id', a.id).select('id')), card = async () => ok(service.from('member_cards').select('*').eq('id', a.id).single()), see = async (c) => (await ok(c.from('member_directory').select('*').eq('id', a.id)))[0];
  await set({ bio: 'I sew', city: 'Reno', state_code: 'NV', visibility: 'private' }); let c = await card(); assert.deepEqual([c.bio, c.city, c.state_code, c.interests], [null, null, null, null]); assert.equal((await see(a.db)).bio, 'I sew'); assert.equal((await see(b.db)).bio, null); assert.equal((await see(b.db)).profile_visible, false); assert.equal(await see(anon()), undefined);
  await set({ visibility: 'public', show_location: false }); c = await card(); assert.equal(c.bio, 'I sew'); assert.equal(c.city, null); assert.equal((await see(anon())).display_name, 'Ada'); assert.ok(await refused(a.db.from('member_cards').update({ bio: 'x' }).eq('id', b.id).select())); assert.ok(await refused(a.db.from('member_cards').delete().eq('id', b.id).select()));
  await ok(service.from('profiles').update({ deleted_at: new Date().toISOString() }).eq('id', a.id)); assert.equal(await see(b.db), undefined);
});

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { anon, member, service, ok, newBadge, cleanup } from '../support/local.mjs';
let admin, mod; before(async () => { [admin, mod] = await Promise.all([member('Ann', { role: 'admin' }), member('Mo', { role: 'moderator' })]); }); after(cleanup);
const challenge = (goal) => newBadge('review', { is_challenge: true, ...goal });
const give = (m, b) => ok(admin.db.rpc('admin_award_badge', { p_user: m.id, p_badge: b.id }));
const have = async (m, c) => (await ok(m.db.rpc('challenge_progress'))).find((x) => x.badge_id === c.id)?.have;
const catId = async (slug) => (await ok(service.from('categories').select('id').eq('slug', slug).single())).id;

test('the six starting challenges have a goal, a picture, a full guidebook, worksheets, and enough badges to finish them', async () => {
  const list = (await ok(anon().from('badges').select('id, slug, goal_type, goal_count, art_path, verification, guide:badge_guides(id, status)').eq('is_challenge', true).eq('status', 'published').like('slug', 'the-%').order('position')));
  assert.deepEqual(list.map((x) => [x.slug, x.goal_type, x.goal_count]), [['the-collector', 'badges', 25], ['the-explorer', 'badges', 10], ['the-maker', 'badges', 10], ['the-homesteader', 'badges', 10], ['the-community-heart', 'badges', 10], ['the-well-rounded-wildflower', 'categories', 10]]);
  for (const c of list) {
    assert.equal(c.verification, 'review'); assert.ok(c.art_path); const g = [c.guide].flat()[0]; assert.equal(g.status, 'published');
    const kinds = (await ok(service.from('badge_guide_pages').select('kind').eq('guide_id', g.id))).map((p) => p.kind); for (const k of ['cover', 'steps', 'worksheet', 'checklist', 'journal', 'certificate']) assert.ok(kinds.includes(k), `${c.slug} ${k}`);
    const pool = await ok(anon().rpc('challenge_badges', { p_challenge: c.id })), n = c.goal_type === 'categories' ? new Set(pool.map((x) => x.category)).size : pool.length; assert.ok(n >= c.goal_count, c.slug);
  }
  assert.equal((await ok(anon().rpc('challenge_badges', { p_challenge: list[3].id }))).every((x) => /Gardening|Animal/.test(x.category)), true);
});
test('progress counts only the badges that belong, follows the admin’s choices, and is private to each member', async () => {
  const m = await member('Fern'), [a, b, x] = await Promise.all([newBadge('self'), newBadge('self'), newBadge('self')]), c = await challenge({ goal_count: 2, goal_badges: [a.id, b.id] });
  await give(m, x); assert.equal(await have(m, c), 0); await give(m, a); assert.equal(await have(m, c), 1); assert.equal(await have(mod, c), 0);
  await ok(admin.db.from('badges').update({ goal_badges: [a.id, b.id, x.id] }).eq('id', c.id).select('id')); assert.equal(await have(m, c), 2);
  await ok(admin.db.from('badges').update({ goal_skip: [x.id] }).eq('id', c.id).select('id')); assert.equal(await have(m, c), 1);
  assert.deepEqual((await anon().rpc('challenge_progress')).data ?? [], []); assert.ok((await m.db.rpc('challenge_evidence', { p_challenge: c.id, p_user: m.id })).error);
  assert.equal((await ok(m.db.from('badges').update({ goal_count: 1 }).eq('id', c.id).select('id'))).length, 0, 'members cannot change a goal');
});
test('a challenge cannot be sent in early, goes to a reviewer, and is then awarded like any badge', async () => {
  const m = await member('Ivy'), a = await newBadge('self'), c = await challenge({ goal_count: 1, goal_badges: [a.id] });
  await ok(m.db.rpc('start_badge', { p_badge: c.id })); assert.match((await m.db.rpc('submit_badge', { p_badge: c.id })).error.message, /0 of the 1 badges/); await give(m, a); assert.equal(await ok(m.db.rpc('submit_badge', { p_badge: c.id })), 'submitted');
  assert.deepEqual((await ok(mod.db.rpc('challenge_evidence', { p_challenge: c.id, p_user: m.id }))).map((x) => x.name), [a.name]);
  const s = await ok(mod.db.from('badge_submissions').select('id').eq('user_id', m.id).eq('status', 'pending').single()); assert.ok((await m.db.rpc('review_submission', { p_submission: s.id, p_decision: 'approved', p_feedback: null })).error); await ok(mod.db.rpc('review_submission', { p_submission: s.id, p_decision: 'approved', p_feedback: null }));
  assert.equal((await ok(m.db.from('earned_badges').select('is_challenge').eq('badge_id', c.id).single())).is_challenge, true); assert.ok((await ok(m.db.from('certificates').select('title'))).some((x) => x.title === c.name)); assert.equal((await ok(service.from('badges').select('earned_count').eq('id', c.id).single())).earned_count, 1);
});
test('counting categories counts each one once, and finished challenges never count as badges', async () => {
  const m = await member('Sage'), [g, h] = await Promise.all([catId('gardening-and-homesteading'), catId('creative-expression')]), bs = await Promise.all([newBadge('self', { category_id: g }), newBadge('self', { category_id: g }), newBadge('self', { category_id: h })]);
  const c = await challenge({ goal_type: 'categories', goal_count: 2, category_id: g }), all = await challenge({ goal_count: 9 }); assert.notEqual((await ok(service.from('badges').select('category_id').eq('id', c.id).single())).category_id, g, 'challenges stay out of real categories');
  await give(m, bs[0]); await give(m, bs[1]); assert.equal(await have(m, c), 1); await give(m, bs[2]); assert.equal(await have(m, c), 2); await give(m, c); assert.equal(await have(m, all), 3);
  const other = await challenge({ goal_count: 1 }); await give(m, other); const levels = async () => (await ok(m.db.from('earned_awards').select('award_name'))).map((x) => x.award_name); assert.ok(!(await levels()).includes('The Explorer'), 'three badges and two challenges are not five badges');
  await give(m, await newBadge('self')); await give(m, await newBadge('self')); assert.ok((await levels()).includes('The Explorer')); assert.ok((await ok(m.db.rpc('recommended_badges', { p_limit: 24 }))).every((x) => !x.is_challenge));
});

import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { gunzipSync } from 'node:zlib';
import { member, service, ok, cleanup, PASSWORD } from '../support/local.mjs';
import { open, visitor, close, SITE } from '../support/browser.mjs';
after(async () => { await cleanup(); await close(); });
const users = async (email) => (await service.auth.admin.listUsers({ perPage: 1000 })).data.users.filter((u) => u.email === email).length;
const join = async (p, email) => { await p.at('/register'); await p.fill('[name=display_name]', 'Robo'); await p.fill('main [name=email], [name=email]', email); await p.fill('[name=password]', PASSWORD); await p.check('[name=adult]'); await p.check('[name=terms]'); };
test('joining: a throwaway address, a filled hidden box, and a forged form are all turned away', async () => {
  const p = await open(undefined, visitor()), email = `robo-${Date.now()}@example.test`; await join(p, 'robo@mailinator.com'); await p.waitForTimeout(1600); await p.press_('Create my account'); await p.see(/address you check regularly/);
  await join(p, email); await p.evaluate(() => { document.querySelector('[name=website]').value = 'http://spam.test'; }); await p.waitForTimeout(1600); await p.press_('Create my account'); await p.see(/Check robo-/); assert.equal(await users(email), 0);
  await join(p, email); await p.evaluate(() => { document.querySelector('[name=opened]').value = '1.abc'; }); await p.press_('Create my account'); await p.see(/reload it/); assert.equal(await users(email), 0); assert.deepEqual(p.problems, []);
});
test('joining: one address can only make a few accounts an hour', async () => {
  const p = await open(undefined, visitor()); let stopped = false; await join(p, 'robo@mailinator.com'); await p.waitForTimeout(1600); for (let i = 0; i < 8 && !stopped; i++) { const done = p.waitForResponse((r) => r.request().method() === 'POST'); await p.press_('Create my account'); await (await done).finished(); await p.waitForTimeout(150); stopped = (await p.getByText(/too quickly/).count()) > 0; } assert.ok(stopped);
});
test('site health: a problem shows up, is marked fixed, and a backup is made and downloaded by administrators only', async () => {
  const boss = await member('Boss', { role: 'admin' }), m = await member('Plain'), p = await open(boss, visitor()), q = await open(m, visitor()), tag = `fault-${Math.random().toString(36).slice(2, 8)}`;
  await p.at('/about'); await p.evaluate((t) => fetch('/api/report', { method: 'POST', body: JSON.stringify({ message: `Broken for person@example.test ${t}`, path: '/about?secret=1' }) }), tag);
  await p.at('/admin/health'); await p.see(new RegExp(tag)); assert.equal(await p.getByText('person@example.test').count(), 0); const card = p.locator('li', { hasText: tag }).last(); await p.press_('Mark as fixed', card); await p.getByText(tag).first().waitFor({ state: 'detached' });
  await p.press_('Back up now'); await p.see(/records were copied/); const link = await p.getByRole('link', { name: 'Download', exact: true }).first().getAttribute('href'); assert.equal((await q.request.get(SITE + link, { maxRedirects: 0 })).status(), 403); assert.equal((await fetch(SITE + link, { redirect: 'manual' })).status, 403);
  const b = JSON.parse(gunzipSync(await (await p.request.get(SITE + link)).body())); assert.ok(b.tables.badges.length >= 135); assert.ok(b.tables['auth.users'].some((u) => u.id === boss.id)); assert.equal((await ok(service.from('audit_logs').select('id').eq('action', 'download_backup').eq('actor_id', boss.id))).length, 1);
  await q.at('/admin/health'); assert.ok(!q.url().endsWith('/admin/health')); assert.equal((await fetch(SITE + '/api/cron/backup', { method: 'POST' })).status, 401); assert.deepEqual(p.problems, []);
});
test('staff can remove a spam account in one step', async () => {
  const mod = await member('Mod', { role: 'moderator' }), s = await member('Spam seller'), p = await open(mod, visitor()); await p.at(`/admin/members/${s.id}`); await p.press_('Remove as spam'); await p.see(/Suspended until/); assert.equal((await ok(service.from('profiles').select('suspended_reason').eq('id', s.id).single())).suspended_reason, 'Spam');
});

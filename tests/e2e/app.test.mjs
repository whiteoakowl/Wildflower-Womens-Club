import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { member, cleanup } from '../support/local.mjs';
import { open, close, SITE } from '../support/browser.mjs';
after(async () => { await cleanup(); await close(); });
test('app: the browser accepts it for installation, and every icon exists', async () => {
  const p = await open(); await p.at('/app'); await p.evaluate(() => navigator.serviceWorker.ready.then(() => true)); await p.reload();
  const s = await p.context().newCDPSession(p); assert.deepEqual((await s.send('Page.getInstallabilityErrors')).installabilityErrors, []); const m = await s.send('Page.getAppManifest'); assert.deepEqual(m.errors, []);
  const d = JSON.parse(m.data); for (const i of [...d.icons, ...d.screenshots]) assert.equal((await fetch(SITE + i.src)).status, 200, i.src);
  await p.see('iPhone or iPad'); assert.deepEqual(p.problems, []);
});
test('app: the install button uses the browser prompt and reports the result', async () => {
  const p = await open(); await p.at('/app'); await p.see('Windows, Mac');
  await p.evaluate(() => { const e = new Event('beforeinstallprompt', { cancelable: true }); e.prompt = async () => { window.asked = true; }; e.userChoice = Promise.resolve({ outcome: 'accepted' }); window.dispatchEvent(e); });
  await p.press_('Install the app'); await p.see('The app is installed on this device.'); assert.equal(await p.evaluate(() => window.asked), true);
});
test('app: offline shows a friendly page, and nothing private is kept on the device', async () => {
  const p = await open(await member()); await p.at('/dashboard'); await p.evaluate(() => navigator.serviceWorker.ready.then(() => true)); await p.reload(); await p.at('/journal'); await p.at('/badges'); await p.waitForLoadState('networkidle');
  const kept = await p.evaluate(async () => (await Promise.all((await caches.keys()).map(async (k) => (await (await caches.open(k)).keys()).map((r) => new URL(r.url).pathname)))).flat());
  assert.ok(kept.length > 5); assert.deepEqual(kept.filter((k) => !/^\/(_next\/static|patches|art|app-icons)\/|^\/offline\.html$/.test(k)), []);
  await p.context().setOffline(true); await p.at('/journal'); await p.see('You are offline'); await p.context().setOffline(false); await p.getByRole('link', { name: 'Try again' }).click(); await p.locator('main h1').filter({ hasText: /journal/i }).waitFor();
});
const say = (p) => p.evaluate(() => { const e = new Event('beforeinstallprompt', { cancelable: true }); e.prompt = async () => { window.asked = true; }; e.userChoice = Promise.resolve({ outcome: 'accepted' }); window.dispatchEvent(e); });
test('app: offered at the first sign in, installs in one tap, and is not offered again', async () => {
  const m = await member('Newbie', { first: true }), p = await open(m, { viewport: { width: 390, height: 844 } }), box = p.getByRole('dialog'); await p.at('/dashboard'); await box.waitFor(); await p.see('Take the club with you'); await say(p);
  await p.press_('Install the app', box); await p.see(/The app is on this device/); assert.equal(await p.evaluate(() => window.asked), true); const saved = p.waitForResponse((r) => r.request().method() === 'POST'); await p.press_('Done', box); await (await saved).finished();
  await p.reload(); await p.locator('h1').waitFor(); await p.waitForTimeout(600); assert.equal(await box.count(), 0); assert.deepEqual(p.problems, []);
});
test('app: the offer shows iPhone steps, can be declined, and stays declined after other settings change', async () => {
  const m = await member('Newbie', { first: true }), p = await open(m, { viewport: { width: 375, height: 667 }, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1' }), box = p.getByRole('dialog'); await p.at('/dashboard'); await box.waitFor(); await p.see(/Add to Home Screen/);
  const b = await box.boundingBox(); assert.ok(b.x >= 0 && b.y >= 0 && b.x + b.width <= 375 && b.y + b.height <= 667, JSON.stringify(b)); const saved = p.waitForResponse((r) => r.request().method() === 'POST'); await p.keyboard.press('Escape'); await (await saved).finished();
  await p.at('/account/dashboard'); await p.press_(/Save/, p.locator('main')); await p.locator('main [role=status]').first().waitFor(); await p.at('/dashboard'); await p.waitForTimeout(600); assert.equal(await box.count(), 0); assert.deepEqual(p.problems, []);
});

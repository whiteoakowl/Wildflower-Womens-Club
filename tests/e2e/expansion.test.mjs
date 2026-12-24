import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { PDFDocument } from 'pdf-lib';
import { cleanup, member, ok, service, subscribe, until } from '../support/local.mjs';
import { close, open, SITE } from '../support/browser.mjs';
let admin; const SLUG = 'cottage-garden-designer', phone = { viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true };
const badge = (slug = SLUG) => ok(service.from('badges').select('id, name, position, category_id').eq('slug', slug).single()), pdf = async (p, url) => { const r = await p.request.get(SITE + url); assert.equal(r.status(), 200, url); assert.match(r.headers()['content-type'], /pdf/); return PDFDocument.load(await r.body(), { updateMetadata: false }); };
const names = (f) => JSON.parse(execFileSync('python3', ['-c', 'import zipfile,sys,json;z=zipfile.ZipFile(sys.argv[1]);assert z.testzip() is None;print(json.dumps(z.namelist()))', f]).toString());
before(async () => { admin = await member('Ann', { role: 'admin' }); const p = await open(admin); await p.at('/admin/library'); const b = p.getByRole('button', { name: /^Add (all|it)/ }); if (await b.count()) { await b.click(); await b.waitFor({ state: 'detached', timeout: 90000 }); } assert.equal((await ok(service.from('badges').select('id').in('slug', Object.values(JSON.parse(readFileSync('content/expansion/build/slugs.json', 'utf8'))).flat()))).length, 207); assert.deepEqual(p.problems, []); });
after(async () => { await service.from('badge_resources').delete().eq('title', 'Test replacement'); await cleanup(); await close(); });

test('library and badge page: visitors and free members see what is inside, paid members download it all', async () => {
  const v = await open(null), b = await badge(); await v.at('/resources?q=cottage'); await v.see('Cottage Garden Designer'); await v.see('1 badge in Gardening and Homesteading'); await v.at(`/badges/${SLUG}/resources`); await v.see('Join to print these'); assert.equal(await v.locator('a[href*="/api/pdf/guide"]').count(), 0);
  const free = await open(await member('Fern')); await free.at(`/badges/${SLUG}/resources`); await free.see('Printables are part of a paid membership'); const no = await free.request.get(`${SITE}/api/pdf/guide/${b.id}?set=worksheets`); assert.ok(!(no.headers()['content-type'] ?? '').includes('pdf'), 'no paid PDF for a free member');
  const m = await member('Ivy'); await subscribe(m.id); const p = await open(m); await p.at(`/badges/${SLUG}/resources`); for (const h of ['About this badge', 'Guidebook', 'Worksheets', 'Activity booklet and more', 'Embroidered patch', 'Completion requirements', 'My progress']) await p.getByRole('heading', { name: h, exact: true }).waitFor();
  const links = await p.locator('main a[href*="/api/pdf/"]').evaluateAll((l) => l.map((a) => a.getAttribute('href'))); assert.ok(links.length > 12, `${links.length} downloads`); for (const l of links) assert.ok((await pdf(p, l)).getPageCount() >= 1);
  await p.getByLabel('Paper').selectOption('half'); assert.deepEqual((await pdf(p, await p.getByRole('link', { name: 'Download Activity Booklet' }).getAttribute('href'))).getPage(0).getSize(), { width: 396, height: 612 });
  const [d] = await Promise.all([p.waitForEvent('download', { timeout: 40000 }), p.press_('Complete badge pack (ZIP)')]); assert.equal(d.suggestedFilename(), `${SLUG}-badge-pack.zip`); assert.equal(names(await d.path()).length, 7); assert.ok((await pdf(p, `/api/pdf/category/${b.category_id}?size=fold`)).getPageCount() > 1);
  await p.at(`/badges/${SLUG}`); await p.getByRole('link', { name: 'Worksheets, booklets, and patch' }).click(); await p.waitForURL('**/resources'); assert.deepEqual(p.problems, []);
});
test('patch gallery: search, category, larger view, keys, and a picture pack', async () => {
  const p = await open(await member('Wren')); await p.at('/patch-gallery'); await p.getByPlaceholder('Search patches').fill('zumba'); await p.see('1 patch'); await p.getByRole('button', { name: 'Zumba' }).click(); const d = p.getByRole('dialog'); await d.getByRole('heading', { name: 'Zumba' }).waitFor(); assert.ok(await pdf(p, await d.getByRole('link', { name: 'Stitching details' }).getAttribute('href'))); await p.keyboard.press('Escape'); await d.waitFor({ state: 'hidden' });
  await p.getByPlaceholder('Search patches').fill(''); await p.getByLabel('Category', { exact: true }).selectOption({ label: 'Health and Wellness' }); await p.see(/^\d+ patches$/); await p.locator('section button').filter({ has: p.locator('img') }).first().click(); await d.waitFor(); const was = await d.getByRole('heading').textContent(); await p.keyboard.press('ArrowRight'); await until(async () => (await d.getByRole('heading').textContent()) !== was); await d.getByRole('button', { name: 'Close' }).click();
  const [z] = await Promise.all([p.waitForEvent('download', { timeout: 40000 }), p.press_('Download these pictures (ZIP)')]); assert.ok(names(await z.path()).length >= 15); assert.deepEqual(p.problems, []);
});
test('admin: reorder, unpublish, edit a worksheet, and swap in an uploaded PDF', async () => {
  const p = await open(admin), b = await badge(), order = async () => (await ok(service.from('badges').select('slug').eq('category_id', b.category_id).order('position').order('name'))).map((x) => x.slug), was = await order(), i = was.indexOf(SLUG);
  await p.at('/admin/library?category=gardening-and-homesteading'); await p.press_(`Move ${b.name} up`); await until(async () => (await order()).indexOf(SLUG) === i - 1); await p.press_(`Move ${b.name} down`); await until(async () => (await order()).join() === was.join());
  await p.press_(`Unpublish ${b.name}`); const v = await open(null); await until(async () => (await v.request.get(`${SITE}/badges/${SLUG}/resources`)).status() === 404); await p.press_(`Publish ${b.name}`); await until(async () => (await v.request.get(`${SITE}/badges/${SLUG}/resources`)).status() === 200);
  await p.at(`/admin/badges/${b.id}`); await p.see('Your own PDFs and links'); const own = await PDFDocument.create(); own.addPage([612, 792]); own.setTitle('Swapped in'); const file = Buffer.from(await own.save()), path = `test/${b.id}.pdf`; await ok(service.storage.from('documents').upload(path, file, { contentType: 'application/pdf', upsert: true })); await ok(admin.db.from('badge_resources').insert({ badge_id: b.id, title: 'Test replacement', kind: 'pdf', replaces: 'journal', file_path: path }));
  assert.equal((await pdf(p, `/api/pdf/guide/${b.id}?set=journal`)).getTitle(), 'Swapped in'); assert.notEqual((await pdf(p, `/api/pdf/guide/${b.id}?set=guide`)).getTitle(), 'Swapped in'); await service.storage.from('documents').remove([path]);
  const other = await open(await member('Moss')); await other.at('/admin/library'); assert.equal(await other.getByRole('button', { name: /Move/ }).count(), 0); assert.deepEqual(p.problems, []);
});
test('phones: every new page fits, and the online guidebook shows its worksheets', async () => {
  const m = await member('Sage'); await subscribe(m.id); const p = await open(m, phone); for (const x of ['/resources?category=health-and-wellness', `/badges/${SLUG}/resources`, '/patch-gallery', `/badges/${SLUG}/guide`]) { await p.at(x); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${x} is too wide`); } assert.deepEqual(p.problems, []);
  const a = await open(admin, phone); await a.at('/admin/library?category=gardening-and-homesteading'); assert.ok(await a.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
});

import '../support/register.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PDFDocument } from 'pdf-lib';
const { zonedToIso, isoToLocal, money, slugify } = await import('../../lib/format.ts');
const { guidePdf, certificatePdf, journalPdf } = await import('../../lib/pdf/documents.ts');
const { render } = await import('../../lib/email.ts');
const load = (src) => readFile('public' + src).catch(() => null);
const pages = [{ kind: 'cover', title: 'Herb Gardener', body: '', items: [] }, { kind: 'introduction', title: 'Hello', body: 'Short.', items: [] }, { kind: 'mission', title: 'Mission', body: 'Grow.', items: [] }, { kind: 'worksheet', title: 'Notes', body: '', items: [{ prompt: 'What grew?', lines: 12 }] }, { kind: 'reflection', title: 'Reflect', body: '', items: ['One', 'Two'] }];
const b = { name: 'Herb Gardener', description: 'Grow herbs', art_path: '/patches/herb-gardener.webp' };

test('event times survive daylight saving changes', () => {
  assert.equal(zonedToIso('2026-07-04T09:00', 'America/New_York'), '2026-07-04T13:00:00.000Z');
  assert.equal(zonedToIso('2026-12-04T09:00', 'America/New_York'), '2026-12-04T14:00:00.000Z');
  assert.equal(isoToLocal('2026-07-04T13:00:00.000Z', 'America/New_York'), '2026-07-04T09:00');
});
test('money and web addresses', () => { assert.equal(money(1250), '$12.50'); assert.equal(slugify('  Rosé & Thyme! '), slugify('Rosé & Thyme')); assert.match(slugify('Herb Gardener'), /^herb-gardener$/); });
test('guides are US Letter, share sheets between short sections, and impose as a booklet', async () => {
  const d = await PDFDocument.load(await guidePdf(load, b, { title: 'Guide' }, pages)); assert.deepEqual(d.getPage(1).getSize(), { width: 612, height: 792 }); assert.equal(d.getPageCount(), 3);
  const k = await PDFDocument.load(await guidePdf(load, b, { title: 'Guide' }, pages, { booklet: true })); assert.equal(k.getPageCount(), 2); assert.deepEqual(k.getPage(0).getSize(), { width: 792, height: 612 });
});
test('PDFs accept names and text from any alphabet, emoji, and very long words', async () => {
  const c = { title: 'Herb Gardener', recipient_name: 'Zoë Nguyễn Ивана 🌼 李', kind: 'badge', issued_at: '2026-05-01T12:00:00Z', certificate_number: 'WWC-1', description: 'x'.repeat(400), art_path: null };
  assert.equal((await PDFDocument.load(await certificatePdf(load, c, null))).getPageCount(), 1);
  const j = await PDFDocument.load(await journalPdf(load, 'Zoë', 'Journal', [{ title: 'Long 🌻', body: ('word '.repeat(50) + '\n\n').repeat(60) + 'y'.repeat(500), entry_date: '2026-05-01', photos: [] }])); assert.ok(j.getPageCount() > 3);
});
test('email escapes member text and never links off site', () => {
  const m = render({ subject: 'Hi {{name}}', body: 'Note: {{body}}', is_optional: true }, { name: 'A\r\nBcc: x@example.test', body: '<script>alert(1)</script>', link: '//evil.test' });
  assert.ok(!m.html.includes('<script>')); assert.ok(!/[\r\n]/.test(m.subject)); assert.ok(!m.html.includes('evil.test')); assert.match(m.text, /account\/notifications/);
});

test('Supabase settings survive the usual copying slips, and faults name the right one', async () => {
  const { projectUrl, apiKey, isSecret, settingsFault } = await import('../../lib/supabase/settings.ts'), ref = 'abcdefghijklmnopqrst', good = `https://${ref}.supabase.co`;
  for (const v of [good, good + '/', good + '/rest/v1/', ` "${good}" `, `${ref}.supabase.co`, ref, `https://supabase.com/dashboard/project/${ref}/settings/api`]) assert.equal(projectUrl(v), good, v);
  assert.equal(projectUrl('http://127.0.0.1:54321'), 'http://127.0.0.1:54321'); assert.equal(projectUrl(undefined), ''); assert.equal(apiKey(' sb_publishable_a\nb '), 'sb_publishable_ab');
  const jwt = (c) => 'x.' + Buffer.from(JSON.stringify(c)).toString('base64url') + '.y'; assert.ok(isSecret('sb_secret_1') && isSecret(jwt({ role: 'service_role' }))); assert.ok(!isSecret('sb_publishable_1') && !isSecret(jwt({ role: 'anon', ref })) && !isSecret(''));
  assert.match(settingsFault(good, jwt({ role: 'anon', ref: 'other' }), { status: 401 }), /two different/); assert.match(settingsFault(good, jwt({ role: 'anon', ref }), { status: 401 }), /refused/); assert.match(settingsFault(good, 'sb_publishable_1', {}), /Nothing answered/);
});

test('the member map shows known cities only, joins spellings, and never repeats what a member typed', async () => {
  const { toPins } = await import('../../lib/member-map.ts'), row = (city, state_code, state, members = 1) => ({ city, state_code, state, members });
  const pins = toPins([row('nashville', 'TN', 'Tennessee', 2), row('st. louis', 'MO', 'Missouri'), row('saint louis', 'MO', 'Missouri', 3), row('new york city', 'NY', 'New York'), row('12 my street', 'TN', 'Tennessee')]);
  const at = (p) => pins.find((x) => x.place === p); assert.equal(at('Nashville, Tennessee').count, 2); assert.equal(at('Saint Louis, Missouri').count, 4); assert.ok(at('New York, New York')); assert.equal(at('Tennessee').count, 1);
  assert.ok(!JSON.stringify(pins).includes('street')); assert.ok(pins.every((p) => p.x > 0 && p.x < 100 && p.y > 0 && p.y < 100)); assert.deepEqual(toPins([]), []);
});

const { zip } = await import('../../lib/zip.ts'), { SETS, setsFor } = await import('../../lib/booklets.ts'), { parsePart, partText } = await import('../../lib/worksheet.ts'), { blankCertificatePdf, categoryPdf, patchPdf } = await import('../../lib/pdf/documents.ts'), { existsSync, readFileSync, writeFileSync, mkdtempSync } = await import('node:fs'), { execFileSync } = await import('node:child_process'), { tmpdir } = await import('node:os');
const built = (f) => JSON.parse(readFileSync(`content/expansion/build/${f}.json`, 'utf8')), shelf = built('manifest').flatMap((m) => built(m.slug).map((x) => ({ ...x, home: m.slug })));
test('the 207 new badges are complete, distinct, and never reuse an existing address', () => {
  assert.equal(shelf.length, 207); assert.equal(built('manifest').length, 17); assert.equal(new Set(shelf.map((x) => x.slug)).size, 207); assert.equal(new Set(shelf.map((x) => x.mission)).size, 207);
  const old = new Set([...readFileSync('supabase/seed.sql', 'utf8').matchAll(/"slug":\s*"([\w-]+)"/g)].map((m) => m[1])); assert.ok(old.size >= 135); for (const x of shelf) assert.ok(!old.has(x.slug), x.slug);
  for (const x of shelf) {
    const kinds = new Set(x.pages.map((p) => p.kind)); for (const k of ['cover', 'introduction', 'education', 'vocabulary', 'materials', 'skills', 'steps', 'worksheet', 'checklist', 'reflection', 'certificate']) assert.ok(kinds.has(k), `${x.slug} has no ${k}`);
    assert.ok(x.requirements.length >= 3 && x.threads.length >= 3 && x.production_notes, x.slug); assert.equal(setsFor(x.pages).length, SETS.length, x.slug);
    for (const f of [`${x.slug}.webp`, `print/${x.slug}.jpg`, `small/${x.slug}.jpg`, `color/${x.slug}.png`]) assert.ok(existsSync('public/patches/' + f), f);
    assert.doesNotMatch(JSON.stringify(x), /lorem|ipsum|\bTODO\b|\bTBD\b|undefined/i, x.slug);
  }
  for (const h of ['fitness-and-movement', 'health-and-wellness', 'first-aid-and-personal-health']) for (const x of shelf.filter((y) => y.home === h)) assert.match(JSON.stringify([x.safety_note, x.pages]), /not medical advice|not a medical qualification/i, x.slug);
});
test('every kind of worksheet part survives the admin editor', () => { let n = 0; for (const x of shelf) for (const p of x.pages) if (p.kind === 'worksheet' || p.kind === 'journal') for (const i of p.items) { const t = partText(i); assert.equal(partText(parsePart(t)), t); assert.ok(!t.includes('\n')); n++; } assert.ok(n > 1000); });
test('the guidebook and worksheets come in three sizes, certificates are landscape, and there is a category booklet and a patch sheet', async () => {
  const x = shelf.find((y) => y.slug === 'cottage-garden-designer'), bd = { ...x, art_path: `/patches/${x.slug}.webp`, category: { name: 'Gardening' } };
  const cert = await PDFDocument.load(await blankCertificatePdf(load, bd, 'You did it.', null)); assert.equal(cert.getPageCount(), 1); assert.deepEqual(cert.getPage(0).getSize(), { width: 792, height: 612 });
  for (const set of ['guide', 'worksheets']) { const [l, h, f] = await Promise.all(['letter', 'half', 'fold'].map(async (size) => PDFDocument.load(await guidePdf(load, bd, { title: 'G' }, x.pages, { set, size })))); assert.deepEqual(l.getPage(0).getSize(), { width: 612, height: 792 }, set); assert.deepEqual(h.getPage(0).getSize(), { width: 396, height: 612 }, set); assert.deepEqual(f.getPage(0).getSize(), { width: 792, height: 612 }, set); assert.equal(f.getPageCount() % 2, 0); assert.ok(l.getPageCount() >= 2, set); if (set === 'worksheets') assert.equal(l.getPageCount(), pagesFor(set, x.pages).length + 1, 'one page for each sheet, after the contents'); }
  assert.ok((await PDFDocument.load(await categoryPdf(load, { name: 'Gardening', description: 'Grow.', color: '#4a7a35' }, [bd], new Set(), {}))).getPageCount() >= 4); assert.equal((await PDFDocument.load(await patchPdf(load, bd, { thread_colors: x.threads, production_notes: x.production_notes, diameter_mm: 76 }))).getPageCount() <= 2, true);
});
test('ZIP packs open in an ordinary unzip program', async () => { const d = mkdtempSync(`${tmpdir()}/zip-`), f = `${d}/a.zip`, z = zip([{ name: 'été/a.txt', data: new TextEncoder().encode('hello') }, { name: 'b.bin', data: new Uint8Array(5000).fill(7) }]); writeFileSync(f, new Uint8Array(await z.arrayBuffer())); assert.deepEqual(JSON.parse(execFileSync('python3', ['-c', 'import zipfile,sys,json;z=zipfile.ZipFile(sys.argv[1]);print(json.dumps([z.testzip(),z.namelist(),z.read(z.namelist()[0]).decode()]))', f]).toString()), [null, ['été/a.txt', 'b.bin'], 'hello']); });

const { withSheets } = await import('../../lib/sheets.ts'), { pagesFor, WRITE_ON } = await import('../../lib/booklets.ts'), layouts = JSON.parse(readFileSync('content/worksheets.json', 'utf8'));
test('every original worksheet has a real layout, and a sheet an administrator wrote is kept', () => {
  assert.equal(Object.keys(layouts).length, 141); for (const [slug, x] of Object.entries(layouts)) { assert.equal(Object.keys(x).length, 3, slug); for (const [title, parts] of Object.entries(x)) { const [p] = withSheets(slug, [{ kind: 'worksheet', title, items: [{ prompt: title, lines: 16 }] }]); assert.ok(p.items.some((i) => i.type) || p.items.length > 1 || p.items[0].prompt !== title, `${slug} ${title}`); for (const l of parts) assert.equal(partText(parsePart(partText(parsePart(l)))), partText(parsePart(l))); } }
  const own = { kind: 'worksheet', title: 'Daily care log', items: [{ prompt: 'My own', lines: 4 }] }; assert.deepEqual(withSheets('chicken-keeper', [own]), [own]);
});
test('the guidebook has everything to read, the worksheets have everything to write on, and nothing is in both', () => { const titles = (l) => l.map((p) => p.title);
  for (const x of shelf) { const g = pagesFor('guide', x.pages), w = pagesFor('worksheets', x.pages), T = titles(w), steps = x.pages.find((p) => p.kind === 'steps').items; assert.equal(pagesFor('certificate', x.pages).length, 1); assert.deepEqual(titles(g).filter((t) => T.includes(t)), [], x.slug); assert.equal(new Set(T).size, T.length, `${x.slug} repeats a worksheet`);
    assert.ok(g.every((p) => !WRITE_ON.has(p.kind) && !(p.items ?? []).some((i) => i?.lines || i?.type)), x.slug); for (const p of x.pages) if (p.kind !== 'certificate') assert.ok((WRITE_ON.has(p.kind) ? w : g).includes(p), `${x.slug} lost ${p.title}`);
    for (const t of ['Planning your activities', 'Your personal growth journal', 'Completing your badge']) assert.ok(titles(g).includes(t), x.slug); for (const [i, s] of steps.entries()) assert.ok(T.includes(`Step ${i + 1}: ${s.title}`), x.slug); assert.equal(T.filter((t) => /^Journal: Session/.test(t)).length, 8); } });
test('page editor: every kind of page opens as blocks, keeps its words, and still feeds the worksheets', async () => {
  const { toDoc, docOf, entries, plain } = await import('../../lib/page-doc.ts'), { pagesFor, answers } = await import('../../lib/booklets.ts'), { readDoc } = await import('../../lib/page-doc-check.ts');
  const steps = { id: 'a', kind: 'steps', title: 'Steps', body: 'Begin here.\n\nThen go on.', items: [{ title: 'Measure', text: 'Cut two dowels.' }, { title: 'Tie', text: 'Lash them.' }] }, open = (p) => ({ ...p, body: '', image_path: null, items: [readDoc(JSON.stringify(toDoc(p, b)))] });
  const done = open(steps); assert.ok(docOf(done)); assert.deepEqual(entries(done), steps.items); assert.deepEqual(docOf(done).blocks.filter((x) => x.type === 'text').map((x) => plain(x.runs)), ['Begin here.', 'Then go on.']);
  assert.deepEqual(pagesFor('worksheets', [done]).map((p) => p.title), pagesFor('worksheets', [steps]).map((p) => p.title));
  const quiz = { kind: 'review', title: 'Q', body: '', items: [{ question: 'Which?', options: ['a', 'b'], correct_index: 1, explanation: 'Because' }] }; assert.equal(answers(open(quiz)), answers(quiz));
  const sheet = { kind: 'worksheet', title: 'S', body: '', items: [{ type: 'match', pairs: [['a', '1'], ['b', '2'], ['c', '3']] }, { type: 'fill', text: 'A ____', answer: 'x' }, { type: 'table', columns: ['A', 'B'], rows: 3 }, { type: 'card', fields: ['N'], count: 2 }, { type: 'draw', prompt: 'P', lines: 4 }, { type: 'check', items: ['k'] }, { prompt: 'Q', lines: 3 }] }; assert.equal(answers(open(sheet)), answers(sheet)); assert.equal((await PDFDocument.load(await guidePdf(load, b, { title: 'G' }, [open(sheet)], { single: true }))).getPageCount() > 0, true);
});
test('page editor: automatic pages can be replaced, moved, and hidden', async () => {
  const { toDoc } = await import('../../lib/page-doc.ts'), { pagesFor } = await import('../../lib/booklets.ts'), base = [{ id: 'a', kind: 'cover', title: 'C', items: [] }, { id: 'b', kind: 'steps', title: 'Steps', items: [{ title: 'One', text: 'x' }] }], list = (p, s = 'guide', o) => pagesFor(s, p, o).map((x) => x.title);
  assert.deepEqual(list(base), ['C', 'Steps', 'Planning your activities', 'Your personal growth journal', 'Completing your badge']);
  const plan = pagesFor('guide', base).find((p) => p.src === 'plan'), mine = { ...plan, id: 'z', title: 'My plan', items: [{ ...toDoc(plan), src: 'plan' }] }; assert.deepEqual(list([base[0], mine, base[1]]).slice(0, 3), ['C', 'My plan', 'Steps']);
  const gone = { ...mine, items: [{ ...mine.items[0], hidden: true }] }; assert.ok(!list([...base, gone]).some((t) => /plan/i.test(t))); assert.ok(list([...base, gone], 'guide', { hidden: true }).includes('My plan'));
  const step = pagesFor('worksheets', base).find((p) => p.title === 'Step 1: One'), own = { ...step, id: 'y', title: 'My step sheet', items: [{ ...toDoc(step), src: step.src }] }, after = list([...base, own], 'worksheets'); assert.equal(after.indexOf('My step sheet'), list(base, 'worksheets').indexOf('Step 1: One')); assert.ok(!after.includes('Step 1: One'));
});
test('page editor: unsafe links, unknown blocks, and outside pictures never reach a page', async () => {
  const { readDoc } = await import('../../lib/page-doc-check.ts'), page = (x) => JSON.stringify({ type: 'page', src: 'plan', orig: { title: 'x' }, blocks: [x] }), text = (a) => readDoc(page({ id: 'x', type: 'text', runs: [{ t: 'hi', a, onclick: 'x' }] }));
  for (const bad of ['javascript:alert(1)', ' JaVaScript:alert(1)', 'data:text/html,x', '//evil.test', '/\\evil.test', 'https://a.test/"onx']) assert.deepEqual(text(bad).blocks[0].runs, [{ t: 'hi' }], bad); for (const good of ['https://a.test/b?c=d', 'mailto:a@b.test', '/badges/x']) assert.equal(text(good).blocks[0].runs[0].a, good);
  assert.equal(text().src, undefined); assert.equal(text().orig, undefined); assert.equal(readDoc(page({ id: 'x', type: 'script' })), null); assert.equal(readDoc(page({ id: 'x', type: 'image', path: 'https://evil.test/a.png', alt: '', width: 50 })), null); assert.equal(readDoc(page({ id: 'x', type: 'image', path: '../a/b.png', alt: '', width: 50 })), null); assert.equal(readDoc('nope'), null);
});
test('page editor: PDFs hold every kind of block, side by side pieces, and links', async () => {
  const { PALETTE, newText } = await import('../../lib/page-doc.ts'), blocks = [...PALETTE.map(([, make]) => make()), { ...newText('Left '.repeat(40)), half: true, tint: 'sage' }, { ...newText('Right'), half: true, align: 'right' }, { ...newText(''), runs: [{ t: 'Read more', a: 'https://a.test/é' }, { t: ' bold', b: true }] }, newText('long '.repeat(4000))], d = await PDFDocument.load(await guidePdf(load, b, { title: 'G' }, [{ kind: 'education', title: 'T', items: [{ type: 'page', blocks }] }, { kind: 'cover', title: 'T', items: [{ type: 'page', blocks: [newText('Big '.repeat(300), { size: 'xl' })] }] }], { single: true }));
  assert.ok(d.getPageCount() > 5); assert.ok(d.getPages().some((p) => p.node.Annots()?.size()));
});

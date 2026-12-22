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
  const d = await PDFDocument.load(await guidePdf(load, b, { title: 'Guide' }, pages)); assert.deepEqual(d.getPage(1).getSize(), { width: 612, height: 792 }); assert.equal(d.getPageCount(), 4);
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

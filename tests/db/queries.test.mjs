import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { service } from '../support/local.mjs';
test('every query written in the source is one the database accepts', async () => {
  const files = ['app', 'lib', 'components'].flatMap((d) => readdirSync(d, { recursive: true }).map((f) => `${d}/${f}`)).filter((f) => /\.tsx?$/.test(f)), seen = new Set(), bad = [];
  const jobs = files.flatMap((f) => [...readFileSync(f, 'utf8').matchAll(/\.from\('([a-z_]+)'\)(?:(?!\.from\().)*?\.select\((['`])(.+?)\2/gs)].map(([, table, , cols]) => ({ f, table, cols }))).filter((q) => !q.cols.includes('${') && !seen.has(q.table + q.cols) && seen.add(q.table + q.cols));
  await Promise.all(jobs.map(async (q) => { const { error } = await service.from(q.table).select(q.cols).limit(1); if (error) bad.push(`${q.f}: ${q.table} (${q.cols.slice(0, 80)}): ${error.message}`); })); assert.deepEqual(bad, []); assert.ok(jobs.length > 100);
});

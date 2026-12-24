// Compiles content/expansion/*.txt into one JSON file per category, ready for the "Add new badges" button in the admin portal.
// Stops with a clear message when a badge is missing something, repeats a slug or name, or is not on the owner's list.
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import * as site from '../content/site.mjs';
import { pairs, parsePart } from '../lib/worksheet.ts';
const dir = new URL('../content/expansion/', import.meta.url), out = new URL('build/', dir);
export const NEW = { fitness: 'fitness-and-movement', health: 'health-and-wellness', outdoorfit: 'outdoor-fitness-and-challenges', firstaid: 'first-aid-and-personal-health', selfcare: 'mind-body-and-self-care' };
const catOf = (k) => NEW[k] ?? site.categories[k]?.[0], semi = (s) => (s ? s.split(';').map((x) => x.trim()).filter(Boolean) : []), list = (s) => (s ? s.split(',').map((x) => x.trim()).filter(Boolean) : []);
const old = new Set(readdirSync(new URL('..', dir)).filter((f) => f.endsWith('.txt')).flatMap((f) => [...readFileSync(new URL('../' + f, dir), 'utf8').matchAll(/^# ([\w-]+) \| (.+?) \|/gm)].flatMap((m) => [m[1], m[2].toLowerCase()])));
const wanted = readFileSync(new URL('titles.txt', dir), 'utf8').split('\n').map((x) => x.trim()).filter(Boolean);
const VERIFY = { self: 'When every required step is done, mark the badge complete. We trust you.', evidence: 'Upload at least one photo or document of your work, then mark the badge complete.', review: 'Send in your photos and a short summary. A club reviewer will read it and reply.', quiz: 'Pass the short badge quiz, then mark the badge complete. You can retake it.', instructor: 'Name the qualified person who taught or supervised you. A club reviewer will confirm it.' };
const HEALTH = 'This guide is general education for adults. It is not medical advice, diagnosis, or treatment. Talk with a qualified health professional about your own body, medicines, or symptoms, and call your local emergency number in an emergency.';
const usd = (n) => '$' + n, errors = [], titled = (v) => { const i = v.indexOf(': '); return { title: v.slice(0, i), text: v.slice(i + 2) }; };
function pages(b) {
  const P = [], add = (kind, title, body = '', items = []) => P.push({ kind, title, body, items }), health = ['fitness', 'health', 'outdoorfit', 'firstaid', 'selfcare'].includes(b.cat);
  add('cover', b.name, b.D); add('introduction', 'Welcome', `${b.D}\n\nPlan on ${b.h[0]} to ${b.h[1]} hours, spread out however you like. ${b.c[1] ? `Most members can do this for ${b.c[0] ? `${usd(b.c[0])} to ${usd(b.c[1])}` : `${usd(b.c[1])} or less`}, and borrowing brings that down.` : 'You should not need to spend anything.'}`);
  add('mission', 'Your mission', b.M); add('objectives', 'What you will learn', '', semi(b.O)); add('education', 'Background', b.B.join('\n\n'));
  add('vocabulary', 'Words to know', '', b.V.map(([title, text]) => ({ title, text }))); add('materials', 'Tools and materials', 'Borrow, reuse, or improvise wherever you can.', semi(b.T));
  add('safety', health ? 'Before you begin' : 'Staying safe', [b.X, b.S, health && HEALTH].filter(Boolean).join('\n\n'));
  add('skills', 'Skills to learn', '', b.K.map(titled)); add('steps', 'Earning the badge', 'Work through these in the order that suits you.', b.R.map(titled));
  add('projects', 'Projects to try', '', b.G.map(titled)); add('activity', 'Optional challenges', 'These are extras. You do not need them to earn the badge.', b.C.map(titled)); add('education', 'In real life', b.L); add('facts', 'Interesting facts', '', b.E);
  add('worksheet', 'Vocabulary match', 'Write the letter of the meaning next to each word.', [{ type: 'match', pairs: b.V }]);
  for (const w of b.W) add('worksheet', w.title, w.body, w.items);
  add('coloring', 'Color the patch', 'Plan your own thread colors, or simply enjoy coloring it in.', []);
  add('review', 'Check what you know', 'Circle an answer, then check yourself at the bottom of the page.', b.Q); add('checklist', 'Completion checklist', 'Check off each step as you finish it.', b.R.map((r) => titled(r).title));
  add('journal', 'Journal page', 'What happened today? What surprised you?', [{ prompt: '', lines: 20 }]); add('reflection', 'Reflection', 'Take a few minutes before you move on.', [`What is the most useful thing you learned about ${b.about ?? b.name.toLowerCase()}?`, 'What was harder than you expected, and what helped?', 'Where will you use this next?', 'Who could you share it with?']);
  add('completion', 'Finishing your badge', `${VERIFY[b.v]}\n\nYour digital patch and certificate are added to your collection as soon as the badge is awarded. The embroidered patch is optional.`); add('certificate', 'Certificate of completion', b.F);
  return P.map((p, i) => ({ position: i + 1, ...p }));
}
const all = []; let cat, b, w;
for (const f of readdirSync(dir).filter((x) => /^\d\d-.*\.txt$/.test(x)).sort()) for (const [n, line] of readFileSync(new URL(f, dir), 'utf8').split('\n').entries()) {
  const k = line[0], v = line.slice(2).trim(), fail = (m) => errors.push(`${f}:${n + 1} ${m}`); if (!line.trim()) continue;
  if (k === '@') { cat = v; if (!catOf(cat)) fail(`unknown category ${v}`); continue; }
  if (k === '#') { const [slug, name, d, h, set, loc, c, ver, interests, skills, seasons] = v.split('|').map((x) => x.trim()); w = null;
    b = { where: `${f}:${n + 1}`, cat, slug, name, d: { b: 'beginner', i: 'intermediate', a: 'advanced' }[d], h: h.split('-').map(Number), set: { in: 'indoor', out: 'outdoor', both: 'both' }[set], loc, c: c.split('-').map(Number), v: { s: 'self', e: 'evidence', r: 'review', q: 'quiz', i: 'instructor' }[ver], interests: list(interests), skills: list(skills), seasons: list(seasons), B: [], V: [], K: [], R: [], G: [], C: [], E: [], Q: [], W: [] };
    if (!b.d || !b.set || !b.v || !['home', 'garden', 'community', 'destination', 'farm', 'water', 'anywhere'].includes(loc) || b.h.length < 2 || b.c.length < 2) fail('badge line'); all.push(b); continue; }
  if (k === '+') { if (!w) { fail('part without a worksheet'); continue; } const p = parsePart(v); if ((p.type === 'match' && p.pairs.length < 3) || (p.type === 'fill' && (!p.answer || !p.text.includes('____'))) || (p.type === 'table' && p.columns.length < 2)) fail(`worksheet part: ${v}`); w.items.push(p); continue; }
  if (k === 'W') { const [title, body = ''] = v.split(' > '); w = { title, body, items: [] }; b.W.push(w); continue; }
  if (k === 'V') b.V.push(...pairs(v)); else if (k === 'Q') { const m = v.match(/^(.+?\?)\s(.*)\s!\s(.*)$/); const o = m?.[2].split(' / ') ?? [], c = o.findIndex((x) => x.startsWith('*')); if (c < 0 || o.length < 3) fail(`quiz: ${v}`); else b.Q.push({ question: m[1], options: o.map((x) => x.replace(/^\*/, '')), correct_index: c, explanation: m[3] }); }
  else if ('BKRGCE'.includes(k)) { if ('KRGC'.includes(k) && !/^.{3,70}?: ./.test(v)) fail(`needs "Title: text": ${v.slice(0, 60)}`); b[k].push(v); } else if ('DMFTOLSX'.includes(k)) b[k] = v; else if (k === 'a') b.about = v; else fail(`unknown line ${k}`);
}
const min = { B: 1, V: 5, K: 3, R: 4, G: 2, C: 1, E: 2, Q: 3, W: 3 }, seen = new Set();
for (const x of all) { const m = [...'DMFTOLS'].filter((k) => !x[k]); for (const [k, n] of Object.entries(min)) if (x[k].length < n) m.push(`${k}<${n}`); for (const q of x.W) if (!q.items.length) m.push(`empty worksheet ${q.title}`); if (m.length) errors.push(`${x.where} ${x.slug}: ${m.join(', ')}`);
  if (!wanted.includes(x.name)) errors.push(`${x.where} "${x.name}" is not on the list`); for (const id of [x.slug, x.name.toLowerCase()]) if (old.has(id) || seen.has(id)) errors.push(`${x.where} ${id} already exists`); else if (x.slug !== x.name.toLowerCase()) seen.add(id); }
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
const threadFile = new URL('threads.json', dir), threads = existsSync(threadFile) ? JSON.parse(readFileSync(threadFile, 'utf8')) : {}; // made by npm run art:extras
rmSync(out, { recursive: true, force: true }); mkdirSync(out); const by = {}; for (const x of all) (by[x.cat] ??= []).push(x); const manifest = [];
for (const [c, xs] of Object.entries(by)) { const slug = catOf(c), rows = xs.map((x) => ({ slug: x.slug, category: slug, name: x.name, description: x.D, mission: x.M, difficulty: x.d, hours_min: x.h[0], hours_max: x.h[1], setting: x.set, location_type: x.loc, participation: x.interests.includes('social') || c === 'service' ? 'group' : 'either', materials: semi(x.T), cost_min_cents: x.c[0] * 100, cost_max_cents: x.c[1] * 100, prerequisites: x.X ?? null, objectives: semi(x.O), instructions: 'Read the guidebook, then follow the steps in any order that makes sense. Check each one off as you go.', reference_materials: site.categories[c]?.[5] ?? null, final_accomplishment: x.F, evidence_note: VERIFY[x.v], safety_note: x.S, verification: x.v, seasons: x.seasons, interests: x.interests, skills: x.skills, requirements: [...x.R.map((r) => ({ ...titled(r), optional: false })), ...x.C.map((r) => ({ ...titled(r), optional: true }))], quiz: x.v === 'quiz' ? x.Q : [], threads: threads[x.slug]?.list ?? [], production_notes: threads[x.slug] ? `Embroider on cotton twill in ${threads[x.slug].fabric}, with a merrowed edge. Use satin stitch for the outlines and the rope ring, and fill stitch for the larger shapes. There is no lettering, to match the rest of the collection. The color codes are screen colors, so match them to the nearest shades on your maker’s thread chart and ask for a sew-out before a full run.` : null, pages: pages(x) }));
  writeFileSync(new URL(`${slug}.json`, out), JSON.stringify(rows)); manifest.push({ slug, count: rows.length }); }
writeFileSync(new URL('manifest.json', out), JSON.stringify(manifest, null, 1)); const missing = wanted.filter((t) => !all.some((x) => x.name === t));
console.log(`${all.length} badges in ${manifest.length} categories, ${missing.length} of ${wanted.length} still to write${missing.length && missing.length < 12 ? ': ' + missing.join(', ') : ''}`);

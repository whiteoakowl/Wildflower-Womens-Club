// Compiles content/passport/*.txt into content/passport/experiences.json and the seed SQL for the Adventure Passport.
import { readFileSync, writeFileSync } from 'node:fs';
const dir = new URL('../content/passport/', import.meta.url), cats = [], errors = [];
export const slug = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f'’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const KEY = { D: 'description', W: 'why', H: 'ways', S: 'special', P: 'places', R: 'requirements', N: 'alternative', G: 'safety_note', O: 'once' }, LIST = 'HSPR';
let e;
for (let i = 1; i <= 9; i++) for (const line of readFileSync(new URL(`${i}.txt`, dir), 'utf8').split('\n')) {
  const k = line[0], v = line.slice(2).trim(); if (!v) continue;
  if (k === '@') { const [s, name, intro] = v.split('|').map((x) => x.trim()); cats.push({ slug: s, name, intro, position: i, list: [] }); }
  else if (k === '#') cats.at(-1).list.push(e = { title: v, slug: slug(v) });
  else if (!KEY[k]) errors.push(`${i}: ${line.slice(0, 60)}`); else e[KEY[k]] = LIST.includes(k) ? v.split(';').map((x) => x.trim()) : v;
}
const all = cats.flatMap((c) => c.list); all.forEach((x, i) => (x.number = i + 1));
for (const x of all) for (const k of ['description', 'why', 'ways', 'special', 'places', 'requirements', 'alternative']) if (!x[k]?.length) errors.push(`${x.title}: missing ${k}`);
if (all.length !== 135 || new Set(all.map((x) => x.slug)).size !== 135) errors.push(`${all.length} experiences`); if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
writeFileSync(new URL('experiences.json', dir), JSON.stringify(cats, null, 1)); console.log(cats.map((c) => c.list.length).join(' '), '=', all.length);

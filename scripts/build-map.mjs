// Draws public/art/us-map.svg and writes lib/places.json (city name to map position). Only needed to redo the map:
//   npm install --no-save zipcodes@8 && node scripts/build-map.mjs
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { geoAlbersUsa, geoPath } from 'd3-geo';
import { feature, mesh, merge, neighbors } from 'topojson-client';
import { states } from '../content/site.mjs';
import { cityKey } from '../lib/city-key.ts';
const require = createRequire(import.meta.url), topo = require('us-atlas/states-albers-10m.json'), { codes } = require('zipcodes'), geo = topo.objects.states;
const code = Object.fromEntries(states.map((s) => [s.name, s.code])), path = geoPath().digits(1), project = geoAlbersUsa().scale(1300).translate([487.5, 305]);
const felt = ['#cfdcbd', '#f3dfae', '#ddcbe6', '#efcfc8', '#c3dbe0'], pick = [], near = neighbors(geo.geometries), places = {};
// Colors states so that no two neighbors match, spreading the five felts evenly.
const order = geo.geometries.map((_, i) => i).sort((a, b) => near[b].length - near[a].length), uses = (c) => pick.filter((x) => x === c).length;
const paint = (n) => { if (n === order.length) return true; const i = order[n]; for (const c of felt.map((_, k) => k).sort((a, b) => uses(a) - uses(b))) if (!near[i].some((j) => pick[j] === c)) { pick[i] = c; if (paint(n + 1)) return true; } delete pick[i]; return false; };
if (!paint(0)) throw new Error('The map needs more colors.');
const shapes = feature(topo, geo).features.map((f, i) => {
  if (code[f.properties.name]) places[code[f.properties.name]] = { at: path.centroid(f).map(Math.round), cities: {} };
  return `<path d="${path(f)}" fill="${felt[pick[i]]}"/>`;
}).join('');
const land = path(merge(topo, geo.geometries)), seams = path(mesh(topo, geo, (a, b) => a !== b));
const petal = [0, 72, 144, 216, 288].map((r) => `<ellipse rx="5" ry="8" cy="-8" transform="rotate(${r})"/>`).join('');
const flower = (x, y, k, fill) => `<g transform="translate(${x} ${y}) scale(${k})" fill="${fill}" stroke="#4a3a28" stroke-width="1" stroke-dasharray="2.5 1.2">${petal}<circle r="4" fill="#c39236"/></g>`;
writeFileSync(new URL('../public/art/us-map.svg', import.meta.url), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-15 -25 1005 650"><defs><path id="l" d="${land}"/><path id="s" d="${seams}"/></defs><use href="#l" transform="translate(3 6)" fill="#46281433" stroke="#46281433" stroke-width="5" stroke-linejoin="round"/><use href="#l" fill="#fffdf8" stroke="#fffdf8" stroke-width="8" stroke-linejoin="round"/>${shapes}<g fill="none" stroke-linejoin="round" stroke-linecap="round"><use href="#s" stroke="#fffdf8" stroke-width="2.6"/><use href="#s" stroke="#8a6f4d" stroke-width="1" stroke-dasharray="4 3"/><use href="#l" stroke="#5b4630" stroke-width="1.7" stroke-dasharray="6 2.5"/></g><g transform="translate(905 470)" stroke="#5b4630" stroke-width="1.2" stroke-linejoin="round"><circle r="34" fill="#fffdf8" stroke-dasharray="5 2.5"/><path d="M0-27 6-6 27 0 6 6 0 27-6 6-27 0-6-6Z" fill="#c39236"/><path d="M0-27 6-6 0 0-6-6Z" fill="#6d3a75"/></g>${flower(868, 512, 1.1, '#d98aa0')}${flower(890, 524, 0.8, '#a98cc6')}${flower(30, 455, 1.1, '#d98aa0')}${flower(52, 438, 0.8, '#a98cc6')}</svg>`);
const sum = {}; for (const z of Object.values(codes)) { const p = places[z.state] && project([z.longitude, z.latitude]); if (!p) continue; const a = ((sum[z.state] ??= {})[cityKey(z.city)] ??= [z.city, 0, 0, 0]); a[1] += p[0]; a[2] += p[1]; a[3]++; }
for (const [s, all] of Object.entries(sum)) places[s].cities = Object.values(all).map(([n, x, y, k]) => `${n}:${Math.round(x / k)}:${Math.round(y / k)}`).sort().join('|');
writeFileSync(new URL('../lib/places.json', import.meta.url), JSON.stringify(places));

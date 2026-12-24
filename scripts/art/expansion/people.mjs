// A bendable little stitched person: give the joints as paths, and the outline, clothes, and feet are drawn around them.
import { c, C, E, L, P } from '../lib.mjs';
export const looks = [[c.skin, c.brown], [c.skin2, c.ink], ['#c98d62', '#3a2418'], [c.skin, c.rust], [c.skin2, c.char], ['#f0c9a4', c.stone]];
export const body = (hx, hy, torso, arms, legs, { top = c.teal, pants = c.navy, look = 0, feet = [], shoe = c.white, bun = true, w = 1, sleeve = '', bare = '' } = {}) => {
  const [skin, hair] = looks[look % looks.length], st = (d, col, a) => d ? L(d, c.ink, (a + 3.4) * w) + L(d, col, a * w) : '';
  return st(legs, pants, 11) + st(bare, skin, 9) + feet.map(([x, y, a = 0]) => E(x, y, 9 * w, 5 * w, shoe, { transform: `rotate(${a} ${x} ${y})` })).join('') + st(torso, top, 20) + st(arms, skin, 7.5) + st(sleeve, top, 9) +
    C(hx, hy, 12 * w, skin) + (bun ? C(hx + 8 * w, hy - 12 * w, 5.5 * w, hair) : '') + P(`M${hx - 12 * w} ${hy}C${hx - 15 * w} ${hy - 18 * w} ${hx + 15 * w} ${hy - 18 * w} ${hx + 12 * w} ${hy}C${hx + 6 * w} ${hy - 8 * w} ${hx - 4 * w} ${hy - 8 * w} ${hx - 12 * w} ${hy}Z`, hair);
};

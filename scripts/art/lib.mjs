// Tiny SVG vocabulary for patch motifs. Coordinates live in a 200x200 box; keep art within ~78 of the centre.
export const c = {
  ink: '#3a322b', forest: '#2f5d3a', leaf: '#4f8248', sage: '#8fa979', moss: '#6f8f4a', cream: '#f6ead2', white: '#fdf8ee',
  gold: '#d9a441', sun: '#f0bd45', amber: '#c97b2a', rust: '#b4532a', red: '#c23a3a', rose: '#d98299', blush: '#f0b9bd',
  plum: '#6d3a75', violet: '#8c62b0', lav: '#b79bd3', teal: '#3f8286', sky: '#9fc9d9', blue: '#3f74a3', navy: '#2b4766',
  brown: '#7d5334', tan: '#c99b66', wheat: '#e3c48c', stone: '#a49c8e', slate: '#69727a', char: '#4a443f', steel: '#c3cbd0', skin: '#e2ae86', skin2: '#a86f48',
};
const at = (o = {}) => Object.entries(o).map(([k, v]) => ` ${k}="${v}"`).join('');
export const P = (d, fill = 'none', o) => `<path d="${d}" fill="${fill}"${at(o)}/>`;
export const C = (x, y, r, fill, o) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"${at(o)}/>`;
export const E = (x, y, a, b, fill, o) => `<ellipse cx="${x}" cy="${y}" rx="${a}" ry="${b}" fill="${fill}"${at(o)}/>`;
export const R = (x, y, w, h, fill, rx = 2, o) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${fill}"${at(o)}/>`;
export const L = (d, stroke = c.ink, w = 3, o) => `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${w}"${at(o)}/>`;
export const T = (x, y, s, rot, ...k) => `<g transform="translate(${x} ${y}) rotate(${rot || 0}) scale(${s})">${k.join('')}</g>`;
export const Rot = (a, x, y, ...k) => `<g transform="rotate(${a} ${x} ${y})">${k.join('')}</g>`;
export const Mir = (...k) => k.join('') + `<g transform="translate(200 0) scale(-1 1)">${k.join('')}</g>`;
export const rep = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('');

export const leaf = (x, y, len, a, col = c.leaf) => T(x, y, len / 20, a, P('M0 0C6 -5 14 -6 20 0C14 6 6 5 0 0Z', col, { 'stroke-width': 24 / len }));
export const flower = (x, y, r, n = 6, col = c.rose, mid = c.sun, fat = 0.34) =>
  rep(n, (i) => Rot((360 / n) * i, x, y, E(x, y - r * 0.6, r * fat, r * 0.45, col, { 'stroke-width': r < 14 ? 1.1 : 1.8 }))) + C(x, y, r * 0.28, mid, { 'stroke-width': r < 14 ? 1 : 1.8 });
export const daisy = (x, y, r, col = c.white) => flower(x, y, r, 10, col, c.sun, 0.2);
export const tulip = (x, y, s, col = c.red) => T(x, y, s, 0, P('M-9 -6L-5 -16L0 -8L5 -16L9 -6C10 4 4 8 0 8C-4 8 -10 4 -9 -6Z', col));
export const stem = (x1, y1, x2, y2, bend = 0, col = c.forest, w = 3) => L(`M${x1} ${y1}Q${(x1 + x2) / 2 + bend} ${(y1 + y2) / 2} ${x2} ${y2}`, col, w);
export const lavender = (x, y, h, a = 0, col = c.violet) => T(x, y, h / 50, a, L('M0 0V-28', c.forest, 2.4), leaf(0, -8, 13, -45), leaf(0, -12, 13, 225),
  rep(5, (i) => E(-3.6, -24 - i * 5.4, 3.6, 4, i % 2 ? c.lav : col, { 'stroke-width': 1 }) + E(3.6, -26 - i * 5.4, 3.6, 4, i % 2 ? col : c.lav, { 'stroke-width': 1 })), E(0, -52, 3, 4.5, col, { 'stroke-width': 1 }));
export const fern = (x, y, h, a = 0, col = c.leaf) => T(x, y, h / 50, a, L('M0 0V-48', c.forest, 2.2),
  rep(6, (i) => leaf(0, -7 - i * 7, 17 - i * 1.7, -35, col) + leaf(0, -7 - i * 7, 17 - i * 1.7, 215, col)), leaf(0, -44, 11, -90, col));
export const sprigs = (y = 158) => fern(48, y, 40, -14) + fern(152, y, 40, 14) + lavender(38, y - 8, 42, -20) + lavender(162, y - 8, 42, 20);
export const jar = (inner = '', col = c.sky, lid = c.brown) => P('M72 74H128V82C140 88 142 96 142 106V146C142 156 136 160 128 160H72C64 160 58 156 58 146V106C58 96 60 88 72 82Z', col) + inner + R(70, 62, 60, 14, lid, 4) + L('M66 104V142', c.white, 4);
export const bookOpen = (cover = c.plum, y = 0, extra = '') => T(0, y, 1, 0, P('M34 78Q66 66 100 80Q134 66 166 78V140Q134 128 100 142Q66 128 34 140Z', cover), P('M40 72Q70 60 100 76V134Q70 120 40 132Z', c.cream), P('M160 72Q130 60 100 76V134Q130 120 160 132Z', c.cream),
  rep(4, (i) => L(`M50 ${84 + i * 10}Q72 ${76 + i * 10} 90 ${86 + i * 10}`, c.stone, 2) + L(`M150 ${84 + i * 10}Q128 ${76 + i * 10} 110 ${86 + i * 10}`, c.stone, 2)), extra);
export const book = (x, y, w, h, col, extra = '') => R(x, y, w, h, col, 3) + R(x + 4, y + h - 8, w - 6, 6, c.cream, 1) + L(`M${x + 8} ${y}V${y + h - 8}`, c.gold, 2) + extra;
export const heart = (x, y, s, col = c.red) => T(x, y, s, 0, P('M0 18C-30 -4 -22 -24 -9 -22C-3 -21 0 -16 0 -12C0 -16 3 -21 9 -22C22 -24 30 -4 0 18Z', col));
export const hands = (y = 0, col = c.skin) => T(0, y, 1, 0, Mir(P('M94 156C84 158 66 156 54 142C44 130 40 116 38 104C42 98 48 102 52 112L62 124C60 116 66 114 70 120C80 130 92 136 94 156Z', col), P('M96 158H74L66 152', c.teal)));
export const peaks = (cols = [c.blue, c.navy], snow = true, y = 0) => T(0, y, 1, 0, P('M24 132L62 78L88 112L122 60L176 132Z', cols[0]), P('M30 140L74 100L104 132L140 92L172 140Z', cols[1]), snow ? P('M122 60L108 82L118 80L124 90L132 80L140 84Z', c.white) + P('M62 78L52 92L60 90L66 98L73 92Z', c.white) : '');
export const hill = (y, col = c.leaf, b = 14) => P(`M12 ${y}Q60 ${y - b} 104 ${y}T190 ${y - 4}V200H12Z`, col);
export const pine = (x, y, s = 1, col = c.forest) => T(x, y, s, 0, R(-3, -8, 6, 12, c.brown, 0), P('M0 -52L14 -30H8L18 -16H10L22 -4H-22L-10 -16H-18L-8 -30H-14Z', col));
export const oak = (x, y, s = 1, col = c.leaf) => T(x, y, s, 0, P('M-5 0L-3 -24H3L5 0Z', c.brown), P('M0 -66C16 -68 24 -56 22 -48C34 -44 30 -26 16 -26H-16C-30 -26 -34 -44 -22 -48C-24 -56 -16 -68 0 -66Z', col));
export const sun = (x, y, r, col = c.sun) => rep(12, (i) => Rot(i * 30, x, y, L(`M${x} ${y - r * 1.25}V${y - r * 1.7}`, c.gold, 3))) + C(x, y, r, col);
export const waves = (y, col = c.blue, hi = c.sky) => P(`M10 ${y}Q25 ${y - 8} 40 ${y}T70 ${y}T100 ${y}T130 ${y}T160 ${y}T192 ${y}V200H10Z`, col) + rep(3, (i) => L(`M${28 + i * 8} ${y + 14 + i * 12}q10 -7 20 0t20 0t20 0t20 0t20 0t${20 - i * 8} 0`, hi, 2.5));
export const house = (x, y, s = 1, wall = c.cream, roof = c.rust) => T(x, y, s, 0, R(-30, -34, 60, 38, wall, 0), P('M-38 -32L0 -64L38 -32Z', roof), R(-8, -18, 16, 22, c.brown, 1), R(-25, -26, 12, 12, c.sky, 1), R(13, -26, 12, 12, c.sky, 1));
export const star = (x, y, r, col = c.gold, n = 5, k = 0.45) => P(rep(n * 2, (i) => { const a = Math.PI * i / n - Math.PI / 2, q = i % 2 ? r * k : r; return `${i ? 'L' : 'M'}${(x + q * Math.cos(a)).toFixed(1)} ${(y + q * Math.sin(a)).toFixed(1)}`; }) + 'Z', col);
export const needle = (x, y, len, a) => T(x, y, len / 60, a, P('M-60 0L-6 -3C2 -4 6 -2 6 0C6 2 2 4 -6 3Z', c.steel), L('M-6 0H2', c.ink, 1.6));
export const basket = (y = 0, col = c.tan, inner = '') => T(0, y, 1, 0, L('M56 106Q100 28 144 106', c.brown, 7), inner, P('M46 104H154L142 154H58Z', col), rep(4, (i) => L(`M${48 + i * 3} ${114 + i * 11}H${152 - i * 3}`, c.brown, 2)), rep(7, (i) => L(`M${62 + i * 13} 106L${66 + i * 11.6} 152`, c.brown, 2)));
export const pencil = (x, y, s, a, col = c.gold) => T(x, y, s, a, R(-44, -6, 66, 12, col, 1), P('M22 -6L38 0L22 6Z', c.wheat), P('M33 -2L38 0L33 2Z', c.ink), R(-54, -6, 11, 12, c.rose, 2));
export const brush = (x, y, s, a, tip = c.red) => T(x, y, s, a, P('M-60 -3L10 -5V5L-60 3Z', c.brown), R(8, -6, 12, 12, c.steel, 1), P('M20 -6C32 -8 38 -2 46 0C38 3 32 8 20 6Z', tip));
export const bee = (x, y, s = 1, a = 0) => T(x, y, s, a, E(-12, -20, 13, 19, c.steel), E(14, -20, 13, 19, c.steel), E(0, 6, 27, 18, c.sun), P('M-9 -11Q-13 6 -9 22H-1Q-5 6 -1 -11Z', c.ink), P('M8 -10Q5 6 8 22H15Q13 6 15 -7Z', c.ink), C(-27, 2, 10, c.amber), C(-30, 0, 2, c.ink), L('M-32 -7Q-38 -16 -44 -14M-27 -8Q-30 -18 -36 -20', c.ink, 2));
export const wrench = (x, y, s, a, col = c.steel) => T(x, y, s, a, P('M-7 40V-12C-20 -18 -20 -36 -8 -42V-28L0 -23L8 -28V-42C20 -36 20 -18 7 -12V40C7 48 -7 48 -7 40Z', col));
export const hammer = (x, y, s, a) => T(x, y, s, a, R(-5, -24, 10, 72, c.tan, 3), P('M-28 -40H16C26 -40 30 -32 32 -26H-8V-22H-28Z', c.slate));

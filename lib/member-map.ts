import { cityKey } from './city-key';
import places from './places.json' with { type: 'json' };
/** Percentages of us-map.svg, whose view box is -15 -25 1005 650. */
export type MapPin = { id: string; place: string; x: number; y: number; count: number };
type State = { at: number[]; cities: string }; const atlas = places as Record<string, State>, index = new Map<string, Map<string, string[]>>();
const cities = (code: string) => { let m = index.get(code); if (!m) { m = new Map(atlas[code].cities.split('|').map((c) => { const p = c.split(':'); return [cityKey(p[0]), p]; })); index.set(code, m); } return m; };
/**
 * Turns "city, state, how many" into pins. Members type their city by hand, so only names found in our own list of
 * US places are ever shown. Anything else counts toward its state and is never repeated on a public page.
 */
export function toPins(rows: { city: string; state_code: string; state: string; members: number }[]): MapPin[] {
  const pins = new Map<string, MapPin>();
  for (const r of rows) {
    if (!atlas[r.state_code]) continue;
    const key = cityKey(r.city), hit = cities(r.state_code).get(key) ?? cities(r.state_code).get(key.replace(/ city$/, '')), id = `${r.state_code}-${hit ? cityKey(hit[0]) : ''}`, [x, y] = hit ? [+hit[1], +hit[2]] : atlas[r.state_code].at;
    const pin = pins.get(id) ?? { id, place: hit ? `${hit[0]}, ${r.state}` : r.state, x: +(((x + 15) / 1005) * 100).toFixed(2), y: +(((y + 25) / 650) * 100).toFixed(2), count: 0 };
    pin.count += Number(r.members); pins.set(id, pin);
  }
  return [...pins.values()].sort((a, b) => a.y - b.y || a.x - b.x);
}

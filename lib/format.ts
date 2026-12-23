import { SUPABASE_URL } from '@/lib/env';
export const publicUrl = (bucket: string, path: string) => `${SUPABASE_URL}/storage/v1/object/public/${bucket}/${path}`;
/** Bundled artwork starts with "/"; anything uploaded by an administrator is a storage path. */
export const artUrl = (p?: string | null) => (!p ? '/patches/level-beginner.webp' : p.startsWith('/') ? p : publicUrl('badge-artwork', p));
export const productUrl = (p?: string | null) => (!p ? '/art/shop/patch-bundle.webp' : p.startsWith('/') ? p : publicUrl('product-images', p));
export const money = (cents?: number | null, currency = 'usd') => (cents == null ? '' : (cents / 100).toLocaleString('en-US', { style: 'currency', currency, minimumFractionDigits: cents % 100 ? 2 : 0 }));
export const date = (d?: string | null, o: Intl.DateTimeFormatOptions = { month: 'long', day: 'numeric', year: 'numeric' }) => (d ? new Date(d.length === 10 ? d + 'T12:00:00Z' : d).toLocaleDateString('en-US', { timeZone: d.length === 10 ? 'UTC' : 'America/New_York', ...o }) : '');
export const eventTime = (iso: string, tz: string, o: Intl.DateTimeFormatOptions = { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' }) => new Date(iso).toLocaleString('en-US', { timeZone: tz, ...o });
export const ago = (d: string) => { const s = (Date.now() - +new Date(d)) / 1000; if (s < 60) return 'just now'; if (s < 3600) return `${Math.floor(s / 60)} min ago`; if (s < 86400) return `${Math.floor(s / 3600)} hr ago`; if (s < 604800) return `${Math.floor(s / 86400)} days ago`.replace(/^1 days/, '1 day'); return date(d, { month: 'short', day: 'numeric', year: 'numeric' }); };
export const plural = (n: number, one: string, many = one + 's') => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;
export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1).replace(/_/g, ' ');
export const cost = (b: { cost_min_cents?: number | null; cost_max_cents?: number | null }) => (b.cost_max_cents == null ? 'Varies' : b.cost_max_cents === 0 ? 'Free' : !b.cost_min_cents ? `Free to ${money(b.cost_max_cents)}` : `${money(b.cost_min_cents)} to ${money(b.cost_max_cents)}`);
export const hours = (b: { hours_min?: number | null; hours_max?: number | null }) => (b.hours_min == null ? 'Varies' : b.hours_min === b.hours_max || !b.hours_max ? `${+b.hours_min} hours` : `${+b.hours_min} to ${+b.hours_max} hours`);
/** Drops a leading "The", for sentences such as "You earned the Collector badge". */
export const bare = (name: string) => name.replace(/^The /, '');
export const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80);
export const VERIFY: Record<string, string> = { self: 'You confirm it yourself', evidence: 'Photo or document', review: 'Reviewed by our team', quiz: 'Short quiz', instructor: 'Instructor confirmed' };
export const EVENT_KINDS: Record<string, string> = { crafting: 'Crafting meetup', gardening: 'Gardening meetup', nature_walk: 'Nature walk', book_club: 'Book club', museum: 'Museum visit', historical_tour: 'Historical tour', outdoor: 'Outdoor adventure', service: 'Community service', seasonal: 'Seasonal celebration', workshop: 'Workshop', social: 'Social meetup' };
export const LEVELS = [['The Beginner', 1], ['The Explorer', 5], ['The Adventurer', 15], ['The Artisan', 30], ['The Trailblazer', 50], ['The Legacy Keeper', 100]] as const;
export const TIMEZONES = ['America/New_York', 'America/Chicago', 'America/Denver', 'America/Phoenix', 'America/Los_Angeles', 'America/Anchorage', 'Pacific/Honolulu'];
/** Reads a datetime-local value as wall-clock time in the given zone. */
export function zonedToIso(local: string, tz: string) {
  const guess = new Date(local + ':00Z'); const at = (d: Date) => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(d).map((x) => [x.type, x.value])); return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute); };
  let t = guess.getTime(); for (let i = 0; i < 2; i++) t += guess.getTime() - at(new Date(t)); return new Date(t).toISOString();
}
export const isoToLocal = (iso: string, tz: string) => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(new Date(iso)).map((x) => [x.type, x.value])); return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`; };

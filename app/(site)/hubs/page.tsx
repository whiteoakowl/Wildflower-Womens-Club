import Link from 'next/link';
import { db } from '@/lib/supabase/server';
import { getViewer } from '@/lib/auth';
import { Empty, PageHeader } from '@/components/ui';
import { ActionButton } from '@/components/ui/forms';
import { UsMap } from '@/components/us-map';
import { followHub } from '@/lib/actions/community';
import { eventTime, plural } from '@/lib/format';
export const metadata = { title: 'City hubs' };
export default async function Hubs() {
  const s = await db(), v = await getViewer(); const [{ data: hubs }, { data: events }, { data: mine }] = await Promise.all([s.from('city_hubs').select('*, state:states(name)').eq('is_active', true).order('state_code').order('city'), s.from('events').select('id, title, starts_at, timezone, hub_id').eq('status', 'published').gte('starts_at', new Date().toISOString()).not('hub_id', 'is', null).order('starts_at').limit(300), v ? s.from('city_hub_followers').select('hub_id').eq('user_id', v.id) : { data: [] as any[] }]);
  const F = new Set(mine?.map((m) => m.hub_id)), of = (id: string) => (events ?? []).filter((e) => e.hub_id === id);
  return <div className="wrap py-10"><PageHeader title="City hubs" actions={<Link href="/events" className="btn btn-quiet">Event calendar</Link>}>A hub is simply a place on the map where members meet. You do not join one, and you never have to visit one.</PageHeader>
    {!hubs?.length ? <Empty title="Hubs are on their way" action={<Link href="/events/organize" className="btn btn-primary">Host the first meetup</Link>}>We open a hub when members in a city are ready to host. Yours could be the first.</Empty> : <><div className="card mb-8 p-3 sm:p-6"><UsMap pins={hubs.map((h) => ({ id: h.id, href: `#${h.slug}`, label: `${h.city}, ${h.state_code}`, count: of(h.id).length, lat: h.latitude, lng: h.longitude, state: (h.state as any)?.name ?? '' }))} /></div><ul className="grid gap-4 md:grid-cols-2">{hubs.map((h) => <li key={h.id} id={h.slug} className="card scroll-mt-28 p-5"><div className="flex items-start justify-between gap-3"><h2 className="text-[1.45rem]">{h.city}, {(h.state as any)?.name}</h2>{v && <ActionButton action={followHub} fields={{ hub: h.id }}>{F.has(h.id) ? 'Following' : 'Follow'}</ActionButton>}</div><p>{h.description}</p><p className="mt-2 text-soft">{plural(of(h.id).length, 'upcoming meetup')}</p><ul className="mt-2">{of(h.id).slice(0, 3).map((e) => <li key={e.id}><Link className="link" href={`/events/${e.id}`}>{e.title}</Link>, {eventTime(e.starts_at, e.timezone)}</li>)}</ul></li>)}</ul></>}</div>;
}

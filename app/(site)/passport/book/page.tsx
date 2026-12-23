import Link from 'next/link';
import { requireViewer } from '@/lib/auth';
import { loadPassport, photoLinks, stampUrl } from '@/lib/passport';
import { artUrl, date } from '@/lib/format';
import { NotReady } from '@/components/passport';
import { PassportBook, type Leaf } from '@/components/passport-book';
export const metadata = { title: 'My passport' };
export default async function Book() {
  const v = await requireViewer('/passport/book'), p = await loadPassport(v.id); if (!p.ready) return <NotReady />; const urls = await photoLinks(p.completions), name = v.profile.display_name;
  const leaves: Leaf[] = [{ kind: 'cover', name }, { kind: 'inside', name, number: p.passport.number, started: date(p.passport.started_on) }];
  for (const c of p.categories) {
    leaves.push({ kind: 'category', id: c.slug, title: c.name, intro: c.intro, art: artUrl(c.art_path), done: c.list.filter((e) => p.by.has(e.id)).length, stamps: c.list.map((e) => ({ src: p.by.has(e.id) ? stampUrl(e.stamp_path) : null, title: e.title, on: p.by.has(e.id), n: e.position })) });
    for (const e of c.list) { const done = p.by.get(e.id) ?? []; leaves.push({ kind: 'experience', title: e.title, slug: e.slug, category: c.name, stamp: stampUrl(e.stamp_path), n: e.position, on: done[0] ? date(done[0].completed_on, { month: 'short', day: 'numeric', year: 'numeric' }) : null, location: done[0]?.location ?? null, memory: done[0]?.favorite_memory ?? done[0]?.journal ?? null, times: done.length });
      for (const m of done) leaves.push({ kind: 'memory', id: m.id, title: e.title, when: date(m.completed_on), location: m.location, companions: m.companions, journal: m.journal, favorite: m.favorite_memory, discoveries: m.discoveries, notes: m.notes, photos: m.photos.map((x) => urls[x.path]).filter(Boolean) }); }
  }
  leaves.push({ kind: 'back', name, done: p.done.length, total: p.all.length, adventures: p.completions.length, since: date(p.passport.started_on) });
  return <div className="wrap py-5"><div className="mb-3 flex flex-wrap items-center justify-between gap-3"><h1 className="text-[1.7rem]">My passport</h1><Link href="/passport" className="link">Close the passport</Link></div><PassportBook leaves={leaves} /></div>;
}

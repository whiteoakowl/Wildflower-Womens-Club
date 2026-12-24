import { redirect } from 'next/navigation';
import Link from 'next/link';
import { Search } from 'lucide-react';
import { db } from '@/lib/supabase/server';
import { getViewer } from '@/lib/auth';
import { BadgeCard, BadgeGrid, Empty, PageHeader, Pager, Select } from '@/components/ui';
import { AutoForm } from '@/components/auto-form';
import { CHALLENGE_CATEGORY } from '@/lib/challenges';
import { cap, plural } from '@/lib/format';
export const metadata = { title: 'The Wilderwyn Badge Collection', description: 'Explore the Wilderwyn Badge Collection and discover your next adventure.' };
const SIZE = 30;
export default async function Library({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const p = await searchParams, supabase = await db(), viewer = await getViewer(), page = Math.max(1, +p.page || 1);
  const [{ data: cats }, { data: facets }] = await Promise.all([supabase.from('categories').select('*').eq('is_active', true).neq('id', CHALLENGE_CATEGORY).order('position'), supabase.from('badges').select('interests, skills').eq('status', 'published').eq('is_challenge', false)]);
  const uniq = (k: 'interests' | 'skills') => [...new Set((facets ?? []).flatMap((b) => b[k]))].sort().map((x) => [x, cap(x)] as [string, string]);
  const cat = cats?.find((c) => c.slug === p.category), recommended = p.sort === 'recommended' && viewer;
  let q = supabase.from('badges').select('id, slug, name, art_path, difficulty, hours_min', { count: 'exact' }).eq('status', 'published').eq('is_challenge', false);
  if (cat) q = q.or(`category_id.eq.${cat.id},also_in.cs.{${cat.id}}`);
  if (p.q) q = q.textSearch('search', p.q.slice(0, 80), { type: 'websearch', config: 'english' });
  if (p.difficulty) q = q.eq('difficulty', p.difficulty === 'advanced' || p.difficulty === 'intermediate' ? p.difficulty : 'beginner');
  if (p.setting === 'indoor' || p.setting === 'outdoor') q = q.in('setting', [p.setting, 'both']);
  if (p.time === 'short') q = q.lte('hours_max', 6); if (p.time === 'medium') q = q.gt('hours_max', 6).lte('hours_max', 15); if (p.time === 'long') q = q.gt('hours_max', 15);
  if (p.cost === 'free') q = q.eq('cost_min_cents', 0); if (p.cost === 'low') q = q.lte('cost_max_cents', 2500); if (p.cost === 'mid') q = q.lte('cost_max_cents', 6000);
  if (p.interest) q = q.contains('interests', [p.interest]); if (p.skill) q = q.contains('skills', [p.skill]); if (p.season) q = q.contains('seasons', [p.season]); if (p.place) q = q.eq('location_type', p.place);
  if (p.group === 'group') q = q.in('participation', ['group', 'either']); if (p.group === 'solo') q = q.in('participation', ['individual', 'either']);
  if (p.material) q = q.textSearch('search', p.material.slice(0, 60), { type: 'websearch', config: 'english' });
  if (recommended) { const ids = (await supabase.rpc('recommended_badges', { p_limit: 24 })).data?.map((b: any) => b.id) ?? []; q = q.in('id', ids); }
  q = p.sort === 'newest' ? q.order('published_at', { ascending: false }).order('name') : p.sort === 'popular' ? q.order('earned_count', { ascending: false }).order('started_count', { ascending: false }).order('name') : cat && p.sort !== 'name' ? q.order('position').order('name') : q.order('name');
  const { data: badges, count, error } = await q.range((page - 1) * SIZE, page * SIZE - 1);
  if (page > 1 && (error?.code === 'PGRST103' || (!error && !badges?.length))) redirect(`/badges?${new URLSearchParams({ ...p, page: '1' })}`);
  if (error) throw new Error(`Badge library: ${error.message}`); // never report a failed read as "0 badges"
  const [earned, active] = viewer ? await Promise.all([supabase.from('earned_badges').select('badge_id').eq('user_id', viewer.id), supabase.from('badge_progress').select('badge_id').eq('user_id', viewer.id).neq('status', 'completed')]) : [null, null];
  const E = new Set(earned?.data?.map((x) => x.badge_id)), A = new Set(active?.data?.map((x) => x.badge_id));
  const more = ['interest', 'skill', 'cost', 'season', 'place', 'group', 'material'].filter((k) => p[k]).length, any = Object.entries(p).some(([k, v]) => v && k !== 'page' && k !== 'sort');
  const href = (n: number) => `/badges?${new URLSearchParams({ ...p, page: String(n) })}`;
  return <div className="wrap py-10"><PageHeader title={cat ? cat.name : 'The Wilderwyn Badge Collection'}>{cat ? cat.description : 'What will you discover today? Search, filter, or simply wander until your next adventure finds you.'}</PageHeader>
    <AutoForm className="card mb-7 grid gap-3 p-4">
      <div className="grid gap-3 md:grid-cols-[1.6fr_1.2fr_1fr_1fr_1fr]"><label className="relative"><span className="sr-only">Search badges</span><Search size={20} className="absolute left-3 top-3 text-soft" aria-hidden /><input className="input pl-10" type="search" name="q" defaultValue={p.q} placeholder="Search badges" /></label>
        <Select name="category" label="Category" value={p.category} placeholder="All categories" options={(cats ?? []).map((c) => [c.slug, c.name])} /><Select name="difficulty" label="Difficulty" value={p.difficulty} placeholder="Any difficulty" options={[['beginner', 'Beginner friendly'], ['intermediate', 'Intermediate'], ['advanced', 'Advanced']]} /><Select name="setting" label="Indoor or outdoor" value={p.setting} placeholder="In or outdoors" options={[['indoor', 'Indoors'], ['outdoor', 'Outdoors']]} /><Select name="time" label="Time" value={p.time} placeholder="Any time" options={[['short', 'Up to 6 hours'], ['medium', '6 to 15 hours'], ['long', 'More than 15 hours']]} /></div>
      <details open={more > 0}><summary className="link w-fit">More filters{more ? ` (${more})` : ''}</summary><div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4"><Select name="interest" label="Interest" value={p.interest} placeholder="Any interest" options={uniq('interests')} /><Select name="skill" label="Skill" value={p.skill} placeholder="Any skill" options={uniq('skills')} /><Select name="cost" label="Cost" value={p.cost} placeholder="Any cost" options={[['free', 'Can be free'], ['low', 'Up to $25'], ['mid', 'Up to $60']]} /><Select name="season" label="Season" value={p.season} placeholder="Any season" options={['spring', 'summer', 'autumn', 'winter'].map((s) => [s, cap(s)])} /><Select name="place" label="Location" value={p.place} placeholder="Any location" options={[['home', 'At home'], ['garden', 'In a garden'], ['community', 'In the community'], ['destination', 'A place to visit'], ['farm', 'On a farm'], ['water', 'On the water'], ['anywhere', 'Anywhere']]} /><Select name="group" label="Alone or together" value={p.group} placeholder="Alone or together" options={[['solo', 'Good on your own'], ['group', 'Good with others']]} /><input className="input" name="material" defaultValue={p.material} placeholder="Material, such as yarn" aria-label="Material" /></div></details>
      <div className="flex flex-wrap items-center justify-between gap-3"><p aria-live="polite" className="text-soft">{plural(count ?? 0, 'badge')}{recommended ? ' picked for you' : ''}{(any || recommended) && <> <Link href="/badges" className="link ml-2">{recommended ? 'See all badges' : 'Clear filters'}</Link></>}</p><div className="flex items-center gap-2"><Select name="sort" label="Sort" className="input w-auto" value={p.sort ?? (cat ? '' : 'name')} options={[...(cat ? [['', 'Club order'] as [string, string]] : []), ['name', 'A to Z'], ['popular', 'Most popular'], ['newest', 'Newest'], ...(viewer ? [['recommended', 'Recommended for me'] as [string, string]] : [])]} /><button className="btn btn-quiet">Apply</button></div></div>
    </AutoForm>
    {cat?.safety_note && <p className="mb-6 rounded-[10px] bg-butter px-4 py-3">{cat.safety_note}</p>}
    {badges?.length ? <BadgeGrid>{badges.map((b) => <BadgeCard key={b.id} badge={b} state={E.has(b.id) ? 'earned' : A.has(b.id) ? 'active' : undefined} />)}</BadgeGrid> : <Empty title="No badges match all of that" art="/patches/mushroom-education.webp" action={<Link href="/badges" className="btn btn-primary">Clear filters</Link>}>Try removing a filter. If the badge you want does not exist, you can suggest it.</Empty>}
    <Pager page={page} total={count ?? 0} size={SIZE} href={href} />
    <p className="mt-10 text-center">Have an idea for a badge? <Link className="link" href="/suggest">Suggest it</Link>. Ready for something bigger? <Link className="link" href="/challenges">See the Wildflower Challenges</Link></p></div>;
}

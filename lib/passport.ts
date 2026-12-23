import 'server-only';
import { cache } from 'react';
import { db } from '@/lib/supabase/server';
import { signMany } from '@/lib/storage';
import { artUrl } from '@/lib/format';
export const PRIORITY: Record<number, string> = { 1: 'As soon as I can', 2: 'Someday soon', 3: 'One day' };
export type Experience = { id: string; category_id: string; slug: string; title: string; position: number; status: string; is_repeatable: boolean; art_path: string | null; stamp_path: string | null; patch_path: string | null; patch_print_path: string | null; thread_colors: string[] };
export type Completion = { id: string; experience_id: string; completed_on: string; location: string | null; companions: string | null; journal: string | null; favorite_memory: string | null; discoveries: string | null; notes: string | null; is_favorite: boolean; created_at: string; photos: { id: string; path: string }[] };
export type Wish = { experience_id: string; priority: number; planned: boolean; planned_for: string | null; note: string | null; created_at: string };
export type Category = { id: string; slug: string; name: string; intro: string; art_path: string | null; print_art_path: string | null; status: string; list: Experience[] };
/** Everything in one member's passport. Row level security limits every query to the person who is signed in. */
export const loadPassport = cache(async (userId: string) => {
  const s = await db(), [me, cats, exps, comps, wish] = await Promise.all([
    s.rpc('open_passport').maybeSingle(), s.from('adventure_categories').select('*').order('position').order('name'),
    s.from('adventure_experiences').select('id, category_id, slug, title, position, status, is_repeatable, art_path, stamp_path, patch_path, patch_print_path, thread_colors').order('position').order('title'),
    s.from('member_completed_experiences').select('*, photos:member_adventure_photos(id, path)').eq('user_id', userId).order('completed_on', { ascending: false }).order('created_at', { ascending: false }).order('position', { referencedTable: 'member_adventure_photos' }),
    s.from('member_adventure_wishlist').select('*').eq('user_id', userId).order('created_at', { ascending: false }),
  ]);
  const completions = (comps.data ?? []) as Completion[], wishes = (wish.data ?? []) as Wish[], by = new Map<string, Completion[]>();
  for (const c of completions) by.set(c.experience_id, [...(by.get(c.experience_id) ?? []), c]);
  // An experience that was taken down stays in the passport of anyone who has done it.
  const list = ((exps.data ?? []) as Experience[]).filter((e) => e.status === 'published' || by.has(e.id));
  const categories: Category[] = (cats.data ?? []).map((c) => ({ ...c, list: list.filter((e) => e.category_id === c.id) })).filter((c) => c.list.length);
  const all = categories.flatMap((c) => c.list), experience = new Map(all.map((e) => [e.id, e])), category = new Map(categories.map((c) => [c.id, c]));
  const passport = me.data as { number: string; started_on: string } | null;
  return { ready: all.length > 0 && !!passport, passport: passport ?? { number: '', started_on: '' }, categories, all, completions: completions.filter((c) => experience.has(c.experience_id)), wishes: wishes.filter((w) => experience.has(w.experience_id)), by, experience, category, done: all.filter((e) => by.has(e.id)) };
});
export type Passport = Awaited<ReturnType<typeof loadPassport>>;
export const photoLinks = (list: Completion[]) => signMany('member-uploads', list.flatMap((c) => c.photos.map((p) => p.path)));
export const stampUrl = (p: string | null) => (p ? artUrl(p) : null);

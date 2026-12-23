'use server';
import { revalidatePath } from 'next/cache';
import { action, must, str, UserError, uuid } from '@/lib/action';
import { requireAdmin } from '@/lib/auth';
import { db } from '@/lib/supabase/server';
const refresh = () => revalidatePath('/', 'layout');
/** Adds the starting categories and experiences that are missing. Anything already there keeps the administrator's own changes. */
export const loadExperiences = action(async () => {
  await requireAdmin(); const s = await db(), cats = (await import('@/content/passport/experiences.json')).default as any[];
  must(await s.from('adventure_categories').upsert(cats.map(({ slug, name, intro, art_path, print_art_path, position }) => ({ slug, name, intro, art_path, print_art_path, position })), { onConflict: 'slug', ignoreDuplicates: true }).select('id'));
  const ids = Object.fromEntries((must(await s.from('adventure_categories').select('id, slug')) as any[]).map((c) => [c.slug, c.id]));
  const rows = cats.flatMap((c) => c.list.map(({ number, ...e }: any) => ({ safety_note: null, ...e, position: number, status: 'published', category_id: ids[c.slug] }))); let added = 0;
  for (let i = 0; i < rows.length; i += 45) added += (must(await s.from('adventure_experiences').upsert(rows.slice(i, i + 45), { onConflict: 'slug', ignoreDuplicates: true }).select('id')) as any[]).length;
  refresh(); return { ok: true, message: added ? `${added} experiences added. The passport is open.` : 'Every experience is already here.' };
});
export const setExperienceStatus = action(async (f) => { await requireAdmin(); const status = str(f, 'status'); if (!['published', 'draft', 'archived'].includes(status)) throw new UserError('Unknown status.'); must(await (await db()).from('adventure_experiences').update({ status }).eq('id', uuid(f, 'id')).select('id').single()); refresh(); });
/** Trades places with the neighbor above or below in the same category. */
export const moveExperience = action(async (f) => {
  await requireAdmin(); const s = await db(), id = uuid(f, 'id'), category = uuid(f, 'category'), list = must(await s.from('adventure_experiences').select('id, position').eq('category_id', category).order('position').order('title')) as { id: string; position: number }[];
  const i = list.findIndex((x) => x.id === id), j = i + (str(f, 'dir') === 'up' ? -1 : 1); if (i < 0 || j < 0 || j >= list.length) return;
  const slots = list.map((x) => x.position).sort((a, b) => a - b); for (let n = 1; n < slots.length; n++) if (slots[n] <= slots[n - 1]) slots[n] = slots[n - 1] + 1;
  [list[i], list[j]] = [list[j], list[i]]; for (const [n, x] of list.entries()) if (x.position !== slots[n]) must(await s.from('adventure_experiences').update({ position: slots[n] }).eq('id', x.id).select('id')); refresh();
});

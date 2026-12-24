'use server';
import { revalidatePath } from 'next/cache';
import { action, must, str, UserError, uuid } from '@/lib/action';
import { requireAdmin } from '@/lib/auth';
import { db } from '@/lib/supabase/server';
import manifest from '@/content/expansion/build/manifest.json';
const refresh = () => revalidatePath('/', 'layout');
/** Adds one category's new badges, ten at a time. Badges that are already here are left as they are, so this is safe to repeat. */
export const addBadges = action(async (f) => {
  await requireAdmin(); const slug = str(f, 'category'); if (!manifest.some((m) => m.slug === slug)) throw new UserError('Unknown category.');
  const s = await db(), rows = (await import(`@/content/expansion/build/${slug}.json`)).default as any[]; let added = 0;
  for (let i = 0; i < rows.length; i += 10) added += must(await s.rpc('install_badges', { p_badges: rows.slice(i, i + 10) })) as unknown as number || 0;
  refresh(); return { ok: true, data: added };
});
export const setBadgeStatus = action(async (f) => { await requireAdmin(); const status = str(f, 'status'); if (!['published', 'draft', 'archived'].includes(status)) throw new UserError('Unknown status.'); must(await (await db()).from('badges').update({ status }).eq('id', uuid(f, 'id')).select('id').single()); refresh(); });
/** Trades places with the neighbor above or below. */
export const moveItem = action(async (f) => {
  await requireAdmin(); const s = await db(), id = uuid(f, 'id'), badges = str(f, 'kind') === 'badges';
  const list = must(await (badges ? s.from('badges').select('id').eq('category_id', uuid(f, 'category')).eq('is_challenge', false).order('position').order('name').limit(1000) : s.from('categories').select('id').neq('slug', 'wildflower-challenges').order('position').order('name'))) as { id: string }[], ids = list.map((x) => x.id), i = ids.indexOf(id), j = i + (str(f, 'dir') === 'up' ? -1 : 1);
  if (i < 0 || j < 0 || j >= ids.length) return; [ids[i], ids[j]] = [ids[j], ids[i]]; const r = await s.rpc('set_order', { p_kind: badges ? 'badges' : 'categories', p_ids: ids }); if (r.error) must(r); refresh();
});

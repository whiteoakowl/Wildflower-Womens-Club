'use server';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { action, all, bool, must, opt, str, UserError, uuid } from '@/lib/action';
import { requireViewer } from '@/lib/auth';
import { db } from '@/lib/supabase/server';
const fresh = () => revalidatePath('/', 'layout');
const day = (f: FormData, k: string, required = false) => { const v = str(f, k, 10); if (!v && !required) return null; if (!/^\d{4}-\d\d-\d\d$/.test(v) || v < '1900-01-01' || Number.isNaN(+new Date(v))) throw new UserError('Please choose a date.'); return v; };

export const toggleWish = action(async (f) => {
  const v = await requireViewer(), s = await db(), experience_id = uuid(f, 'experience');
  if (str(f, 'on') === 'no') must(await s.from('member_adventure_wishlist').delete().eq('user_id', v.id).eq('experience_id', experience_id).select('experience_id'));
  else must(await s.from('member_adventure_wishlist').upsert({ user_id: v.id, experience_id }, { onConflict: 'user_id,experience_id', ignoreDuplicates: true }).select('experience_id'));
  fresh();
});
export const saveWish = action(async (f) => {
  const v = await requireViewer(), planned_for = day(f, 'planned_for'), priority = Number(str(f, 'priority')); if (![1, 2, 3].includes(priority)) throw new UserError('Please choose a priority.');
  const rows = must(await (await db()).from('member_adventure_wishlist').update({ priority, planned: bool(f, 'planned') || !!planned_for, planned_for, note: opt(f, 'note', 2000) }).eq('user_id', v.id).eq('experience_id', uuid(f, 'experience')).select('experience_id'));
  if (!rows.length) throw new UserError('That adventure is no longer on your wishlist.'); fresh(); return { ok: true, message: 'Saved.' };
});
const memory = (f: FormData) => ({ completed_on: day(f, 'completed_on', true), location: opt(f, 'location', 200), companions: opt(f, 'companions', 300), journal: opt(f, 'journal', 20000), favorite_memory: opt(f, 'favorite_memory', 4000), discoveries: opt(f, 'discoveries', 4000), notes: opt(f, 'notes', 4000), is_favorite: bool(f, 'is_favorite') });
/** Makes the saved photos match the ones left in the form, and removes the files of any that were taken out. */
async function syncPhotos(f: FormData, userId: string, completion_id: string) {
  const s = await db(), want = [...new Set(all(f, 'photos'))]; if (want.length > 12) throw new UserError('Each memory can hold up to 12 photos.');
  if (want.some((p) => !p.startsWith(userId + '/') || p.includes('..'))) throw new UserError('That file could not be used.');
  const have = must(await s.from('member_adventure_photos').select('id, path').eq('completion_id', completion_id)), gone = have.filter((p) => !want.includes(p.path)), add = want.filter((p) => !have.some((h) => h.path === p));
  if (gone.length) { must(await s.from('member_adventure_photos').delete().in('id', gone.map((p) => p.id)).select('id')); await s.storage.from('member-uploads').remove(gone.map((p) => p.path)); }
  if (add.length) must(await s.from('member_adventure_photos').insert(add.map((path) => ({ completion_id, user_id: userId, path, position: want.indexOf(path) }))).select('id'));
}
export const completeExperience = action(async (f) => {
  const v = await requireViewer(), s = await db(), row = must(await s.from('member_completed_experiences').insert({ ...memory(f), user_id: v.id, experience_id: uuid(f, 'experience') }).select('id').single());
  try { await syncPhotos(f, v.id, row.id); } catch (e) { await s.from('member_completed_experiences').delete().eq('id', row.id); throw e; }
  fresh(); redirect(`/passport/memories/${row.id}?new=1`);
});
export const saveMemory = action(async (f) => {
  const v = await requireViewer(), id = uuid(f, 'id'), rows = must(await (await db()).from('member_completed_experiences').update(memory(f)).eq('id', id).eq('user_id', v.id).select('id'));
  if (!rows.length) throw new UserError('That memory could not be found.'); await syncPhotos(f, v.id, id); fresh(); redirect(`/passport/memories/${id}?saved=1`);
});
export const favoriteMemory = action(async (f) => { const v = await requireViewer(); must(await (await db()).from('member_completed_experiences').update({ is_favorite: str(f, 'on') !== 'no' }).eq('id', uuid(f, 'id')).eq('user_id', v.id).select('id')); fresh(); });
export const deleteMemory = action(async (f) => {
  const v = await requireViewer(), s = await db(), id = uuid(f, 'id'), photos = must(await s.from('member_adventure_photos').select('path').eq('completion_id', id).eq('user_id', v.id));
  must(await s.from('member_completed_experiences').delete().eq('id', id).eq('user_id', v.id).select('id')); if (photos.length) await s.storage.from('member-uploads').remove(photos.map((p) => p.path));
  fresh(); redirect('/passport/memories');
});

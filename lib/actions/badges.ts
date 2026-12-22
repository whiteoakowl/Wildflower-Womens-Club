'use server';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { action, must, opt, str, UserError, uuid } from '@/lib/action';
import { requireViewer } from '@/lib/auth';
import { db } from '@/lib/supabase/server';
const slugOf = (f: FormData) => str(f, 'slug').replace(/[^a-z0-9-]/g, '');
const refresh = (slug: string) => { revalidatePath(`/badges/${slug}`, 'layout'); revalidatePath('/dashboard'); };

export const startBadge = action(async (f) => { await requireViewer(); must(await (await db()).rpc('start_badge', { p_badge: uuid(f, 'badge') })); refresh(slugOf(f)); redirect(`/badges/${slugOf(f)}/work`); });
export const pauseBadge = action(async (f) => { await requireViewer(); must(await (await db()).rpc('pause_badge', { p_badge: uuid(f, 'badge') })); refresh(slugOf(f)); });
export const toggleRequirement = action(async (f) => {
  const v = await requireViewer(), supabase = await db(), progress_id = uuid(f, 'progress'), requirement_id = uuid(f, 'requirement');
  if (str(f, 'done') === 'yes') must(await supabase.from('badge_requirement_completions').delete().eq('progress_id', progress_id).eq('requirement_id', requirement_id));
  else must(await supabase.from('badge_requirement_completions').upsert({ progress_id, requirement_id, user_id: v.id }, { ignoreDuplicates: true }));
  refresh(slugOf(f));
});
export const saveRequirementNote = action(async (f) => {
  await requireViewer(); must(await (await db()).from('badge_requirement_completions').update({ note: opt(f, 'note', 2000) }).eq('progress_id', uuid(f, 'progress')).eq('requirement_id', uuid(f, 'requirement')));
  refresh(slugOf(f)); return { ok: true, message: 'Note saved.' };
});
export const saveReflection = action(async (f) => { await requireViewer(); must(await (await db()).from('badge_progress').update({ reflection: opt(f, 'reflection', 8000) }).eq('id', uuid(f, 'progress'))); refresh(slugOf(f)); return { ok: true, message: 'Reflection saved.' }; });
export const addProgressFiles = action(async (f) => {
  const v = await requireViewer(), progress_id = uuid(f, 'progress');
  const files = f.getAll('files').map((x) => { try { return JSON.parse(String(x)); } catch { return null; } }).filter((x) => x && typeof x.path === 'string' && x.path.startsWith(v.id + '/') && !x.path.includes('..')).slice(0, 12);
  if (!files.length) throw new UserError('Choose a photo or PDF first.');
  must(await (await db()).from('progress_files').insert(files.map((x) => ({ progress_id, user_id: v.id, file_path: x.path, file_name: String(x.name).slice(0, 200), mime_type: String(x.type).slice(0, 80), caption: opt(f, 'caption', 300) }))));
  refresh(slugOf(f)); return { ok: true, message: files.length > 1 ? 'Files added.' : 'File added.' };
});
export const removeProgressFile = action(async (f) => {
  await requireViewer(); const supabase = await db();
  const row = (must(await supabase.from('progress_files').delete().eq('id', uuid(f, 'file')).select('file_path')) as any[])[0]; if (!row) throw new UserError('That file can no longer be removed.');
  await supabase.storage.from('member-uploads').remove([row.file_path]); refresh(slugOf(f));
});
export const submitBadge = action(async (f) => {
  await requireViewer(); if (f.get('honest') !== 'on') throw new UserError('Please confirm that you completed the requirements yourself.');
  const r = must(await (await db()).rpc('submit_badge', { p_badge: uuid(f, 'badge'), p_statement: opt(f, 'statement', 5000), p_instructor_name: opt(f, 'instructor_name', 200), p_instructor_credentials: opt(f, 'instructor_credentials', 500) }));
  refresh(slugOf(f)); revalidatePath('/collection');
  redirect(`/badges/${slugOf(f)}/work?${r === 'earned' ? 'earned' : 'sent'}=1`);
});
export const submitQuiz = action(async (f) => {
  await requireViewer(); const n = Math.min(60, parseInt(str(f, 'count'), 10) || 0);
  const answers = Array.from({ length: n }, (_, i) => { const a = str(f, `q${i}`); if (a === '') throw new UserError('Please answer every question.'); return parseInt(a, 10); });
  const r: any = must(await (await db()).rpc('submit_quiz', { p_badge: uuid(f, 'badge'), p_answers: answers })); refresh(slugOf(f));
  return r.passed ? { ok: true, message: `You passed with ${r.score}%. Well done.`, data: r } : { error: `You scored ${r.score}%, with ${r.correct} of ${r.total} correct. Look back through the guide and try again.` };
});
export const toggleChallengeTask = action(async (f) => {
  await requireViewer(); const done = (await (await db()).rpc('toggle_challenge_task', { p_task: uuid(f, 'task') })); if (done.error) must(done);
  revalidatePath('/challenges', 'layout'); revalidatePath('/dashboard'); if (done.data) return { ok: true, message: 'Challenge complete. Your award is in your collection.' };
});

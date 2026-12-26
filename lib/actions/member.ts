'use server';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { action, all, bool, lines, must, need, opt, str, UserError, uuid } from '@/lib/action';
import { getViewer, requireViewer } from '@/lib/auth';
import { db } from '@/lib/supabase/server';
import { serviceDb } from '@/lib/supabase/admin';
import { stripe, stripeReady } from '@/lib/stripe';
import { isHuman } from '@/lib/human';
import { throttle } from '@/lib/throttle';
import { NOTIFY_KINDS, DASHBOARD_CARDS } from '@/lib/member-options';
const own = (id: string, p: string | null) => { if (p && (!p.startsWith(id + '/') || p.includes('..'))) throw new UserError('That file could not be used.'); return p; };

export const sendContact = action(async (f) => {
  if (!isHuman(f)) return { ok: true, message: 'Thank you. We will reply by email.' };
  const email = need(f, 'email', 'Email', 200); if (!/^\S+@\S+\.\S+$/.test(email)) throw new UserError('Please enter a valid email address.');
  if ((str(f, 'message').match(/https?:\/\/|www\./gi) ?? []).length > 2) throw new UserError('Please use no more than two links.');
  await throttle('contact', 4, 3600); const v = await getViewer();
  must(await serviceDb().from('contact_messages').insert({ user_id: v?.id ?? null, name: need(f, 'name', 'Name', 100), email, topic: str(f, 'topic', 40) || 'general', message: need(f, 'message', 'Message', 5000) }));
  return { ok: true, message: 'Thank you. Your message has reached our team, and we will reply by email.' };
});
export const updateProfile = action(async (f) => {
  const v = await requireViewer(), avatar = opt(f, 'avatar_path');
  must(await (await db()).from('profiles').update({ display_name: need(f, 'display_name', 'Display name', 60), certificate_name: opt(f, 'certificate_name', 80), bio: opt(f, 'bio', 1000), state_code: opt(f, 'state_code', 2), city: opt(f, 'city', 80), interests: all(f, 'interests').slice(0, 40), ...(avatar ? { avatar_path: own(v.id, avatar) } : {}) }).eq('id', v.id));
  revalidatePath('/', 'layout'); return { ok: true, message: 'Your profile is saved.' };
});
export const removeAvatar = action(async () => { const v = await requireViewer(), s = await db(); if (v.profile.avatar_path) await s.storage.from('avatars').remove([v.profile.avatar_path]); must(await s.from('profiles').update({ avatar_path: null }).eq('id', v.id)); revalidatePath('/', 'layout'); });
export const updatePrivacy = action(async (f) => {
  const v = await requireViewer(), visibility = str(f, 'visibility'); if (!['private', 'members', 'public'].includes(visibility)) throw new UserError('Please choose who can see your profile.');
  must(await (await db()).from('profiles').update({ visibility, show_location: bool(f, 'show_location'), show_badges: bool(f, 'show_badges') }).eq('id', v.id));
  revalidatePath('/', 'layout'); return { ok: true, message: 'Your privacy choices are saved.' };
});
export const updateNotify = action(async (f) => {
  const v = await requireViewer(); const notify = Object.fromEntries(NOTIFY_KINDS.map(([k]) => [k, { app: bool(f, `app_${k}`), email: bool(f, `email_${k}`) }]));
  must(await (await db()).from('user_preferences').update({ notify }).eq('user_id', v.id)); revalidatePath('/account'); return { ok: true, message: 'Your notification choices are saved.' };
});
export const updateDashboard = action(async (f) => {
  const v = await requireViewer(), show = new Set(all(f, 'show'));
  const { data: was } = await (await db()).from('user_preferences').select('dashboard').eq('user_id', v.id).single();
  must(await (await db()).from('user_preferences').update({ dashboard: { ...was?.dashboard, hidden: DASHBOARD_CARDS.map(([k]) => k).filter((k) => !show.has(k)) } }).eq('user_id', v.id)); revalidatePath('/dashboard'); return { ok: true, message: 'Your dashboard is updated.' };
});
export const updateBook = action(async (f) => {
  const v = await requireViewer(), pick = (k: string, o: string[]) => (o.includes(str(f, k)) ? str(f, k) : o[0]);
  must(await (await db()).from('user_preferences').update({ badge_book: { title: opt(f, 'title', 60), subtitle: opt(f, 'subtitle', 100), cover: pick('cover', ['meadow', 'forest', 'plum', 'cream']), layout: pick('layout', ['classic', 'gallery']), journal: bool(f, 'journal'), certificates: bool(f, 'certificates'), photos: bool(f, 'photos') } }).eq('user_id', v.id));
  revalidatePath('/badge-book'); return { ok: true, message: 'Your Badge Book is updated.' };
});
export const saveJournal = action(async (f) => {
  const v = await requireViewer(), s = await db(), id = opt(f, 'id'), photos = all(f, 'photos').slice(0, 8); photos.forEach((p) => own(v.id, p));
  const journal = opt(f, 'journal') ?? must(await s.from('journals').select('id').eq('user_id', v.id).order('created_at').limit(1).single()).id;
  const row = { journal_id: journal, user_id: v.id, title: need(f, 'title', 'Title', 160), body: str(f, 'body', 20000), entry_date: str(f, 'entry_date') || new Date().toISOString().slice(0, 10), badge_id: opt(f, 'badge'), include_in_book: bool(f, 'include_in_book'), photo_paths: photos };
  must(id ? await s.from('journal_entries').update(row).eq('id', uuid(f, 'id')).eq('user_id', v.id) : await s.from('journal_entries').insert(row));
  revalidatePath('/journal'); redirect('/journal');
});
export const deleteJournal = action(async (f) => {
  const v = await requireViewer(), s = await db(); const row = (must(await s.from('journal_entries').delete().eq('id', uuid(f, 'id')).eq('user_id', v.id).select('photo_paths')) as any[])[0];
  if (row?.photo_paths.length) await s.storage.from('member-uploads').remove(row.photo_paths); revalidatePath('/journal'); redirect('/journal');
});
export const createJournal = action(async (f) => { const v = await requireViewer(); must(await (await db()).from('journals').insert({ user_id: v.id, title: need(f, 'title', 'Name', 120) })); revalidatePath('/journal'); return { ok: true, message: 'Journal created.' }; });
export const deleteJournalBook = action(async (f) => {
  const v = await requireViewer(), s = await db(), id = uuid(f, 'id'); const { count } = await s.from('journal_entries').select('id', { count: 'exact', head: true }).eq('journal_id', id);
  if (count) throw new UserError('Move or delete its entries first.'); must(await s.from('journals').delete().eq('id', id).eq('user_id', v.id)); revalidatePath('/journal'); redirect('/journal');
});
export const markRead = action(async (f) => {
  const v = await requireViewer(), id = opt(f, 'id'); let q = (await db()).from('notifications').update({ read_at: new Date().toISOString() }).eq('user_id', v.id).is('read_at', null); if (id) q = q.eq('id', uuid(f, 'id'));
  must(await q); revalidatePath('/', 'layout'); const to = str(f, 'link'); if (/^\/(?![/\\])/.test(to)) redirect(to);
});
export const clearRead = action(async () => { const v = await requireViewer(); must(await (await db()).from('notifications').delete().eq('user_id', v.id).not('read_at', 'is', null)); revalidatePath('/notifications'); });
export const blockMember = action(async (f) => { const v = await requireViewer(); must(await (await db()).from('blocked_users').upsert({ blocker_id: v.id, blocked_id: uuid(f, 'member') }, { ignoreDuplicates: true })); revalidatePath('/', 'layout'); return { ok: true, message: 'Blocked. You will not see each other’s posts.' }; });
export const unblockMember = action(async (f) => { const v = await requireViewer(); must(await (await db()).from('blocked_users').delete().eq('blocker_id', v.id).eq('blocked_id', uuid(f, 'member'))); revalidatePath('/', 'layout'); });
export const reportContent = action(async (f) => {
  const v = await requireViewer(), target = str(f, 'target'); if (!['post_id', 'comment_id', 'member_id'].includes(target)) throw new UserError('That could not be reported.');
  must(await (await db()).from('forum_reports').insert({ reporter_id: v.id, [target]: uuid(f, 'id'), reason: need(f, 'reason', 'A reason'), details: opt(f, 'details', 2000) })); return { ok: true, message: 'Thank you. A moderator will take a look.' };
});
export const requestBadge = action(async (f) => {
  const v = await requireViewer('/suggest'), id = opt(f, 'id');
  const row = { name: need(f, 'name', 'Badge name', 100), category_id: opt(f, 'category_id'), description: need(f, 'description', 'Description', 4000), reason: opt(f, 'reason', 4000), activities: opt(f, 'activities', 4000), accomplishments: opt(f, 'accomplishments', 4000), difficulty: opt(f, 'difficulty'), comments: opt(f, 'comments', 4000) };
  const s = await db(); must(id ? await s.from('badge_requests').update({ ...row, status: 'pending' }).eq('id', uuid(f, 'id')) : await s.from('badge_requests').insert({ ...row, user_id: v.id }));
  revalidatePath('/suggest'); redirect('/suggest?sent=1');
});
export const proposeBadge = action(async (f) => {
  const v = await requireViewer('/suggest'), id = opt(f, 'id'), art = opt(f, 'artwork_path'); if (!v.can('submit_proposals')) throw new UserError('Full proposals are part of a paid membership. You can still send a badge request.');
  const row = { title: need(f, 'title', 'Badge title', 100), description: need(f, 'description', 'Description', 4000), mission: need(f, 'mission', 'Mission', 2000), category_id: opt(f, 'category_id'), objectives: lines(f, 'objectives'), requirements: lines(f, 'requirements'), guide_content: opt(f, 'guide_content'), artwork_idea: opt(f, 'artwork_idea', 2000), ...(art ? { artwork_path: own(v.id, art) } : {}), materials: lines(f, 'materials'), difficulty: opt(f, 'difficulty'), supporting_references: opt(f, 'supporting_references', 4000) };
  if (!row.requirements.length) throw new UserError('Add at least one requirement.');
  const s = await db(); must(id ? await s.from('custom_badge_proposals').update({ ...row, status: 'pending' }).eq('id', uuid(f, 'id')) : await s.from('custom_badge_proposals').insert({ ...row, user_id: v.id }));
  revalidatePath('/suggest'); redirect('/suggest?sent=1');
});
export const deleteAccount = action(async (f) => {
  const v = await requireViewer('/account'); if (str(f, 'confirm') !== 'DELETE') throw new UserError('Type DELETE to confirm.');
  const s = await db(); const check = await s.auth.signInWithPassword({ email: v.email, password: String(f.get('password') ?? '') }); if (check.error) throw new UserError('That password does not match.');
  const admin = serviceDb();
  if (v.isAdmin) { const { count } = await admin.from('user_roles').select('user_id', { count: 'exact', head: true }).eq('role', 'admin'); if ((count ?? 0) <= 1) throw new UserError('Make someone else an administrator first.'); }
  if (v.subscription) { if (!stripeReady()) throw new UserError('Please contact us so we can cancel your membership first.'); await stripe().subscriptions.cancel(v.subscription.stripe_subscription_id); }
  for (const b of ['avatars', 'member-uploads', 'forum-photos', 'event-photos']) await removeFolder(admin, b, v.id);
  const { error } = await admin.auth.admin.deleteUser(v.id); if (error) throw new Error(error.message);
  await s.auth.signOut(); redirect('/?goodbye=1');
});
async function removeFolder(admin: ReturnType<typeof serviceDb>, bucket: string, prefix: string) {
  for (;;) { const { data } = await admin.storage.from(bucket).list(prefix, { limit: 500 }); if (!data?.length) return; const { error } = await admin.storage.from(bucket).remove(data.map((o) => `${prefix}/${o.name}`)); if (error) throw new Error(error.message); if (data.length < 500) return; }
}
/** The first sign-in offer to install the app has been answered, so it is not shown again. */
export async function closeAppOffer() { const v = await requireViewer(), s = await db(), { data } = await s.from('user_preferences').select('dashboard').eq('user_id', v.id).single(); if (data && !data.dashboard?.app_offer) must(await s.from('user_preferences').update({ dashboard: { ...data.dashboard, app_offer: 'answered' } }).eq('user_id', v.id)); }

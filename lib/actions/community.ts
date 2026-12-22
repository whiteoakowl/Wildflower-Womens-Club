'use server';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { action, all, bool, must, need, opt, str, UserError, uuid } from '@/lib/action';
import { requireViewer } from '@/lib/auth';
import { db } from '@/lib/supabase/server';
import { EVENT_KINDS, TIMEZONES, zonedToIso } from '@/lib/format';

export const createPost = action(async (f) => {
  const v = await requireViewer('/community');
  const r = must(await (await db()).from('forum_posts').insert({ forum_id: uuid(f, 'forum'), author_id: v.id, kind: str(f, 'kind') || 'discussion', title: need(f, 'title', 'Title', 160), body: need(f, 'body', 'Message', 12000), photo_paths: all(f, 'photos').slice(0, 6) }).select('id').single());
  revalidatePath('/community', 'layout'); redirect(`/community/post/${r.id}`);
});
export const editPost = action(async (f) => {
  await requireViewer(); const id = uuid(f, 'id'); const r = must(await (await db()).from('forum_posts').update({ title: need(f, 'title', 'Title', 160), body: need(f, 'body', 'Message', 12000) }).eq('id', id).select('id')) as any[];
  if (!r.length) throw new UserError('This post can no longer be edited.'); revalidatePath(`/community/post/${id}`); return { ok: true, message: 'Saved.' };
});
export const addComment = action(async (f) => {
  const v = await requireViewer(), post = uuid(f, 'post'); must(await (await db()).from('forum_comments').insert({ post_id: post, parent_id: opt(f, 'parent') ? uuid(f, 'parent') : null, author_id: v.id, body: need(f, 'body', 'Reply', 6000) }));
  revalidatePath(`/community/post/${post}`); return { ok: true };
});
export const editComment = action(async (f) => { await requireViewer(); const r = must(await (await db()).from('forum_comments').update({ body: need(f, 'body', 'Reply', 6000) }).eq('id', uuid(f, 'id')).select('id')) as any[]; if (!r.length) throw new UserError('This reply can no longer be edited.'); revalidatePath('/community', 'layout'); return { ok: true, message: 'Saved.' }; });
export const react = action(async (f) => {
  const v = await requireViewer(), s = await db(), target = str(f, 'target') === 'comment' ? 'comment_id' : 'post_id', id = uuid(f, 'id'), kind = str(f, 'kind');
  const gone = must(await s.from('forum_reactions').delete().eq('user_id', v.id).eq(target, id).eq('kind', kind).select('id')) as any[];
  if (!gone.length) must(await s.from('forum_reactions').insert({ user_id: v.id, [target]: id, kind })); revalidatePath('/community', 'layout');
});
export const moderate = action(async (f) => {
  await requireViewer(); const act = str(f, 'do'), kind = str(f, 'kind'); must(await (await db()).rpc('moderate_content', { p_kind: kind, p_id: uuid(f, 'id'), p_action: act }));
  revalidatePath('/community', 'layout'); revalidatePath('/admin', 'layout'); const to = str(f, 'to'); if (to.startsWith('/community')) redirect(to);
});

export const rsvp = action(async (f) => { const id = uuid(f, 'event'); await requireViewer(`/events/${id}`); const r = must(await (await db()).rpc('rsvp_event', { p_event: id, p_going: str(f, 'going') === 'yes' })); revalidatePath(`/events/${id}`); return { ok: true, message: r === 'going' ? 'You are on the list.' : r === 'waitlist' ? 'This event is full, so you are on the waitlist.' : 'Your RSVP is cancelled.' }; });
export const saveEvent = action(async (f) => { const v = await requireViewer(), s = await db(), id = uuid(f, 'event'); const gone = must(await s.from('event_saves').delete().eq('event_id', id).eq('user_id', v.id).select('event_id')) as any[]; if (!gone.length) must(await s.from('event_saves').insert({ event_id: id, user_id: v.id })); revalidatePath('/events', 'layout'); });
export const reportEvent = action(async (f) => { const v = await requireViewer(); must(await (await db()).from('event_reports').insert({ event_id: uuid(f, 'event'), reporter_id: v.id, reason: need(f, 'reason', 'A reason', 60), details: opt(f, 'details', 2000) })); return { ok: true, message: 'Thank you. A moderator will take a look.' }; });
export const followHub = action(async (f) => { const v = await requireViewer('/hubs'), s = await db(), id = uuid(f, 'hub'); const gone = must(await s.from('city_hub_followers').delete().eq('hub_id', id).eq('user_id', v.id).select('hub_id')) as any[]; if (!gone.length) must(await s.from('city_hub_followers').insert({ hub_id: id, user_id: v.id })); revalidatePath('/hubs'); });
export const applyOrganizer = action(async (f) => {
  const v = await requireViewer('/events/organize'), experience = need(f, 'experience', 'A few words about you', 3000); if (!bool(f, 'agreed')) throw new UserError('Please agree to the organizer guidelines.'); if (experience.length < 20) throw new UserError('Please tell us a little more about yourself.');
  must(await (await db()).from('event_organizers').insert({ user_id: v.id, state_code: need(f, 'state_code', 'State', 2), city: need(f, 'city', 'City', 80), experience, agreed_to_guidelines: true })); revalidatePath('/events/organize');
});
export const saveMeetup = action(async (f) => {
  const v = await requireViewer('/events/organize'), s = await db(), existing = opt(f, 'id'), tz = TIMEZONES.includes(str(f, 'timezone')) ? str(f, 'timezone') : TIMEZONES[0], online = bool(f, 'is_online');
  const when = (k: string, l: string) => { const x = need(f, k, l); if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(x)) throw new UserError(`${l} is not a valid date.`); return zonedToIso(x, tz); };
  const starts_at = when('starts_at', 'Start time'), ends_at = when('ends_at', 'End time'); if (ends_at <= starts_at) throw new UserError('The end time must be after the start time.'); if (!existing && starts_at < new Date().toISOString()) throw new UserError('Choose a start time in the future.');
  if (!EVENT_KINDS[str(f, 'kind')]) throw new UserError('Choose what kind of meetup this is.'); if (!online && !(opt(f, 'city') && opt(f, 'state_code'))) throw new UserError('Add a city and state, or mark the event as online.');
  const cap = parseInt(str(f, 'capacity'), 10), url = opt(f, 'online_url', 500); if (url && !url.startsWith('https://')) throw new UserError('The online link must start with https://');
  const photo = opt(f, 'photo_path'); if (photo && !photo.startsWith(v.id + '/') && !v.isStaff) throw new UserError('That photo could not be used.');
  const row = { title: need(f, 'title', 'Title', 140), description: need(f, 'description', 'Description', 6000), kind: str(f, 'kind'), starts_at, ends_at, timezone: tz, is_online: online, venue_name: opt(f, 'venue_name', 140), state_code: opt(f, 'state_code', 2), city: opt(f, 'city', 80), capacity: cap > 0 ? cap : null, photo_path: photo, status: str(f, 'as') === 'draft' ? 'draft' : 'pending' };
  if (row.title.length < 4 || row.description.length < 10) throw new UserError('Please add a fuller title and description.');
  let id: string;
  if (existing) { id = uuid(f, 'id'); const { status, ...rest } = row, cur = must(await s.from('events').select('status').eq('id', id).single()).status; must(await s.from('events').update(['draft', 'rejected'].includes(cur) ? row : rest).eq('id', id).select('id').single()); }
  else { id = crypto.randomUUID(); must(await s.from('events').insert({ ...row, id, organizer_id: v.id, ...(v.isStaff && row.status !== 'draft' ? { status: 'published' } : {}) })); }
  const priv = { address: opt(f, 'address', 300), online_url: url, notes: opt(f, 'notes', 2000) };
  const has = must(await s.from('event_private_details').update(priv).eq('event_id', id).select('event_id')) as any[]; if (!has.length) must(await s.from('event_private_details').insert({ event_id: id, ...priv }));
  revalidatePath('/events', 'layout'); redirect(`/events/organize/${id}?saved=1`);
});
export const cancelMeetup = action(async (f) => { await requireViewer(); must(await (await db()).rpc('cancel_event', { p_event: uuid(f, 'event'), p_reason: need(f, 'reason', 'A short reason', 1000) })); revalidatePath('/events', 'layout'); return { ok: true, message: 'The event is cancelled and guests have been told.' }; });
export const messageGuests = action(async (f) => { await requireViewer(); const n: any = must(await (await db()).rpc('message_attendees', { p_event: uuid(f, 'event'), p_message: need(f, 'message', 'A message', 2000) })); return { ok: true, message: n ? `Sent to ${n} guest${n === 1 ? '' : 's'}.` : 'Nobody has RSVPed yet.' }; });
export const deleteDraft = action(async (f) => { await requireViewer(); must(await (await db()).from('events').delete().eq('id', uuid(f, 'event')).eq('status', 'draft')); revalidatePath('/events', 'layout'); redirect('/events/organize'); });

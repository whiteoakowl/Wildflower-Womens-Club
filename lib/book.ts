import 'server-only';
import { db } from '@/lib/supabase/server';
import { signMany } from '@/lib/storage';
export const COVERS: Record<string, { label: string; bg: string; ink: string }> = { meadow: { label: 'Meadow sky', bg: '#dbe9ec', ink: '#23472c' }, forest: { label: 'Forest green', bg: '#2f5d3a', ink: '#fbf5e9' }, plum: { label: 'Plum', bg: '#6d3a75', ink: '#fbf5e9' }, cream: { label: 'Natural linen', bg: '#f3e9d6', ink: '#33302b' } };
/** Everything in one member's Badge Book, read with that member's own permissions. */
export async function loadBook(userId: string, override?: any) {
  const s = await db();
  const [prefs, me, earned, awards, prog, entries, cats] = await Promise.all([s.from('user_preferences').select('badge_book').eq('user_id', userId).single(), s.from('profiles').select('display_name, certificate_name').eq('id', userId).single(),
    s.from('earned_badges').select('*, badge:badges(slug, name, art_path, print_art_path, mission, category_id)').eq('user_id', userId).order('earned_at'), s.from('earned_awards').select('*, award:awards(art_path, print_art_path, description)').eq('user_id', userId).eq('status', 'issued').order('earned_at'),
    s.from('badge_progress').select('badge_id, reflection, files:progress_files(file_path, caption, mime_type)').eq('user_id', userId).eq('status', 'completed'), s.from('journal_entries').select('*').eq('user_id', userId).eq('include_in_book', true).order('entry_date'), s.from('categories').select('id, slug, name').order('position')]);
  const b = override ?? prefs.data?.badge_book ?? {}, options = { title: b.title ?? '', subtitle: b.subtitle ?? '', cover: COVERS[b.cover] ? b.cover : 'meadow', layout: b.layout === 'gallery' ? 'gallery' : 'classic', journal: b.journal ?? false, certificates: b.certificates ?? true, photos: b.photos ?? true };
  const P = new Map((prog.data ?? []).map((p) => [p.badge_id, p])), images = (p: any) => (p?.files ?? []).filter((f: any) => f.mime_type.startsWith('image/')).slice(0, 4);
  const urls = await signMany('member-uploads', [...(options.photos ? (prog.data ?? []).flatMap((p) => images(p).map((f: any) => f.file_path)) : []), ...(options.journal ? (entries.data ?? []).flatMap((e) => e.photo_paths) : [])]);
  const list = (earned.data ?? []).map((e) => ({ ...e, reflection: P.get(e.badge_id)?.reflection, photos: options.photos ? images(P.get(e.badge_id)).map((f: any) => ({ path: f.file_path, url: urls[f.file_path], caption: f.caption })).filter((x: any) => x.url) : [] }));
  const known = new Set((cats.data ?? []).map((c) => c.id));
  const groups = [...(cats.data ?? []).map((c) => ({ slug: c.slug, name: c.name, badges: list.filter((e) => e.badge?.category_id === c.id) })), { slug: 'more', name: 'More badges', badges: list.filter((e) => !known.has(e.badge?.category_id)) }].filter((g) => g.badges.length);
  return { options, name: me.data?.certificate_name || me.data?.display_name || '', groups, awards: awards.data ?? [], journal: options.journal ? (entries.data ?? []).map((e) => ({ ...e, photos: e.photo_paths.map((p: string) => urls[p]).filter(Boolean) })) : [] };
}

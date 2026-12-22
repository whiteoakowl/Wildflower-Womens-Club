import 'server-only';
import { cache } from 'react';
import { redirect } from 'next/navigation';
import { db } from '@/lib/supabase/server';

export type Feature = 'guides' | 'guide_downloads' | 'forums' | 'events_rsvp' | 'submit_proposals';

/** Who is looking at this page. Cached for the length of one request. */
export const getViewer = cache(async () => {
  const supabase = await db();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const [profile, roles, sub, free, unread] = await Promise.all([
    supabase.from('profiles').select('*').eq('id', user.id).maybeSingle(),
    supabase.from('user_roles').select('role').eq('user_id', user.id),
    supabase.from('subscriptions').select('*, plan:membership_plans(*)').eq('user_id', user.id).in('status', ['active', 'trialing', 'past_due']).order('created_at', { ascending: false }).limit(1),
    supabase.from('membership_plans').select('*').eq('billing_interval', 'free').eq('is_active', true).order('position').limit(1),
    supabase.from('notifications').select('id', { count: 'exact', head: true }).eq('user_id', user.id).is('read_at', null),
  ]);
  if (profile.error) throw new Error(`Profile: ${profile.error.message}`); // signed in, but unreadable: not the same as signed out
  if (!profile.data) return null;
  const isAdmin = !!roles.data?.some((r) => r.role === 'admin');
  const isStaff = !!roles.data?.length;
  const subscription = sub.data?.[0] ?? null;
  const features = new Set<string>([...(free.data?.[0]?.features ?? []), ...(subscription?.plan?.features ?? [])]);
  return {
    id: user.id, email: user.email ?? '', profile: profile.data, isAdmin, isStaff, subscription, plan: subscription?.plan ?? free.data?.[0] ?? null, unread: unread.count ?? 0,
    // Mirrors private.has_feature() so pages can explain a limit. The database is what enforces it.
    can: (f: Feature) => isStaff || features.has(f),
  };
});
export type Viewer = NonNullable<Awaited<ReturnType<typeof getViewer>>>;

export async function requireViewer(next = '/dashboard'): Promise<Viewer> { return (await getViewer()) ?? redirect(`/login?next=${encodeURIComponent(next)}`); }
export async function requireStaff() { const v = await requireViewer('/admin'); if (!v.isStaff) redirect('/no-access'); return v; }
export async function requireAdmin() { const v = await requireViewer('/admin'); if (!v.isAdmin) redirect('/no-access'); return v; }

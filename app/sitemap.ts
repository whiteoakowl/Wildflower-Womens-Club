import type { MetadataRoute } from 'next';
import { SITE_URL, isConfigured } from '@/lib/env';
import { db } from '@/lib/supabase/server';
export const dynamic = 'force-dynamic';
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const pages = ['', '/about', '/how-it-works', '/membership', '/badges', '/resources', '/patch-gallery', '/challenges', '/events', '/hubs', '/shop', '/faq', '/app', '/contact', '/guidelines', '/terms', '/privacy'].map((p) => ({ url: SITE_URL + p })); if (!isConfigured) return pages;
  const s = await db(), [b, p, c] = await Promise.all([s.from('badges').select('slug, updated_at').eq('status', 'published').limit(1000), s.from('products').select('slug, updated_at').eq('status', 'active').limit(1000), s.from('seasonal_challenges').select('slug, updated_at').eq('status', 'published').limit(100)]);
  const map = (d: any, dir: string) => (d.data ?? []).map((x: any) => ({ url: `${SITE_URL}/${dir}/${x.slug}`, lastModified: x.updated_at })); return [...pages, ...map(b, 'badges'), ...map(p, 'shop'), ...map(c, 'challenges')];
}

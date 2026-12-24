import { db } from '@/lib/supabase/server';
import { getViewer } from '@/lib/auth';
import { PatchGallery } from '@/components/patch-gallery';
import { PageHeader } from '@/components/ui';
import { artUrl } from '@/lib/format';
export const metadata = { title: 'Patch gallery', description: 'Every Wilderwyn embroidered patch, sorted by category.' };
export default async function Gallery({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const p = await searchParams, s = await db(), v = await getViewer(), [{ data: cats }, { data: badges, error }, { data: shop }, earned] = await Promise.all([s.from('categories').select('id, slug, name').eq('is_active', true).order('position').order('name'), s.from('badges').select('id, slug, name, art_path, print_art_path, category_id, assets:digital_patch_assets(thread_colors, is_current)').eq('status', 'published').order('position').order('name').limit(1000), s.from('products').select('slug, badge_id, variants:product_variants!product_variants_product_id_fkey(price_cents)').eq('status', 'active').not('badge_id', 'is', null).limit(1000), v ? s.from('earned_badges').select('badge_id').eq('user_id', v.id) : null]);
  if (error) throw new Error(`Patch gallery: ${error.message}`); const S = new Map((shop ?? []).map((x: any) => [x.badge_id, x])), E = new Set((earned?.data ?? []).map((e) => e.badge_id));
  const patches = (badges ?? []).map((b: any) => ({ id: b.id, slug: b.slug, name: b.name, art: artUrl(b.art_path), print: artUrl(b.print_art_path ?? b.art_path), category: b.category_id, earned: E.has(b.id), colors: ((b.assets?.find((a: any) => a.is_current) ?? b.assets?.[0])?.thread_colors ?? []).map((t: string) => t.match(/#[0-9a-f]{6}/i)?.[0]).filter(Boolean), shop: S.has(b.id) ? { slug: S.get(b.id).slug, cents: S.get(b.id).variants?.[0]?.price_cents ?? null } : null }));
  return <div className="wrap py-10"><PageHeader title="Patch gallery">Every patch in the club. Tap one for a closer look.</PageHeader><PatchGallery categories={(cats ?? []).filter((c) => patches.some((x) => x.category === c.id))} patches={patches} member={!!v} start={{ q: p.q ?? '', category: cats?.find((c) => c.slug === p.category)?.id ?? '' }} /></div>;
}

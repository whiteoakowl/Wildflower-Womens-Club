import 'server-only';
import { serviceDb } from '@/lib/supabase/admin';
/** Short-lived links to private files. Call only with paths read through row level security. */
export async function signMany(bucket: string, paths: (string | null | undefined)[], seconds = 3600): Promise<Record<string, string>> {
  const list = [...new Set(paths.filter((p): p is string => !!p))]; if (!list.length) return {};
  const { data } = await serviceDb().storage.from(bucket).createSignedUrls(list, seconds);
  return Object.fromEntries((data ?? []).filter((d) => d.signedUrl).map((d) => [d.path!, d.signedUrl!]));
}

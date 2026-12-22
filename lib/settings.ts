import 'server-only';
import { cache } from 'react';
import { db } from '@/lib/supabase/server';
/** Public site settings, keyed. Edited in Admin > Site settings. */
export const getSettings = cache(async (): Promise<Record<string, any>> => {
  const { data } = await (await db()).from('site_settings').select('key, value').eq('is_public', true);
  return Object.fromEntries((data ?? []).map((r) => [r.key, r.value]));
});

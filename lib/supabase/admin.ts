import 'server-only';
import { createClient } from '@supabase/supabase-js';
import { SUPABASE_URL } from '@/lib/env';
import { apiKey } from '@/lib/supabase/settings';

/** Bypasses row level security. Use only in webhooks, scheduled jobs, and after an explicit permission check. */
export function serviceDb() {
  const key = apiKey(process.env.SUPABASE_SERVICE_ROLE_KEY);
  if (!key) throw new Error('SUPABASE_SERVICE_ROLE_KEY is not set');
  return createClient(SUPABASE_URL, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

import { apiKey, projectUrl } from './supabase/settings';
export const SUPABASE_URL = projectUrl(process.env.NEXT_PUBLIC_SUPABASE_URL);
export const SUPABASE_ANON_KEY = apiKey(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
export const isConfigured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || process.env.URL || 'http://localhost:3000').replace(/\/$/, '');

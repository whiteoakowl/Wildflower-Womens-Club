import 'server-only';
import { serviceDb } from '@/lib/supabase/admin';
import { toPins } from '@/lib/member-map';
/** Totals per city, with no names or ids. The database leaves out private profiles and anyone who hides her location. */
export async function memberPins() {
  try { const { data, error } = await serviceDb().rpc('member_places'); if (error) throw new Error(error.message); return toPins(data ?? []); }
  catch (e) { console.error('Member map:', e instanceof Error ? e.message : e); return null; }
}

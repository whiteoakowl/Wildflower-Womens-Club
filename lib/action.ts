import 'server-only';
import { unstable_rethrow } from 'next/navigation';
import { report } from '@/lib/report';

export type ActionState = { ok?: boolean; message?: string; error?: string; data?: any } | null;
/** An error whose message is safe and useful to show a member. */
export class UserError extends Error {}

/** Unwraps a Supabase result, turning database errors into something a person can read. */
export function must<T>(res: { data: T; error: any }): NonNullable<T> {
  if (res.error) {
    const { code, message } = res.error as { code?: string; message: string };
    if (code === 'P0001' || (code === '42501' && !/row-level security|permission denied/i.test(message))) throw new UserError(message);
    if (code === '42501') throw new UserError('You do not have permission to do that.');
    if (code === '23505') throw new UserError('That already exists. Please choose something different.');
    if (code === '23503') throw new UserError('That is still in use somewhere else, so it cannot be changed or removed. You can archive it.');
    if (code === '23514' || code === '22001') throw new UserError('One of the values is not allowed. Please check the form.');
    if (code === '23502') throw new UserError('A required field is empty.');
    console.error('Database error', code, message); throw new Error(message);
  }
  return res.data as NonNullable<T>;
}
/** Wraps a server action so that forms always receive a clear result. */
export function action(fn: (form: FormData) => Promise<ActionState | void>) {
  return async (_prev: ActionState, form: FormData): Promise<ActionState> => {
    try { return (await fn(form)) ?? { ok: true }; } catch (e) {
      unstable_rethrow(e);
      if (e instanceof UserError) return { error: e.message };
      console.error('Action failed', e); await report(e, 'Saving a form'); return { error: 'Something went wrong on our side. Please try again.' };
    }
  };
}
export const str = (f: FormData, k: string, max = 20000) => { const v = f.get(k); return typeof v === 'string' ? v.trim().slice(0, max) : ''; };
export const opt = (f: FormData, k: string, max?: number) => str(f, k, max) || null;
export const need = (f: FormData, k: string, label: string, max?: number) => { const v = str(f, k, max); if (!v) throw new UserError(`${label} is required.`); return v; };
export const lines = (f: FormData, k: string) => str(f, k).split('\n').map((s) => s.trim()).filter(Boolean).slice(0, 60);
export const bool = (f: FormData, k: string) => f.get(k) === 'on' || f.get(k) === 'true';
export const uuid = (f: FormData, k: string) => { const v = str(f, k); if (!/^[0-9a-f-]{36}$/i.test(v)) throw new UserError('That item could not be found.'); return v; };
export const all = (f: FormData, k: string) => f.getAll(k).filter((v): v is string => typeof v === 'string' && v !== '');
/** Only ever redirect to a path on this site. */
export const safeNext = (v: string | null | undefined, fallback = '/dashboard') => (v && /^\/(?![/\\])/.test(v) ? v : fallback);

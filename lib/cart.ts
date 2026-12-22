import 'server-only';
import { cookies } from 'next/headers';
export type CartLine = { v: string; q: number };
/** The cart holds only variant ids and quantities. Prices always come from the database. */
export async function readCart(): Promise<CartLine[]> {
  try {
    const raw = JSON.parse((await cookies()).get('wf_cart')?.value ?? '[]');
    return Array.isArray(raw) ? raw.filter((l) => /^[0-9a-f-]{36}$/.test(l?.v) && Number.isInteger(l?.q) && l.q > 0 && l.q <= 50).slice(0, 40) : [];
  } catch { return []; }
}
export async function writeCart(lines: CartLine[]) {
  (await cookies()).set('wf_cart', JSON.stringify(lines), { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: 60 * 60 * 24 * 30 });
}

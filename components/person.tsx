import Link from 'next/link';
import { publicUrl } from '@/lib/format';
export type Dir = Map<string, { id: string; display_name: string; avatar_path: string | null }>;
/** Looks members up through the privacy-aware directory view. */
export async function directory(s: any, ids: string[]): Promise<Dir> { const u = [...new Set(ids)]; if (!u.length) return new Map(); const { data } = await s.from('member_directory').select('id, display_name, avatar_path').in('id', u); return new Map((data ?? []).map((m: any) => [m.id, m])); }
export function Person({ id, dir, size = 40 }: { id: string; dir: Dir; size?: number }) {
  const m = dir.get(id), name = m?.display_name ?? 'Former member';
  return <span className="inline-flex items-center gap-2">{m?.avatar_path ? <img src={publicUrl('avatars', m.avatar_path)} alt="" style={{ width: size, height: size }} className="rounded-full object-cover" /> : <span aria-hidden style={{ width: size, height: size }} className="grid place-items-center rounded-full bg-lavender font-bold text-plum-dark">{name[0]}</span>}{m ? <Link href={`/members/${id}`} className="font-bold hover:text-plum">{name}</Link> : <span>{name}</span>}</span>;
}

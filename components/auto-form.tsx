'use client';
import { useRouter, usePathname, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useTransition, type FormEvent, type ReactNode } from 'react';
/** A GET form that applies as soon as a dropdown changes, and still works without JavaScript. */
export function AutoForm({ children, className }: { children: ReactNode; className?: string }) {
  const router = useRouter(), path = usePathname(), [busy, go] = useTransition(), params = useSearchParams(), form = useRef<HTMLFormElement>(null);
  // The fields always show what the address asks for, so a cleared filter never looks as if it is still on, or the reverse.
  useEffect(() => { for (const el of Array.from(form.current?.elements ?? [])) { if (el instanceof HTMLSelectElement) { const v = params.get(el.name) ?? ''; if ([...el.options].some((o) => o.value === v)) el.value = v; else el.selectedIndex = 0; } else if (el instanceof HTMLInputElement && el.type !== 'hidden' && el !== document.activeElement) el.value = params.get(el.name) ?? ''; } }, [params]);
  const apply = (form: HTMLFormElement) => { const q = new URLSearchParams(); new FormData(form).forEach((v, k) => { if (typeof v === 'string' && v) q.set(k, v); }); go(() => router.push(`${path}?${q}`, { scroll: false })); };
  return <form ref={form} role="search" aria-busy={busy} className={`${className} ${busy ? 'opacity-70' : ''}`} onChange={(e: FormEvent<HTMLFormElement>) => { if (e.target instanceof HTMLSelectElement) apply(e.currentTarget); }} onSubmit={(e) => { e.preventDefault(); apply(e.currentTarget); }}>{children}</form>;
}

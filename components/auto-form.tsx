'use client';
import { useRouter, usePathname } from 'next/navigation';
import { useTransition, type FormEvent, type ReactNode } from 'react';
/** A GET form that applies as soon as a dropdown changes, and still works without JavaScript. */
export function AutoForm({ children, className }: { children: ReactNode; className?: string }) {
  const router = useRouter(), path = usePathname(), [busy, go] = useTransition();
  const apply = (form: HTMLFormElement) => { const q = new URLSearchParams(); new FormData(form).forEach((v, k) => { if (typeof v === 'string' && v) q.set(k, v); }); go(() => router.push(`${path}?${q}`, { scroll: false })); };
  return <form role="search" aria-busy={busy} className={`${className} ${busy ? 'opacity-70' : ''}`} onChange={(e: FormEvent<HTMLFormElement>) => { if (e.target instanceof HTMLSelectElement) apply(e.currentTarget); }} onSubmit={(e) => { e.preventDefault(); apply(e.currentTarget); }}>{children}</form>;
}

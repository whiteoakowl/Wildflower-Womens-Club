'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, type ReactNode } from 'react';

export function NavLink({ href, children, className = '', activeClass = 'text-plum border-plum', exact }: { href: string; children: ReactNode; className?: string; activeClass?: string; exact?: boolean }) {
  const path = usePathname(); const on = exact ? path === href : path === href || path.startsWith(href + '/');
  return <Link href={href} aria-current={on ? 'page' : undefined} className={`${className} ${on ? activeClass : 'border-transparent'}`}>{children}</Link>;
}
/** A <details> menu that closes on navigation, outside click, and Escape. */
export function Menu({ label, summary, children, className = '' }: { label: string; summary: ReactNode; children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDetailsElement>(null); const path = usePathname();
  useEffect(() => { ref.current?.removeAttribute('open'); }, [path]);
  useEffect(() => {
    const close = (e: Event) => { const d = ref.current; if (!d?.open) return; if (e instanceof KeyboardEvent ? e.key === 'Escape' : !d.contains(e.target as Node)) { d.removeAttribute('open'); if (e instanceof KeyboardEvent) d.querySelector('summary')?.focus(); } };
    document.addEventListener('click', close); document.addEventListener('keydown', close);
    return () => { document.removeEventListener('click', close); document.removeEventListener('keydown', close); };
  }, []);
  return <details ref={ref} className={`relative ${className}`}><summary aria-label={label} className="flex list-none items-center [&::-webkit-details-marker]:hidden">{summary}</summary><div className="card absolute right-0 z-40 mt-2 grid w-64 gap-0.5 p-2 shadow-[0_12px_30px_rgb(70_45_20/.18)]">{children}</div></details>;
}

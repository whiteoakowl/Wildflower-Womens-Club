import Link from 'next/link';
import type { ReactNode } from 'react';
import { ArrowRight, Check } from 'lucide-react';
import { artUrl, cap } from '@/lib/format';

export function Field({ label, hint, children, className = '' }: { label: string; hint?: ReactNode; children: ReactNode; className?: string }) {
  return <label className={`grid content-start gap-1.5 ${className}`}><span className="font-bold">{label}</span>{children}{hint && <span className="text-[.97rem] text-soft">{hint}</span>}</label>;
}
export function CheckField({ name, label, defaultChecked, required, value }: { name: string; label: ReactNode; defaultChecked?: boolean; required?: boolean; value?: string }) {
  return <label className="flex items-start gap-3"><input type="checkbox" name={name} value={value} defaultChecked={defaultChecked} required={required} className="check mt-0.5" /><span>{label}</span></label>;
}
export function Select({ name, options, value, placeholder, required, className = 'input', label }: { name: string; options: [string, string][]; value?: string | null; placeholder?: string; required?: boolean; className?: string; label?: string }) {
  return <select name={name} defaultValue={value ?? ''} required={required} className={className} aria-label={label}>{placeholder !== undefined && <option value="">{placeholder}</option>}{options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>;
}
export function PageHeader({ title, children, actions }: { title: string; children?: ReactNode; actions?: ReactNode }) {
  return <div className="mb-8 flex flex-wrap items-end justify-between gap-4"><div className="max-w-2xl"><h1>{title}</h1>{children && <div className="mt-2 text-[1.15rem] text-soft">{children}</div>}</div>{actions && <div className="flex flex-wrap gap-2">{actions}</div>}</div>;
}
export function Section({ title, href, linkLabel = 'See all', children, className = '' }: { title: string; href?: string; linkLabel?: string; children: ReactNode; className?: string }) {
  return <section className={className}><div className="mb-4 flex items-baseline justify-between gap-4"><h2>{title}</h2>{href && <Link href={href} className="link whitespace-nowrap">{linkLabel}</Link>}</div>{children}</section>;
}
export function Empty({ title, children, art = '/art/corner.webp', action }: { title: string; children?: ReactNode; art?: string; action?: ReactNode }) {
  return <div className="card grid justify-items-center gap-3 px-6 py-12 text-center"><img src={art} alt="" width={120} height={120} loading="lazy" className="h-28 w-28 object-contain" /><h3>{title}</h3>{children && <div className="max-w-md text-soft">{children}</div>}{action}</div>;
}
export function Patch({ src, name, size = 120, off, className = '' }: { src?: string | null; name: string; size?: number; off?: boolean; className?: string }) {
  return <img src={artUrl(src)} alt={`${name} patch`} width={size} height={size} loading="lazy" className={`patch ${off ? 'patch-off' : ''} aspect-square ${className}`} />;
}
export function Progress({ value, max, label }: { value: number; max: number; label?: string }) {
  const pct = max ? Math.min(100, Math.round((value / max) * 100)) : 0;
  return <div role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={max} aria-label={label ?? `${value} of ${max}`} className="h-2.5 overflow-hidden rounded-full bg-linen"><div className="h-full rounded-full bg-forest" style={{ width: `${pct}%` }} /></div>;
}
const TONE: Record<string, string> = { published: 'bg-sage text-forest-dark', active: 'bg-sage text-forest-dark', approved: 'bg-sage text-forest-dark', paid: 'bg-sage text-forest-dark', delivered: 'bg-sage text-forest-dark', going: 'bg-sage text-forest-dark', issued: 'bg-sage text-forest-dark', converted: 'bg-sage text-forest-dark', completed: 'bg-sage text-forest-dark', open: 'bg-butter', pending: 'bg-butter', submitted: 'bg-butter', processing: 'bg-butter', waitlist: 'bg-butter', past_due: 'bg-butter', needs_revision: 'bg-rose', rejected: 'bg-rose', cancelled: 'bg-rose', canceled: 'bg-rose', failed: 'bg-rose', refunded: 'bg-rose', revoked: 'bg-rose', shipped: 'bg-sky' };
export const Status = ({ value }: { value: string }) => <span className={`pill ${TONE[value] ?? ''}`}>{cap(value)}</span>;
export function BadgeCard({ badge, state }: { badge: any; state?: 'earned' | 'active' }) {
  return (
    <Link href={`/badges/${badge.slug}`} className="group card flex flex-col items-center gap-2 px-3 pb-4 pt-5 text-center transition-colors hover:border-plum">
      <Patch src={badge.art_path} name={badge.name} size={150} className="w-[8.5rem] max-w-full transition-transform duration-200 group-hover:-rotate-3" />
      <h3 className="text-[1.15rem] group-hover:text-plum">{badge.name}</h3>
      <p className="text-[.97rem] text-soft">{badge.is_challenge ? badge.description : <>{cap(badge.difficulty)}, {badge.hours_min != null ? `${+badge.hours_min} hr+` : 'any pace'}</>}</p>
      {state && <span className={`pill ${state === 'earned' ? 'bg-sage text-forest-dark' : 'bg-lavender text-plum-dark'}`}>{state === 'earned' ? <><Check size={14} aria-hidden /> Earned</> : 'In progress'}</span>}
    </Link>
  );
}
export const BadgeGrid = ({ children }: { children: ReactNode }) => <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-5">{children}</div>;
export const More = ({ href, children }: { href: string; children: ReactNode }) => <Link href={href} className="btn btn-quiet">{children}<ArrowRight size={18} aria-hidden /></Link>;
/** Plain text with paragraph breaks. Never renders HTML from the database. */
export const Text = ({ children, className = '' }: { children?: string | null; className?: string }) => <div className={`prose ${className}`}>{(children ?? '').split(/\n{2,}/).filter(Boolean).map((p, i) => <p key={i} className="whitespace-pre-line break-words">{p}</p>)}</div>;
export function Tabs({ items, current }: { items: [string, string][]; current: string }) {
  return <nav aria-label="Sections" className="-mx-4 mb-7 flex gap-1 overflow-x-auto border-b border-line px-4 sm:mx-0 sm:px-0">{items.map(([href, label]) => <Link key={href} href={href} aria-current={href === current ? 'page' : undefined} className={`whitespace-nowrap border-b-[3px] px-3 pb-2 pt-1 font-bold ${href === current ? 'border-plum text-plum' : 'border-transparent text-soft hover:text-ink'}`}>{label}</Link>)}</nav>;
}
export function Pager({ page, total, size, href }: { page: number; total: number; size: number; href: (p: number) => string }) {
  const pages = Math.ceil(total / size); if (pages < 2) return null;
  return <nav aria-label="Pages" className="mt-8 flex items-center justify-center gap-3">{page > 1 && <Link className="btn btn-quiet btn-sm" href={href(page - 1)}>Previous</Link>}<span className="text-soft">Page {page} of {pages}</span>{page < pages && <Link className="btn btn-quiet btn-sm" href={href(page + 1)}>Next</Link>}</nav>;
}
export function Locked({ title, children }: { title: string; children: ReactNode }) {
  return <div className="card border-[#d9c7e0] bg-lavender p-6 sm:p-8"><h2 className="text-plum-dark">{title}</h2><div className="mt-2 max-w-xl">{children}</div><Link href="/membership" className="btn btn-primary mt-5">See membership options</Link></div>;
}

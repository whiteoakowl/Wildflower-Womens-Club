import type { ReactNode } from 'react';
export function AuthCard({ title, intro, children, footer }: { title: string; intro?: string; children: ReactNode; footer?: ReactNode }) {
  return <div className="wrap grid max-w-5xl items-center gap-10 py-10 lg:grid-cols-2 lg:py-16"><div className="card p-6 sm:p-9"><h1 className="text-[2rem]">{title}</h1>{intro && <p className="mt-2 text-soft">{intro}</p>}<div className="mt-6">{children}</div>{footer && <div className="mt-6 border-t border-linen pt-5">{footer}</div>}</div>
    <div aria-hidden className="hidden grid-cols-3 gap-5 lg:grid">{['herb-gardener', 'embroidery', 'kayaking', 'astronomy', 'chicken-keeper', 'nature-photography', 'pottery', 'little-free-library', 'visit-a-lighthouse'].map((s, i) => <img key={s} src={`/patches/${s}.webp`} alt="" width={150} className="patch" style={{ transform: `rotate(${((i * 37) % 13) - 6}deg)` }} />)}</div></div>;
}

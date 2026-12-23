import { CLUB } from '@/lib/brand';
import type { ReactNode } from 'react';
import { Check } from 'lucide-react';
import { Patch, Text } from './ui';
/** Renders one guide page from database content. Used by the interactive guide and the admin preview. */
export function GuidePage({ page, badge, imageUrl, number }: { page: any; badge: any; imageUrl?: string | null; number?: number }) {
  const items: any[] = Array.isArray(page.items) ? page.items : [], text = (i: any) => (typeof i === 'string' ? i : i.title ?? i.prompt ?? i.text ?? '');
  const img = imageUrl && <img src={imageUrl} alt={page.title} className="my-4 max-h-96 w-full rounded-lg object-contain" />;
  let body: ReactNode;
  if (page.kind === 'cover') body = <div className="grid justify-items-center gap-4 py-6 text-center"><p className="font-script text-2xl text-forest">{CLUB}</p>{imageUrl ? img : <Patch src={badge.art_path} name={badge.name} size={280} className="w-60" />}<h2 className="text-[2.2rem]">{page.title || badge.name}</h2><p className="max-w-md text-[1.15rem]">{page.body}</p></div>;
  else if (page.kind === 'certificate') body = <div className="grid justify-items-center gap-3 rounded-[14px] border-2 border-gold bg-butter/40 px-6 py-10 text-center"><p className="font-script text-xl text-forest">Certificate of Achievement</p><h2>{badge.name}</h2><p>{page.body}</p><p className="text-soft">Earn the badge to receive your own numbered certificate.</p></div>;
  else body = <><h2>{page.title}</h2>{img}{page.body && <Text className="mt-3 text-[1.12rem]">{page.body}</Text>}
    {page.kind === 'steps' ? <ol className="mt-5 grid gap-5">{items.map((s, i) => <li key={i} className="flex gap-4"><span aria-hidden className="grid h-9 w-9 flex-none place-items-center rounded-full bg-forest font-bold text-white">{i + 1}</span><div><h3 className="text-[1.2rem]">{s.title ?? text(s)}</h3><p className="mt-0.5">{s.text}</p></div></li>)}</ol>
      : page.kind === 'worksheet' || page.kind === 'journal' ? items.map((s, i) => <div key={i} className="mt-4">{s.prompt && s.prompt !== page.title && <p className="font-bold">{s.prompt}</p>}<div className="ruled mt-1 h-80" aria-hidden /></div>)
      : items.length > 0 && <ul className="mt-4 grid gap-2.5 text-[1.1rem]">{items.map((s, i) => <li key={i} className="flex gap-3">{page.kind === 'checklist' ? <span aria-hidden className="mt-1 h-5 w-5 flex-none rounded border-2 border-sage-deep" /> : <Check size={20} className="mt-1 flex-none text-forest" aria-hidden />}<span>{text(s)}</span></li>)}</ul>}</>;
  return <article className="card print-page min-h-[32rem] p-6 sm:p-10">{body}{number && page.kind !== 'cover' && <p className="mt-8 text-center text-soft">{number}</p>}</article>;
}

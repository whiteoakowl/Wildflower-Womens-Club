import { CLUB } from '@/lib/brand';
import type { ReactNode } from 'react';
import { Check } from 'lucide-react';
import { answers } from '@/lib/booklets';
import { docOf } from '@/lib/page-doc';
import { Blocks, titleClass } from './page-blocks';
import { Parts, Tick } from './worksheet-parts';
import { Patch, Text } from './ui';
/** Renders one guide page from database content. Used by the interactive guide and the admin preview. */
export function GuidePage({ page, badge, urls = {}, number }: { page: any; badge: any; urls?: Record<string, string>; number?: number }) {
  const doc = docOf(page), imageUrl = page.image_path && urls[page.image_path];
  const items: any[] = Array.isArray(page.items) ? page.items : [], text = (i: any) => (typeof i === 'string' ? i : i.title ?? i.prompt ?? i.text ?? '');
  const img = imageUrl && <img src={imageUrl} alt={page.title} className="my-4 max-h-96 w-full rounded-lg object-contain" />, coloring = badge.art_path?.match(/^\/patches\/([\w-]+)\.webp$/)?.[1], key = answers(page);
  let body: ReactNode, list: ReactNode;
  if (page.kind === 'steps') list = <ol className="mt-5 grid gap-5">{items.map((s, i) => <li key={i} className="flex gap-4"><span aria-hidden className="grid h-9 w-9 flex-none place-items-center rounded-full bg-forest font-bold text-white">{i + 1}</span><div><h3 className="text-[1.2rem]">{s.title ?? text(s)}</h3><p className="mt-0.5">{s.text}</p></div></li>)}</ol>;
  else if (page.kind === 'worksheet' || page.kind === 'journal') list = <Parts items={items} title={page.title} />;
  else if (page.kind === 'coloring') list = coloring && <img src={`/patches/color/${coloring}.png`} alt={`${badge.name} patch to color in`} width={760} height={760} loading="lazy" className="mx-auto mt-5 w-full max-w-lg" />;
  else if (page.kind === 'review') list = <ol className="mt-5 grid gap-6">{items.map((q, i) => <li key={i}><p className="text-[1.12rem] font-bold">{i + 1}. {q.question ?? text(q)}</p><ul className="mt-1.5 grid gap-1 pl-5">{(q.options ?? []).map((o: string, n: number) => <li key={o}>{'ABCDEF'[n]}. {o}</li>)}</ul></li>)}</ol>;
  else if (page.kind === 'vocabulary' && items.some((s) => s?.text)) list = <dl className="mt-4 grid gap-3 text-[1.1rem]">{items.map((s, i) => <div key={i}><dt className="font-bold text-plum">{text(s)}</dt><dd>{s.text}</dd></div>)}</dl>;
  else if (items.some((s) => s?.title && s?.text)) list = <div className="mt-5 grid gap-5">{items.map((s, i) => <div key={i} className="border-l-4 border-gold pl-4"><h3 className="text-[1.2rem]">{text(s)}</h3>{s.title && <p className="mt-0.5">{s.text}</p>}</div>)}</div>;
  else if (items.length) list = <ul className="mt-4 grid gap-2.5 text-[1.1rem]">{items.map((s, i) => <li key={i} className="flex gap-3">{page.kind === 'checklist' ? <Tick /> : <Check size={20} className="mt-1 flex-none text-forest" aria-hidden />}<span>{text(s)}</span></li>)}</ul>;
  if (doc) body = <>{page.title && page.kind !== 'cover' && !doc.title?.hide && <h2 className={titleClass(doc.title)}>{page.title}</h2>}<Blocks blocks={doc.blocks} badge={badge} urls={urls} />{key && <details className="mt-6"><summary className="link w-fit">Show the answers</summary><p className="mt-2">{key.replace(/^Answers: /, '')}</p></details>}</>;
  else if (page.kind === 'cover') body = <div className="grid justify-items-center gap-4 py-6 text-center"><p className="font-script text-2xl text-forest">{CLUB}</p>{imageUrl ? img : <Patch src={badge.art_path} name={badge.name} size={280} className="w-60" />}<h2 className="text-[2.2rem]">{page.title || badge.name}</h2><p className="max-w-md text-[1.15rem]">{page.body}</p></div>;
  else if (page.kind === 'certificate') body = <div className="grid justify-items-center gap-3 rounded-[14px] border-2 border-gold bg-butter/40 px-6 py-10 text-center"><p className="font-script text-xl text-forest">Certificate of Achievement</p><h2>{badge.name}</h2><p>{page.body}</p><p className="text-soft">Earn the badge to receive your own numbered certificate.</p></div>;
  else body = <><h2>{page.title}</h2>{img}{page.body && <Text className={`mt-3 text-[1.12rem] ${page.kind === 'safety' ? 'rounded-[10px] bg-butter px-5 py-4' : ''}`}>{page.body}</Text>}{list}{key && <details className="mt-6"><summary className="link w-fit">Show the answers</summary><p className="mt-2">{key.replace(/^Answers: /, '')}</p></details>}</>;
  return <article className="card print-page min-w-0 min-h-[32rem] p-6 sm:p-10">{body}{number && page.kind !== 'cover' && <p className="mt-8 text-center text-soft">{number}</p>}</article>;
}

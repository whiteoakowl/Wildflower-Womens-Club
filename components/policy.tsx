import { getSettings } from '@/lib/settings';
import { PageHeader, Text } from '@/components/ui';
export async function Policy({ page }: { page: string }) {
  const p = (await getSettings())[`page_${page}`] ?? { title: 'Coming soon', sections: [] };
  return <div className="wrap max-w-4xl py-12"><PageHeader title={p.title} /><div className="grid gap-7">{p.sections.map((s: any) => <section key={s.title}><h2 className="text-[1.45rem]">{s.title}</h2><Text className="mt-1.5 max-w-2xl text-[1.1rem]">{s.body}</Text></section>)}</div></div>;
}

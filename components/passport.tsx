import Link from 'next/link';
import type { ReactNode } from 'react';
import { Check, Heart } from 'lucide-react';
import { artUrl, date } from '@/lib/format';
import { Field, CheckField, Empty, PageHeader, Tabs } from '@/components/ui';
import { ActionButton, ActionForm, Submit } from '@/components/ui/forms';
import { Uploader } from '@/components/uploader';
import { Today } from '@/components/today';
import { toggleWish } from '@/lib/actions/passport';
import type { Completion, Experience } from '@/lib/passport';

const TABS: [string, string][] = [['/passport', 'My passport'], ['/passport/experiences', 'Experiences'], ['/passport/wishlist', 'Wishlist'], ['/passport/memories', 'Memories'], ['/passport/stamps', 'Stamps'], ['/passport/patches', 'Patches'], ['/passport/print', 'Print']];
export const PassportTabs = ({ current }: { current: string }) => <Tabs items={TABS} current={current} />;
export const NotReady = () => <div className="wrap py-10"><PageHeader title="Wildflower Adventure Passport" /><Empty title="Your passport is being printed" art="/art/passport/front-cover.webp">The Adventure Passport opens soon. Please check back.</Empty></div>;
/** Pretty lean for each stamp, always the same for the same stamp. */
export const lean = (n: number) => ((n * 37) % 13) - 6;
/** Inked when collected, a faint outline while it waits. */
export function Stamp({ e, on, size = 160, press, className = '' }: { e: Pick<Experience, 'title' | 'stamp_path' | 'position'>; on?: string | null; size?: number; press?: boolean; className?: string }) {
  return <span className={`stamp ${on ? '' : 'stamp-off'} ${press ? 'stamp-press' : ''} ${className}`} style={{ width: size, ['--lean' as any]: `${on ? lean(e.position) : 0}deg` }}>
    {e.stamp_path ? <img src={artUrl(e.stamp_path)} alt={`${e.title} stamp${on ? '' : ', not collected yet'}`} width={size} height={size} loading="lazy" /> : <span className="stamp-plain">{e.title}</span>}
    {on && <span className="stamp-date">{date(on, { month: 'short', day: 'numeric', year: 'numeric' })}</span>}</span>;
}
export function ExperienceCard({ e, done, wished }: { e: Experience; done?: Completion[]; wished?: boolean }) {
  return <Link href={`/passport/${e.slug}`} className="group card flex flex-col overflow-hidden transition-colors hover:border-plum"><span className="relative block"><img src={artUrl(e.art_path)} alt="" width={500} height={270} loading="lazy" className="aspect-[50/27] w-full object-cover" /></span>
    <span className="flex grow flex-col items-start gap-2 p-4"><h3 className="text-[1.15rem] group-hover:text-plum">{e.title}</h3>{done?.length ? <span className="pill mt-auto bg-sage text-forest-dark"><Check size={14} aria-hidden />{done.length > 1 ? `Done ${done.length} times` : date(done[0].completed_on, { month: 'short', day: 'numeric', year: 'numeric' })}</span> : wished ? <span className="pill mt-auto bg-lavender text-plum-dark"><Heart size={13} aria-hidden />On my wishlist</span> : null}</span></Link>;
}
export const WishButton = ({ id, on, className = 'btn btn-quiet' }: { id: string; on: boolean; className?: string }) => <ActionButton action={toggleWish} fields={{ experience: id, on: on ? 'no' : 'yes' }} className={className}><Heart size={18} aria-hidden fill={on ? 'currentColor' : 'none'} />{on ? 'Remove from wishlist' : 'Save to wishlist'}</ActionButton>;
export const Stat = ({ n, of, children }: { n: number; of?: number; children: ReactNode }) => <div><dd className="font-display text-[1.9rem] font-bold leading-none text-forest">{n.toLocaleString('en-US')}{of !== undefined && <span className="text-[1.1rem] text-soft"> of {of}</span>}</dd><dt className="mt-1 text-soft">{children}</dt></div>;
export function MemoryForm({ action, userId, experience, memory: m, urls = {}, button }: { action: any; userId: string; experience?: string; memory?: Completion; urls?: Record<string, string>; button: string }) {
  const area = (name: keyof Completion, label: string, max: number, hint?: string) => <Field label={label} hint={hint}><textarea name={name} className="input" maxLength={max} defaultValue={(m?.[name] as string) ?? ''} /></Field>;
  return <ActionForm action={action} className="grid gap-5">{m ? <input type="hidden" name="id" value={m.id} /> : <input type="hidden" name="experience" value={experience} />}
    <div className="grid gap-4 sm:grid-cols-2"><Field label="Date completed"><Today name="completed_on" value={m?.completed_on} /></Field><Field label="Where were you?"><input name="location" className="input" maxLength={200} defaultValue={m?.location ?? ''} placeholder="A town, a park, your own kitchen" /></Field></div>
    <Field label="Who came along?"><input name="companions" className="input" maxLength={300} defaultValue={m?.companions ?? ''} placeholder="Friends, family, or a day of your own" /></Field>
    <Field label="Your story" hint="Write as much or as little as you like. You can come back and add more."><textarea name="journal" className="input ruled min-h-64 !leading-8" maxLength={20000} defaultValue={m?.journal ?? ''} /></Field>
    <div className="grid gap-4 sm:grid-cols-2">{area('favorite_memory', 'Favorite moments', 4000)}{area('discoveries', 'Things I discovered', 4000)}</div>{area('notes', 'Travel notes', 4000, 'Tickets, tips, or what to bring next time.')}
    <div className="grid gap-2"><span className="font-bold">Photos</span><Uploader bucket="member-uploads" folder={userId} name="photos" label="Add photos" max={12} pixels={1600} initial={(m?.photos ?? []).map((p) => ({ path: p.path, name: 'photo', type: 'image/jpeg', preview: urls[p.path] }))} /><span className="text-[.97rem] text-soft">Up to 12. Only you can see them.</span></div>
    <CheckField name="is_favorite" label="This is one of my favorites" defaultChecked={m?.is_favorite} /><Submit className="btn btn-primary w-fit" pendingText="Saving">{button}</Submit></ActionForm>;
}

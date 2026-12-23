import { CLUB } from '@/lib/brand';
import Link from 'next/link';
import { Bell, BookOpen, Home, Menu as MenuIcon, MessagesSquare, Search, ShoppingBag, Trophy } from 'lucide-react';
import { getViewer } from '@/lib/auth';
import { readCart } from '@/lib/cart';
import { getSettings } from '@/lib/settings';
import { publicUrl } from '@/lib/format';
import { Menu, NavLink } from './nav-menu';
import { ActionButton } from './ui/forms';
import { signOut } from '@/lib/actions/auth';

export async function Brand({ small }: { small?: boolean }) {
  const b = (await getSettings()).branding ?? {}, [first, ...rest] = String(b.name ?? CLUB).replace("'", '’').split(' ');
  return (
    <Link href="/" className="flex items-center gap-2 text-forest" aria-label={`${b.name ?? CLUB} home`}>
      <img src={b.logo_path ? publicUrl('badge-artwork', b.logo_path) : '/art/corner.webp'} alt="" width={48} height={48} className={small ? 'h-9 w-9 object-contain' : 'h-12 w-12 object-contain'} />
      <span className={`font-script leading-[1.05] ${small ? 'text-[1.15rem]' : 'text-[1.4rem]'}`}>{first}<br />{rest.join(' ')}</span>
    </Link>
  );
}
type Group = [string, [string, string][]];
/** The footer's sections. The menus reuse them, so a page added here appears in every place. */
const COLS: Group[] = [['The club', [['/about', 'About'], ['/how-it-works', 'How it works'], ['/membership', 'Membership'], ['/faq', 'Questions'], ['/app', 'Get the app'], ['/contact', 'Contact']]], ['Explore', [['/badges', 'Badge Collection'], ['/challenges', 'Wildflower Challenges'], ['/events', 'Events'], ['/shop', 'Shop']]], ['Community', [['/community', 'Forums'], ['/hubs', 'City hubs']]], ['The fine print', [['/guidelines', 'Community guidelines'], ['/privacy', 'Privacy'], ['/terms', 'Terms'], ['/verify', 'Verify a certificate']]]];
const item = 'rounded-lg px-3 py-2 font-medium hover:bg-linen block w-full text-left';

export async function Header() {
  const [viewer, cart] = await Promise.all([getViewer(), readCart()]);
  const count = cart.reduce((n, l) => n + l.q, 0);
  const links: [string, string][] = viewer ? [['/dashboard', 'Dashboard'], ['/badges', 'Badges'], ['/collection', 'My collection'], ['/passport', 'Adventure Passport'], ['/community', 'Community'], ['/events', 'Events'], ['/shop', 'Shop']] : [['/about', 'About'], ['/how-it-works', 'How it works'], ['/badges', 'Badges'], ['/events', 'Events'], ['/shop', 'Shop'], ['/membership', 'Membership']];
  return (
    <header className="site sticky top-0 z-30 border-b border-line bg-cream">
      <a href="#main" className="btn btn-primary absolute left-2 top-2 -translate-y-20 focus:translate-y-0">Skip to content</a>
      <div className="wrap flex h-[4.5rem] items-center justify-between gap-4">
        <Brand small />
        <nav aria-label="Main" className="hidden items-center gap-1 lg:flex">{links.map(([h, l]) => <NavLink key={h} href={h} className="whitespace-nowrap border-b-[3px] px-2 py-2 font-bold hover:text-plum lg:max-xl:text-[.97rem] xl:px-3">{l}</NavLink>)}</nav>
        <div className="flex items-center gap-1">
          <Link href="/cart" className="relative grid h-11 w-11 place-items-center rounded-lg hover:bg-linen" aria-label={`Cart, ${count} items`}><ShoppingBag size={22} aria-hidden />{count > 0 && <span className="absolute right-0.5 top-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-plum px-1 text-[.8rem] font-bold text-white">{count}</span>}</Link>
          {viewer ? <>
            <Link href="/notifications" className="relative grid h-11 w-11 place-items-center rounded-lg hover:bg-linen" aria-label={`Notifications, ${viewer.unread} unread`}><Bell size={22} aria-hidden />{viewer.unread > 0 && <span className="absolute right-0.5 top-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-rose-deep px-1 text-[.8rem] font-bold text-white">{viewer.unread > 99 ? '99+' : viewer.unread}</span>}</Link>
            <Menu label="Your account" summary={viewer.profile.avatar_path ? <img src={publicUrl('avatars', viewer.profile.avatar_path)} alt="" className="h-10 w-10 rounded-full border border-line object-cover" /> : <span className="grid h-10 w-10 place-items-center rounded-full bg-lavender font-bold text-plum-dark">{viewer.profile.display_name[0]}</span>}>
              <p className="px-3 pb-1 pt-2 font-bold">{viewer.profile.display_name}</p>
              {[['/downloads', 'Downloads'], ['/account', 'Account and privacy'], ['/account/orders', 'Orders'], ['/app', 'Get the app'], ...(viewer.isStaff ? [['/admin', 'Admin portal']] : [])].map(([h, l]) => <Link key={h} href={h} className={item}>{l}</Link>)}
              <ActionButton action={signOut} className={item}>Sign out</ActionButton>
            </Menu>
          </> : <>
            <Link href="/login" className="btn btn-quiet btn-sm hidden sm:inline-flex">Log in</Link><Link href="/register" className="btn btn-primary btn-sm">Join</Link>
            <Menu label="Menu" className="lg:hidden" summary={<span className="grid h-11 w-11 place-items-center rounded-lg hover:bg-linen"><MenuIcon size={24} aria-hidden /></span>}>{[['/about', 'About'], ['/how-it-works', 'How it works'], ['/membership', 'Membership'], ['/faq', 'Questions'], ['/app', 'Get the app'], ['/login', 'Log in']].map(([h, l]) => <Link key={h} href={h} className={item}>{l}</Link>)}{[COLS[1], COLS[2]].map(([t, ls]) => <div key={t} className="mt-1 border-t border-linen"><p className="px-3 pb-1 pt-3 font-display text-[1.05rem] font-bold">{t}</p>{ls.map(([h, l]) => <Link key={h} href={h} className={item}>{l}</Link>)}</div>)}</Menu>
          </>}
        </div>
      </div>
    </header>
  );
}
/** Every member page in sections, behind one button, like the admin portal's menu. */
export function MemberMenu({ staff }: { staff: boolean }) {
  const groups: Group[] = [
    ['My Wildflower pages', [['/dashboard', 'Dashboard'], ['/my-adventures', 'Adventure Planning'], ['/collection', 'My collection'], ['/passport', 'Adventure Passport'], ['/badge-book', 'Badge Book'], ['/journal', 'Journal'], ['/certificates', 'Certificates'], ['/downloads', 'Downloads']]], COLS[1],
    [COLS[2][0], [...COLS[2][1], ['/suggest', 'Suggest a badge'], ['/events/organize', 'Host a meetup']]],
    ['Account', [['/account', 'Account and privacy'], ['/account/membership', 'My membership'], ['/account/orders', 'Orders'], ['/cart', 'Cart'], ['/notifications', 'Notifications'], ['/account/notifications', 'Notification settings'], ['/account/security', 'Sign-in and security'], ['/account/dashboard', 'Customize dashboard']]],
    COLS[0], COLS[3], ...(staff ? [['Admin', [['/admin', 'Admin portal']]] as Group] : [])];
  return <details className="card overflow-hidden"><summary className="btn btn-forest w-full rounded-none border-0 focus-visible:-outline-offset-4"><MenuIcon size={20} aria-hidden />Menu</summary><nav aria-label="All pages" className="grid gap-x-6 gap-y-5 border-t border-linen p-4 min-[420px]:grid-cols-2 lg:grid-cols-4">{groups.map(([t, ls]) => <div key={t}><h2 className="px-3 text-[1.05rem]">{t}</h2><ul className="mt-1">{ls.map(([h, l]) => <li key={h}><NavLink href={h} exact activeClass="bg-lavender font-bold text-plum-dark" className="block rounded-lg px-3 py-1.5 hover:bg-linen">{l}</NavLink></li>)}</ul></div>)}</nav></details>;
}
export async function MobileTabs() {
  if (!(await getViewer())) return null;
  const tabs = [['/dashboard', 'Home', Home], ['/badges', 'Badges', Search], ['/collection', 'Collection', Trophy], ['/community', 'Community', MessagesSquare], ['/my-adventures', 'Planning', BookOpen]] as const;
  return <nav aria-label="Quick links" className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-line bg-paper pb-[env(safe-area-inset-bottom)] lg:hidden">{tabs.map(([h, l, I]) => <NavLink key={h} href={h} activeClass="text-plum" className="flex flex-col items-center gap-0.5 py-2 text-[.85rem] font-bold text-soft"><I size={22} aria-hidden />{l}</NavLink>)}</nav>;
}
export async function Footer() {
  const viewer = await getViewer(), b = (await getSettings()).branding ?? {};
  return (
    <footer className={`site mt-20 ${viewer ? 'pb-16 lg:pb-0' : ''}`}>
      <div aria-hidden className="h-24 bg-[url(/art/meadow.webp)] bg-[length:auto_100%] bg-bottom bg-repeat-x sm:h-32" />
      <div className="bg-forest-dark text-[#f3ecdc]"><div className="wrap grid gap-8 py-12 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr_1fr]">
        <div><p className="font-script text-2xl">{String(b.name ?? CLUB).replace("'", '’')}</p><p className="mt-2 max-w-xs">{b.tagline ?? 'Explore. Learn. Create. Belong.'}</p></div>
        {COLS.map(([t, ls]) => <div key={t}><h2 className="text-[1.15rem]">{t}</h2><ul className="mt-2 grid gap-1.5">{ls.map(([h, l]) => <li key={h}><Link href={h} className="hover:underline">{l}</Link></li>)}</ul></div>)}
      </div><p className="wrap pb-8 text-[.97rem] text-[#cfd8c6]">Home of the Wilderwyn Wildflowers, an independent club for adult women. Not affiliated with any scouting organization.</p></div>
    </footer>
  );
}

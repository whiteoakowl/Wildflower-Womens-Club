'use client';
import { useEffect, useRef, useState } from 'react';
import { Download, X } from 'lucide-react';
import { closeAppOffer } from '@/lib/actions/member';
type Prompt = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
declare global { interface Window { wfInstall?: Prompt | null } }
const installed = () => window.matchMedia('(display-mode: standalone)').matches || (navigator as any).standalone === true;

/** Runs once per page load: registers the service worker and remembers the browser's offer to install. */
export function AppShell() {
  useEffect(() => {
    if (process.env.NODE_ENV === 'production' && 'serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch((e) => console.warn('Offline support is unavailable', e));
    const offer = (e: Event) => { e.preventDefault(); window.wfInstall = e as Prompt; window.dispatchEvent(new Event('wf-install')); }, done = () => { window.wfInstall = null; window.dispatchEvent(new Event('wf-install')); };
    // An installed app has no back button, so documents open in their own window instead of trapping the reader.
    const doc = (e: MouseEvent) => { const a = (e.target as Element | null)?.closest?.('a[href^="/api/"]'); if (a && installed()) a.setAttribute('target', '_blank'); };
    window.addEventListener('beforeinstallprompt', offer); window.addEventListener('appinstalled', done); document.addEventListener('click', doc, true);
    return () => { window.removeEventListener('beforeinstallprompt', offer); window.removeEventListener('appinstalled', done); document.removeEventListener('click', doc, true); };
  }, []);
  return null;
}
const STEPS: Record<string, [string, string[]]> = {
  ios: ['iPhone or iPad', ['Open this page in Safari.', 'Tap the Share button.', 'Choose Add to Home Screen, then tap Add.']],
  android: ['Android', ['Open this page in Chrome.', 'Tap the three-dot menu.', 'Choose Install app or Add to Home screen.']],
  computer: ['Windows, Mac, or Chromebook', ['Open this page in Chrome or Edge.', 'Click the install icon at the right of the address bar.', 'On a Mac in Safari, choose File, then Add to Dock.']],
};
/** What this device can do: a one-tap install when the browser offers it, and otherwise which steps to show. */
function useInstall() {
  const [ready, setReady] = useState(false), [state, setState] = useState<'web' | 'installed'>('web'), [device, setDevice] = useState('');
  useEffect(() => {
    const sync = () => setReady(Boolean(window.wfInstall)), ua = navigator.userAgent; sync(); if (installed()) setState('installed'); const done = () => setState('installed');
    setDevice(/iPhone|iPad|iPod/.test(ua) || (/Mac/.test(ua) && navigator.maxTouchPoints > 1) ? 'ios' : /Android/.test(ua) ? 'android' : 'computer');
    window.addEventListener('wf-install', sync); window.addEventListener('appinstalled', done); return () => { window.removeEventListener('wf-install', sync); window.removeEventListener('appinstalled', done); };
  }, []);
  async function install() { const p = window.wfInstall; if (!p) return false; await p.prompt(); const { outcome } = await p.userChoice; window.wfInstall = null; setReady(false); if (outcome === 'accepted') setState('installed'); return outcome === 'accepted'; }
  return { ready, state, device, install };
}
export function InstallApp() {
  const { ready, state, device, install } = useInstall();
  if (state === 'installed') return <p role="status" className="rounded-[10px] bg-sage px-4 py-3 font-bold">The app is installed on this device.</p>;
  const order = Object.keys(STEPS).sort((a, b) => Number(b === device) - Number(a === device));
  return <div>{ready && <button type="button" onClick={install} className="btn btn-primary mb-8"><Download size={19} aria-hidden />Install the app</button>}<div className="grid gap-6 sm:grid-cols-3">{order.map((k) => <section key={k} className={`card p-5 ${k === device ? 'border-plum' : ''}`}><h2 className="text-[1.3rem]">{STEPS[k][0]}</h2><ol className="mt-3 grid list-decimal gap-2 pl-5">{STEPS[k][1].map((s) => <li key={s}>{s}</li>)}</ol></section>)}</div></div>;
}
/** Shown once, the first time a member reaches their dashboard. Any answer is remembered on their account, and the app itself never shows it. */
export function AppOffer({ club }: { club: string }) {
  const { ready, state, device, install } = useInstall(), box = useRef<HTMLDialogElement>(null), shown = useRef(false);
  useEffect(() => { if (device && !shown.current && !installed()) { shown.current = true; box.current?.showModal(); } }, [device]);
  const steps = STEPS[device]?.[1].map((s) => s.replace('Open this page', 'Open our website'));
  return <dialog ref={box} aria-labelledby="offer-title" onClose={() => { closeAppOffer().catch(() => {}); }} className="m-auto w-[min(27rem,calc(100vw-2rem))] rounded-2xl border border-line bg-paper p-6 text-center text-ink shadow-xl backdrop:bg-black/50">
    <button type="button" aria-label="Close" onClick={() => box.current?.close()} className="absolute right-3 top-3 grid h-11 w-11 place-items-center rounded-full hover:bg-linen"><X size={22} aria-hidden /></button>
    <img src="/app-icons/icon-192.png" alt="" width={96} height={96} className="mx-auto h-24 w-24" /><h2 id="offer-title" className="mt-3 text-[1.6rem]">Take the club with you</h2>
    {state === 'installed' ? <p role="status" className="mt-2">The app is on this device. Look for the {club} icon.</p> : <p className="mt-2">Put {club} on {device === 'computer' ? 'your computer' : 'your home screen'}. It is free, opens in one tap, and takes almost no space.</p>}
    {state !== 'installed' && !ready && steps && <ol className="mx-auto mt-4 grid w-fit list-decimal gap-1.5 pl-5 text-left">{steps.map((s) => <li key={s}>{s}</li>)}</ol>}
    <div className="mt-6 grid gap-2">{state !== 'installed' && ready && <button type="button" autoFocus onClick={install} className="btn btn-primary w-full"><Download size={19} aria-hidden />Install the app</button>}
      <button type="button" onClick={() => box.current?.close()} className="btn btn-quiet w-full">{state === 'installed' ? 'Done' : ready ? 'Maybe later' : 'Got it'}</button></div>
    {state !== 'installed' && <p className="mt-3 text-[.95rem] text-soft">You can always find this under “Get the app” at the bottom of any page.</p>}
  </dialog>;
}

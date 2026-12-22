'use client';
import { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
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
export function InstallApp() {
  const [ready, setReady] = useState(false), [state, setState] = useState<'web' | 'installed'>('web'), [device, setDevice] = useState('');
  useEffect(() => {
    const sync = () => setReady(Boolean(window.wfInstall)), ua = navigator.userAgent; sync(); if (installed()) setState('installed'); const done = () => setState('installed');
    setDevice(/iPhone|iPad|iPod/.test(ua) || (/Mac/.test(ua) && navigator.maxTouchPoints > 1) ? 'ios' : /Android/.test(ua) ? 'android' : 'computer');
    window.addEventListener('wf-install', sync); window.addEventListener('appinstalled', done); return () => { window.removeEventListener('wf-install', sync); window.removeEventListener('appinstalled', done); };
  }, []);
  async function install() { const p = window.wfInstall; if (!p) return; await p.prompt(); const { outcome } = await p.userChoice; window.wfInstall = null; setReady(false); if (outcome === 'accepted') setState('installed'); }
  if (state === 'installed') return <p role="status" className="rounded-[10px] bg-sage px-4 py-3 font-bold">The app is installed on this device.</p>;
  const order = Object.keys(STEPS).sort((a, b) => Number(b === device) - Number(a === device));
  return <div>{ready && <button type="button" onClick={install} className="btn btn-primary mb-8"><Download size={19} aria-hidden />Install the app</button>}<div className="grid gap-6 sm:grid-cols-3">{order.map((k) => <section key={k} className={`card p-5 ${k === device ? 'border-plum' : ''}`}><h2 className="text-[1.3rem]">{STEPS[k][0]}</h2><ol className="mt-3 grid list-decimal gap-2 pl-5">{STEPS[k][1].map((s) => <li key={s}>{s}</li>)}</ol></section>)}</div></div>;
}

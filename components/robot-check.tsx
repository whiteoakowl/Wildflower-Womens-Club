'use client';
import { useEffect, useRef } from 'react';
declare global { interface Window { turnstile?: { render: (el: HTMLElement, o: Record<string, unknown>) => string; reset: (id: string) => void; remove: (id: string) => void } } }
const KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY, SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
/** Cloudflare's robot check. Shows nothing until a site key is set, and most people never have to do anything. */
export function RobotCheck() {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current, form = el?.closest('form'); if (!KEY || !el) return; let id: string | undefined, gone = false;
    const draw = () => { if (!gone && !id && window.turnstile) id = window.turnstile.render(el, { sitekey: KEY, theme: 'light', size: 'flexible' }); };
    // Each answer works once, so ask for a new one after every try.
    const again = () => setTimeout(() => { if (!gone && id) window.turnstile?.reset(id); }, 1200);
    let tag = document.querySelector<HTMLScriptElement>(`script[src="${SRC}"]`); if (!tag) { tag = document.createElement('script'); tag.src = SRC; tag.async = true; document.head.append(tag); }
    draw(); tag.addEventListener('load', draw); form?.addEventListener('submit', again);
    return () => { gone = true; tag.removeEventListener('load', draw); form?.removeEventListener('submit', again); if (id) window.turnstile?.remove(id); };
  }, []);
  return KEY ? <div ref={box} className="min-h-[65px]" /> : null;
}

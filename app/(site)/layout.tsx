import type { CSSProperties, ReactNode } from 'react';
import { Footer, Header, MobileTabs } from '@/components/shell';
import { getSettings } from '@/lib/settings';
export default async function SiteLayout({ children }: { children: ReactNode }) {
  const colors = (await getSettings()).branding?.colors ?? {}, style: Record<string, string> = {};
  for (const k of ['forest', 'plum', 'cream', 'gold']) if (/^#[0-9a-f]{6}$/i.test(colors[k] ?? '')) { style[`--color-${k}`] = colors[k]; if (k === 'forest' || k === 'plum') style[`--color-${k}-dark`] = `color-mix(in srgb, ${colors[k]} 76%, black)`; }
  return <div style={style as CSSProperties} className="bg-cream"><Header /><main id="main">{children}</main><Footer /><MobileTabs /></div>;
}

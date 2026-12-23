import { CLUB, WHAT } from '@/lib/brand';
import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import './globals.css';
import { display, sans, script } from './fonts';
import { SITE_URL, isConfigured } from '@/lib/env';
import { AppShell } from '@/components/install-app';
import { SetupNotice } from '@/components/setup-notice';

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL), title: { default: `${CLUB}: collect experiences, not just badges`, template: `%s | ${CLUB}` },
  description: `${WHAT} Independent, for adult women, and entirely at your own pace.`,
  applicationName: CLUB, appleWebApp: { capable: true, title: 'Wilderwyn', statusBarStyle: 'default' }, formatDetection: { telephone: false },
  openGraph: { siteName: CLUB, type: 'website', images: ['/art/hero.webp'] },
};
export const viewport: Viewport = { themeColor: '#fbf5e9', width: 'device-width', initialScale: 1, viewportFit: 'cover' };
export const dynamic = 'force-dynamic';

export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="en" className={`${display.variable} ${sans.variable} ${script.variable}`}><body>{isConfigured ? children : <SetupNotice />}<AppShell /></body></html>;
}

import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import './globals.css';
import { display, sans, script } from './fonts';
import { SITE_URL, isConfigured } from '@/lib/env';
import { AppShell } from '@/components/install-app';
import { SetupNotice } from '@/components/setup-notice';

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL), title: { default: "Wildflower Women's Club", template: "%s | Wildflower Women's Club" },
  description: 'An independent club for adult women. Earn embroidered merit badges by trying things, making things, and going places.',
  applicationName: "Wildflower Women's Club", appleWebApp: { capable: true, title: 'Wildflower', statusBarStyle: 'default' }, formatDetection: { telephone: false },
  openGraph: { siteName: "Wildflower Women's Club", type: 'website', images: ['/art/hero.webp'] },
};
export const viewport: Viewport = { themeColor: '#fbf5e9', width: 'device-width', initialScale: 1, viewportFit: 'cover' };
export const dynamic = 'force-dynamic';

export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="en" className={`${display.variable} ${sans.variable} ${script.variable}`}><body>{isConfigured ? children : <SetupNotice />}<AppShell /></body></html>;
}

import type { ReactNode } from 'react';
import { Footer, Header, MobileTabs } from '@/components/shell';
export default function SiteLayout({ children }: { children: ReactNode }) { return <><Header /><main id="main">{children}</main><Footer /><MobileTabs /></>; }

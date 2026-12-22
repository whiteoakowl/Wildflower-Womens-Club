import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/env';
export default function robots(): MetadataRoute.Robots { return { rules: { userAgent: '*', allow: '/', disallow: ['/admin', '/api', '/account', '/dashboard', '/journal', '/cart', '/members', '/community/post'] }, sitemap: `${SITE_URL}/sitemap.xml` }; }

import type { MetadataRoute } from 'next';
import { isConfigured } from '@/lib/env';
import { getSettings } from '@/lib/settings';
/** Makes the site installable on phones, tablets, and computers. */
export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const b = isConfigured ? (await getSettings()).branding ?? {} : {}, name = b.name ?? "Wildflower Women's Club", icon = (src: string, sizes: string, purpose: 'any' | 'maskable') => ({ src: `/app-icons/${src}.png`, sizes, type: 'image/png', purpose });
  return {
    id: '/', name, short_name: name.split(' ')[0], description: 'Earn embroidered merit badges by trying things, making things, and going places.', lang: 'en-US', start_url: '/dashboard', scope: '/', display: 'standalone', background_color: '#fbf5e9', theme_color: '#fbf5e9', categories: ['lifestyle', 'education', 'social'],
    icons: [icon('icon-192', '192x192', 'any'), icon('icon-512', '512x512', 'any'), icon('maskable-192', '192x192', 'maskable'), icon('maskable-512', '512x512', 'maskable')],
    shortcuts: [{ name: 'My adventures', url: '/my-adventures' }, { name: 'Badge library', url: '/badges' }, { name: 'Journal', url: '/journal' }].map((s) => ({ ...s, icons: [{ src: '/app-icons/icon-192.png', sizes: '192x192', type: 'image/png' }] })),
    screenshots: [{ src: '/app-icons/screen-phone-1.jpg', sizes: '1080x1920', type: 'image/jpeg', form_factor: 'narrow', label: 'The club on your phone' }, { src: '/app-icons/screen-phone-2.jpg', sizes: '1080x1920', type: 'image/jpeg', form_factor: 'narrow', label: 'Browse the badge library' }, { src: '/app-icons/screen-wide.jpg', sizes: '1920x1080', type: 'image/jpeg', form_factor: 'wide', label: 'The badge library on a computer' }],
  };
}

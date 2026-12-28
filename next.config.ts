import type { NextConfig } from 'next';
import { apiKey, isSecret, projectUrl } from './lib/supabase/settings';
const supabase = projectUrl(process.env.NEXT_PUBLIC_SUPABASE_URL);
if (isSecret(apiKey(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY))) throw new Error('NEXT_PUBLIC_SUPABASE_ANON_KEY holds a SECRET Supabase key, which would be sent to every visitor. Use the anon or publishable key, and replace the secret key in Supabase if this was ever deployed.');
const dev = process.env.NODE_ENV !== 'production';
// The optional robot check on sign-in and sign-up comes from Cloudflare.
const robot = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ? ' https://challenges.cloudflare.com' : '';
const csp = [
  "default-src 'self'", `img-src 'self' data: blob: ${supabase}`, `connect-src 'self' ${supabase} ${dev ? 'ws:' : ''}`,
  `script-src 'self' 'unsafe-inline'${robot} ${dev ? "'unsafe-eval'" : ''}`, "style-src 'self' 'unsafe-inline'", "font-src 'self'", `frame-src 'self'${robot}`, "object-src 'none'", "base-uri 'self'", "frame-ancestors 'none'",
  "form-action 'self' https://checkout.stripe.com https://billing.stripe.com",
].join('; ');
const config: NextConfig = {
  poweredByHeader: false,
  serverExternalPackages: ['@pdf-lib/fontkit'],
  outputFileTracingIncludes: { '/api/pdf/**': ['./node_modules/@fontsource/*/files/*.woff'] },
  images: { unoptimized: true },
  // Keeps the deployed function small: no image optimizer, and web artwork is served by the CDN. So are the large print pictures, which PDFs fetch from the site.
  outputFileTracingExcludes: { 'next-server': ['./node_modules/@img/**', './node_modules/sharp/**'], '/**': ['./node_modules/@img/**', './node_modules/sharp/**', './public/patches/*.webp', './public/patches/print/**', './public/app-icons/**', './public/patches/passport/*.webp', './public/art/**/*.webp'] },
  async headers() {
    return [
      { source: '/(.*)', headers: [{ key: 'Content-Security-Policy', value: csp }, { key: 'X-Content-Type-Options', value: 'nosniff' }, { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' }, { key: 'X-Frame-Options', value: 'DENY' }, { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' }, { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' }] },
      { source: '/sw.js', headers: [{ key: 'Cache-Control', value: 'no-cache' }] },
      { source: '/(patches|art|stamps)/(.*)', headers: [{ key: 'Cache-Control', value: 'public, max-age=604800, stale-while-revalidate=2592000' }] },
    ];
  },
};
export default config;

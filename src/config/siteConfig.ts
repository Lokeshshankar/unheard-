/**
 * Central site configuration for UNHEARD – A Voice That Listens.
 *
 * TO SET YOUR PUBLIC CONTACT EMAIL:
 * Edit the string on line 10 below (or set VITE_PUBLIC_CONTACT_EMAIL in .env).
 * Never store private mobile numbers, API secrets, or personal home addresses here.
 */

// Edit line 10 below to set your public listening email address:
const PUBLIC_CONTACT_EMAIL = 'unheardofficial1@gmail.com';

// Edit line 13 below to set your optional voluntary UPI ID:
const PUBLIC_UPI_ID = '';

// Edit line 16 below to set your production domain (e.g., https://yourdomain.com):
const PUBLIC_SITE_URL = 'https://unheard.voicecompanion.workers.dev';

export function normalizeSiteUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return '';
    const host = parsed.hostname.toLowerCase();
    if (host === 'example.com' || host.endsWith('.example') || host === 'yourdomain.com') {
      return '';
    }
    return parsed.origin;
  } catch {
    return '';
  }
}

export const siteConfig = {
  brandName: 'UNHEARD',
  tagline: 'A Voice That Listens',
  contactEmail: import.meta.env.VITE_PUBLIC_CONTACT_EMAIL?.trim() || PUBLIC_CONTACT_EMAIL,
  upiId: import.meta.env.VITE_PUBLIC_UPI_ID?.trim() || PUBLIC_UPI_ID,
  siteUrl: normalizeSiteUrl(import.meta.env.VITE_SITE_URL || PUBLIC_SITE_URL),
  upiDisplayName: 'UNHEARD Listening Initiative',
  typicalReplyWindow:
    'Read personally by the founder as time allows (no guaranteed reply window)',
  heroMedia: {
    fallbackJpg: '/src/assets/images/hero_listening_sanctuary_opt.jpg',
    webpSrcSet:
      '/src/assets/images/hero_listening_sanctuary_sm.webp 640w, /src/assets/images/hero_listening_sanctuary.webp 1200w',
  },
  aboutMedia: {
    fallbackJpg: '/src/assets/images/about_quiet_presence_opt.jpg',
    webpSrcSet:
      '/src/assets/images/about_quiet_presence_sm.webp 640w, /src/assets/images/about_quiet_presence.webp 1200w',
  },
} as const;

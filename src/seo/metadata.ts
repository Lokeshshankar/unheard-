export interface PageSeoMeta {
  path: '/' | '/privacy-safety' | '/owner-requests';
  title: string;
  description: string;
  ogTitle: string;
  ogDescription: string;
  twitterTitle: string;
  twitterDescription: string;
}

export const SITE_KEYWORDS =
  'UNHEARD, peer emotional listening, someone to listen without advice, free peer support, private voice conversation request, non-clinical listening, anonymous-friendly email request';

export const OG_IMAGE_PATH = '/og-image.jpg';
export const OG_IMAGE_WIDTH = '1200';
export const OG_IMAGE_HEIGHT = '896';
export const OG_IMAGE_ALT =
  'A quiet sunlit window corner with sheer linen curtains and a handmade ceramic mug representing calm peer emotional listening at UNHEARD';

export const PAGE_SEO: Record<'home' | 'privacy' | 'owner', PageSeoMeta> = {
  home: {
    path: '/',
    title: 'UNHEARD – Free Peer Emotional Listening & Voice Support',
    description:
      'Free, human-to-human peer listening. Request a private voice call or email exchange without creating an account. Not therapy or crisis care.',
    ogTitle: 'UNHEARD – Free Peer Emotional Listening & Voice Support',
    ogDescription:
      "Sometimes, you don't need advice. You just need someone to listen. Free human-to-human peer listening with no account, login, or clinical claims.",
    twitterTitle: 'UNHEARD – Free Peer Emotional Listening & Voice Support',
    twitterDescription:
      "Sometimes, you don't need advice. You just need someone to listen. Free peer listening without creating an account.",
  },
  privacy: {
    path: '/privacy-safety',
    title: 'Privacy & Safety | UNHEARD – Peer Listening Boundaries',
    description:
      'Read UNHEARD’s honest privacy notice: no accounts, no call recording, contact-request delivery details, hosting logs, and verified emergency crisis helplines.',
    ogTitle: 'Privacy & Safety | UNHEARD – Peer Listening Boundaries',
    ogDescription:
      'Honest privacy disclosures, zero call recording, contact-request handling, and verified emergency resources for UNHEARD peer listening.',
    twitterTitle: 'Privacy & Safety | UNHEARD – Peer Listening Boundaries',
    twitterDescription:
      'Honest privacy limits, zero call recording, and verified crisis resources at UNHEARD.',
  },
  owner: {
    path: '/owner-requests',
    title: 'Owner Inbox | UNHEARD – Restricted Access',
    description:
      'Restricted owner-only view for reviewing and deleting submitted conversation requests.',
    ogTitle: 'Owner Inbox | UNHEARD',
    ogDescription: 'Restricted owner-only view for UNHEARD contact requests.',
    twitterTitle: 'Owner Inbox | UNHEARD',
    twitterDescription: 'Restricted owner-only view for UNHEARD contact requests.',
  },
};

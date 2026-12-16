export interface HowItWorksStep {
  number: string;
  title: string;
  description: string;
  note: string;
}

export interface PromiseItem {
  number: string;
  title: string;
  detail: string;
}

export interface FaqItem {
  id: string;
  question: string;
  answer: string;
}

export interface EmergencyLine {
  label: string;
  telHref?: string;
}

export interface EmergencyResource {
  region: string;
  service: string;
  lines: EmergencyLine[];
  details: string;
}

export type KindnessTheme =
  | 'reminders'
  | 'late-nights'
  | 'quiet-strength'
  | 'difficult-days'
  | 'hope';

export interface KindnessCategory {
  id: KindnessTheme;
  label: string;
}

export interface KindnessNote {
  id: string;
  theme: KindnessTheme;
  themeLabel: string;
  message: string;
  attribution: string;
}

export const HOW_IT_WORKS_STEPS: HowItWorksStep[] = [
  {
    number: '01.',
    title: 'Explore your feelings',
    description:
      'Notice how you feel using our gentle interactive check-in, or skip straight ahead with zero sign-up.',
    note: 'Optional · No account needed',
  },
  {
    number: '02.',
    title: 'Express yourself if you wish',
    description:
      'Use the temporary Let It Out writing space or pause in Quiet Moment. Nothing is auto-saved.',
    note: 'Temporary page session only',
  },
  {
    number: '03.',
    title: 'Request a conversation',
    description:
      'Share an email reply preference or an optional callback phone number and preferred window.',
    note: 'Phone number never mandatory',
  },
  {
    number: '04.',
    title: 'Wait for a personal reply',
    description:
      'After you check consent and submit, our server emails your request to UNHEARD. Preferred times are never confirmed until UNHEARD replies.',
    note: 'Always free · Unrecorded',
  },
];

export const OUR_PROMISE_ITEMS: PromiseItem[] = [
  {
    number: '01.',
    title: 'No accounts or tracking',
    detail: 'Zero sign-ups, profiles, analytics trackers, or hidden user profiles on this site.',
  },
  {
    number: '02.',
    title: 'No call recording or chat history database',
    detail:
      'Voice calls are never recorded, and AI chats, check-ins, and Let It Out notes stay session-only (never stored with contact requests).',
  },
  {
    number: '03.',
    title: 'Listening before advice',
    detail: 'No clichés or lecturing. Unless you ask for perspective, we simply listen.',
  },
  {
    number: '04.',
    title: 'Always free, never commercial',
    detail: 'No trials, coaching funnels, or paid tiers. Contributions never buy priority.',
  },
  {
    number: '05.',
    title: 'Honest clinical boundaries',
    detail:
      'AI support tool and peer human listening only—not therapy, medical care, or emergency response.',
  },
];

export const FAQ_ITEMS: FaqItem[] = [
  {
    id: 'faq-free',
    question: 'Is UNHEARD free? Is there any catch?',
    answer:
      'Yes, UNHEARD is completely free. There are no trials, memberships, subscriptions, or hidden charges.',
  },
  {
    id: 'faq-account-name',
    question: 'Do I need an account or to share my real name?',
    answer:
      'No account is needed, and sharing a name or nickname is completely optional. You can leave it blank or use an alias.',
  },
  {
    id: 'faq-phone-optional',
    question: 'Is a phone number required to request a conversation?',
    answer:
      'No. A phone number is always optional, even when you choose a voice call option. You can send an email-only request without entering any phone number.',
  },
  {
    id: 'faq-therapy',
    question: 'Is UNHEARD therapy, counselling, or crisis care?',
    answer:
      'No. UNHEARD offers supportive peer human listening only. It is not medical care, mental health therapy, counselling, diagnosis, or crisis intervention.',
  },
  {
    id: 'faq-voice-calls',
    question: 'How do voice calls work?',
    answer:
      'If you choose voice call and optionally include your phone number in Request a Conversation, UNHEARD never publishes a personal phone number or places automatic calls—instead, the owner receives your request notification and calls you back privately if available.',
  },
  {
    id: 'faq-immediate-reply',
    question: 'Can I expect an immediate reply or 24/7 response?',
    answer:
      'No. UNHEARD is not a 24/7 hotline and cannot guarantee immediate availability or reply times. Every message is answered personally as availability permits.',
  },
  {
    id: 'faq-let-it-out-saved',
    question: 'Is my writing in "Let It Out" saved automatically?',
    answer:
      'No. Text typed in Let It Out lives only inside the open browser tab in memory—it is never written to localStorage, cookies, analytics, or a backend database, and disappears if you refresh or close the tab unless you explicitly carry it into the Request a Conversation note box.',
  },
  {
    id: 'faq-confirmed-appointment',
    question: 'Does picking a preferred date and time book a confirmed appointment?',
    answer:
      'No. Your preferred date and time are only a request, not a confirmed appointment. UNHEARD will reply to confirm availability.',
  },
  {
    id: 'faq-email-button',
    question: 'What happens when I submit the Request a Conversation form?',
    answer:
      'After you check the consent box, only the contact-request details you entered are sent over HTTPS to UNHEARD’s server, which emails a notification directly to the owner (and, when an owner inbox passcode is enabled, holds a copy in a restricted owner-only short-retention queue). If server email delivery is unconfigured or fails, the form reports an honest error and never pretends your request was sent.',
  },
  {
    id: 'faq-recording',
    question: 'Are conversations recorded or stored on this website?',
    answer:
      'Human voice calls are never recorded, and AI Voice Companion transcripts, voice audio, Let It Out notes, and feelings check-ins stay strictly session-only in your open browser tab. Only submitted Request a Conversation details are emailed to the owner (and optionally held in the owner-only auto-expiring queue, strictly separated from AI or journal activity). Standard web hosts may also log HTTP metadata.',
  },
  {
    id: 'faq-emergency',
    question: 'What should I do if I am in an immediate crisis or emergency?',
    answer:
      'Do not wait for an email reply from UNHEARD. Contact your local emergency number immediately (such as 112 in India/EU, 911 in the US/Canada, 999 in the UK, or 000 in Australia) or reach a 24/7 crisis helpline listed on our Emergency Guidance section.',
  },
];

export const EMERGENCY_RESOURCES: EmergencyResource[] = [
  {
    region: 'India — Emergency & Govt. Helplines',
    service: '112 · Tele-MANAS · KIRAN',
    lines: [
      { label: 'Emergency (Police/Medical): 112', telHref: 'tel:112' },
      { label: 'Tele-MANAS (24/7): 14416', telHref: 'tel:14416' },
      { label: 'Tele-MANAS Toll-Free: 1800-891-4416', telHref: 'tel:18008914416' },
      { label: 'KIRAN (24/7): 1800-599-0019', telHref: 'tel:18005990019' },
    ],
    details:
      'Call 112 for immediate danger. Tele-MANAS and KIRAN offer free, confidential 24/7 mental health support across Indian languages.',
  },
  {
    region: 'United States & Canada',
    service: '988 Lifeline & 911 Emergency',
    lines: [
      { label: 'Call or Text 988 (24/7 Crisis Line)', telHref: 'tel:988' },
      { label: 'Immediate Emergency: 911', telHref: 'tel:911' },
    ],
    details:
      'Free, confidential 24/7 crisis support via call or SMS in the US and Canada. Call 911 or visit an emergency room for immediate danger.',
  },
  {
    region: 'United Kingdom & Europe',
    service: 'Samaritans · NHS · Emergency',
    lines: [
      { label: 'Samaritans (24/7): 116 123', telHref: 'tel:116123' },
      { label: 'UK NHS Urgent Advice: 111', telHref: 'tel:111' },
      { label: 'UK Emergency: 999', telHref: 'tel:999' },
      { label: 'EU Emergency: 112', telHref: 'tel:112' },
    ],
    details:
      'In the UK, text SHOUT to 85258 for 24/7 confidential text support. Call 999 (UK) or 112 (EU) for immediate danger.',
  },
  {
    region: 'Australia & Global Directory',
    service: 'Lifeline · 000 · Find A Helpline',
    lines: [
      { label: 'Lifeline Australia (24/7): 13 11 14', telHref: 'tel:131114' },
      { label: 'Australia Emergency: 000', telHref: 'tel:000' },
    ],
    details:
      'Outside these regions, contact local emergency services or look up free, confidential lines in 175+ countries via Find A Helpline below.',
  },
];

export const KINDNESS_CATEGORIES: KindnessCategory[] = [
  { id: 'reminders', label: 'Gentle Reminders' },
  { id: 'late-nights', label: 'For Late Nights' },
  { id: 'quiet-strength', label: 'For Quiet Strength' },
  { id: 'difficult-days', label: 'For Difficult Days' },
  { id: 'hope', label: 'Hope and Encouragement' },
];

export const KINDNESS_NOTES: KindnessNote[] = [
  {
    id: 'kindness-01',
    theme: 'reminders',
    themeLabel: 'Gentle Reminders',
    message:
      'You matter more than you think, even on the quiet days when nobody says it aloud.',
    attribution: 'Sample message · Approved',
  },
  {
    id: 'kindness-02',
    theme: 'reminders',
    themeLabel: 'Gentle Reminders',
    message: 'You deserve kindness too—including from the voice inside your own head.',
    attribution: 'Sample message · Approved',
  },
  {
    id: 'kindness-03',
    theme: 'late-nights',
    themeLabel: 'For Late Nights',
    message:
      'You do not have to solve your entire future tonight. Getting gently through this hour is already enough.',
    attribution: 'Sample message · Approved',
  },
  {
    id: 'kindness-04',
    theme: 'late-nights',
    themeLabel: 'For Late Nights',
    message:
      'When everything feels louder in the dark, know that someone else is awake wishing you peace.',
    attribution: 'Sample message · Approved',
  },
  {
    id: 'kindness-05',
    theme: 'quiet-strength',
    themeLabel: 'For Quiet Strength',
    message:
      'Carrying heavy feelings silently takes real energy. Asking someone simply to listen is courage, not weakness.',
    attribution: 'Sample message · Approved',
  },
  {
    id: 'kindness-06',
    theme: 'quiet-strength',
    themeLabel: 'For Quiet Strength',
    message: "Take your time. You don't need polished words to be worth hearing.",
    attribution: 'Sample message · Approved',
  },
  {
    id: 'kindness-07',
    theme: 'difficult-days',
    themeLabel: 'For Difficult Days',
    message: "One difficult day doesn't define your life or undo the distance you have already come.",
    attribution: 'Sample message · Approved',
  },
  {
    id: 'kindness-08',
    theme: 'difficult-days',
    themeLabel: 'For Difficult Days',
    message:
      "It is okay if today's best looked smaller than yesterday's. Resting is part of continuing.",
    attribution: 'Sample message · Approved',
  },
  {
    id: 'kindness-09',
    theme: 'hope',
    themeLabel: 'Hope and Encouragement',
    message: 'Small honest moments—even a single quiet breath—still shift the weight forward.',
    attribution: 'Sample message · Approved',
  },
  {
    id: 'kindness-10',
    theme: 'hope',
    themeLabel: 'Hope and Encouragement',
    message: 'There are gentle mornings ahead that you have not met yet. Hold room for them.',
    attribution: 'Sample message · Approved',
  },
];

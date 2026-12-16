import { sanitizeFormText } from '../utils/mailto';

export const KINDNESS_MAX_LENGTH = 240;
export const KINDNESS_MIN_LENGTH = 8;

export interface KindnessModerationResult {
  approvedForDraft: boolean;
  sanitizedText: string;
  reason: string | null;
}

/**
 * Client-side screening to prevent accidental PII exposure (emails, phone numbers,
 * social handles, URLs), HTML/script markup, and harmful phrasing before generating a moderation email.
 *
 * NOTE: Public Wall of Kindness publishing requires a backend moderation queue & database
 * (server-side validation, IP/session rate limiting, and human review prior to publication).
 */
export const KINDNESS_BACKEND_REQUIREMENTS = {
  persistence: 'Relational SQL or Firestore collection (`kindness_notes`) with status: pending | approved | rejected',
  moderationQueue: 'Admin review endpoint + automated toxicity & PII detection before setting status=approved',
  antiAbuse: 'Server-side rate limiting, CAPTCHA/Turnstile verification, and report escalation queue',
} as const;

const BLOCKED_CONTENT_PATTERN =
  /\b(kill\s*yourself|kys|suicide|self[\s-]*harm|die\s+now|worthless|stupid|idiot|hate\s+you|fuck|shit|bitch|asshole|slut|whore)\b/i;

const URL_PATTERN = /(https?:\/\/|www\.|\b[a-z0-9-]+\.(com|org|net|in|io|co|me|ly)\b)/i;
const EMAIL_PATTERN = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/;
const PHONE_PATTERN = /(?:\+?\d[\d\s().-]{6,}\d)/;
const HANDLE_PATTERN = /(?:^|\s)@[a-zA-Z0-9_]{2,}/;
const HTML_OR_SCRIPT_PATTERN = /[<>]|on\w+\s*=|\b(?:javascript|data|vbscript):/i;

export function moderateKindnessSubmission(rawInput: string): KindnessModerationResult {
  const cleaned = sanitizeFormText(rawInput).replace(/\s+/g, ' ').trim();

  if (cleaned.length < KINDNESS_MIN_LENGTH) {
    return {
      approvedForDraft: false,
      sanitizedText: cleaned,
      reason: `Please write at least ${KINDNESS_MIN_LENGTH} characters of warm encouragement.`,
    };
  }

  if (cleaned.length > KINDNESS_MAX_LENGTH) {
    return {
      approvedForDraft: false,
      sanitizedText: cleaned.slice(0, KINDNESS_MAX_LENGTH),
      reason: `Please keep Wall of Kindness notes under ${KINDNESS_MAX_LENGTH} characters.`,
    };
  }

  if (HTML_OR_SCRIPT_PATTERN.test(cleaned)) {
    return {
      approvedForDraft: false,
      sanitizedText: cleaned.replace(/[<>]/g, ''),
      reason: 'HTML tags, angle brackets (< >), or script-like text are not allowed.',
    };
  }

  if (EMAIL_PATTERN.test(cleaned) || PHONE_PATTERN.test(cleaned) || HANDLE_PATTERN.test(cleaned)) {
    return {
      approvedForDraft: false,
      sanitizedText: cleaned,
      reason:
        'For your safety, please remove phone numbers, email addresses, or @handles from public Wall of Kindness notes.',
    };
  }

  if (URL_PATTERN.test(cleaned)) {
    return {
      approvedForDraft: false,
      sanitizedText: cleaned,
      reason: 'External links or web addresses are not allowed on the Wall of Kindness.',
    };
  }

  if (BLOCKED_CONTENT_PATTERN.test(cleaned)) {
    return {
      approvedForDraft: false,
      sanitizedText: cleaned,
      reason:
        'This note appears to contain harsh or potentially harmful language. Only gentle, supportive encouragement belongs on the Wall of Kindness.',
    };
  }

  if (/(.)\1{7,}/.test(cleaned)) {
    return {
      approvedForDraft: false,
      sanitizedText: cleaned,
      reason: 'Please avoid long repeated characters and share a clear kind thought.',
    };
  }

  return {
    approvedForDraft: true,
    sanitizedText: cleaned,
    reason: null,
  };
}

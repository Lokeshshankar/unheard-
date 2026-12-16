export interface MailtoPayload {
  to: string;
  subject: string;
  body: string;
}

export const MAX_SAFE_MAILTO_LENGTH = 1850;
export const MAX_SAFE_GMAIL_URL_LENGTH = 6000;

export function isValidEmailAddress(email: string): boolean {
  const trimmed = email.trim();
  if (!trimmed || trimmed.length > 254) return false;
  if (trimmed.includes('..')) return false;
  return /^[a-zA-Z0-9_%+-]+(?:\.[a-zA-Z0-9_%+-]+)*@[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)*\.[a-zA-Z]{2,}$/.test(
    trimmed
  );
}

/**
 * Validates callback phone numbers allowing optional leading +, digits, spaces,
 * hyphens, and parentheses (7 to 16 digits total).
 */
export function isValidPhoneNumber(phone: string): boolean {
  const cleaned = sanitizeFormText(phone);
  if (!cleaned || cleaned.length > 28) return false;
  if (!/^\+?[\d\s().-]+$/.test(cleaned)) return false;
  const digits = cleaned.replace(/\D/g, '');
  return digits.length >= 7 && digits.length <= 16;
}

/**
 * Strips C0/C1 control characters (except newlines/tabs) and Unicode bidirectional
 * override characters so user-supplied text cannot inject malformed mailto header
 * breaks or visually spoof email draft content.
 */
export function sanitizeFormText(input: string): string {
  return input
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u202A-\u202E\u2066-\u2069]/g, '')
    .trim();
}

/**
 * Lightweight client-side protection against automated spam bursts, dangerous URI
 * schemes, and link-flooding.
 */
export function checkSubmissionAbuseGuard({
  text,
  honeypot,
  mountedAtMs,
  lastSubmittedAtMs,
  cooldownMs = 8000,
}: {
  text: string;
  honeypot: string;
  mountedAtMs: number;
  lastSubmittedAtMs: number | null;
  cooldownMs?: number;
}): string | null {
  if (honeypot.trim().length > 0) {
    return 'Submission could not be processed. Please refresh and try again.';
  }

  const now = Date.now();
  if (now - mountedAtMs < 600) {
    return 'Please take a moment before preparing your email draft.';
  }

  if (lastSubmittedAtMs !== null && now - lastSubmittedAtMs < cooldownMs) {
    const remainingSec = Math.ceil((cooldownMs - (now - lastSubmittedAtMs)) / 1000);
    return `Please wait ${remainingSec} second${remainingSec === 1 ? '' : 's'} before preparing another draft.`;
  }

  if (/\b(?:javascript|data|vbscript):/i.test(text)) {
    return 'Executable script or data URI links are not permitted in the message draft.';
  }

  const urlMatches = text.match(
    /https?:\/\/|www\.|\b(?:bit\.ly|tinyurl\.com|t\.co|t\.me|wa\.me)\//gi
  );
  if (urlMatches && urlMatches.length > 2) {
    return 'Please remove extra external links (maximum 2 links allowed) before preparing your email draft.';
  }

  return null;
}

/**
 * Builds a standards-compliant mailto URI after validating the recipient address
 * and sanitizing subject/body so no parameter or header injection can occur.
 */
export function buildMailtoHref({ to, subject, body }: MailtoPayload): string {
  const cleanTo = to.trim();
  if (!isValidEmailAddress(cleanTo)) {
    return '#';
  }
  const cleanSubject = sanitizeFormText(subject).replace(/[\r\n]+/g, ' ');
  const cleanBody = sanitizeFormText(body);
  const params = [
    `subject=${encodeURIComponent(cleanSubject)}`,
    `body=${encodeURIComponent(cleanBody)}`,
  ].join('&');
  return `mailto:${cleanTo}?${params}`;
}

/**
 * Builds a direct Gmail Web Compose URL (mail.google.com) pre-filled with recipient,
 * subject, and body so browsers without a configured desktop mailto handler open
 * Gmail's compose window directly.
 */
export function buildGmailComposeHref({ to, subject, body }: MailtoPayload): string {
  const cleanTo = to.trim();
  if (!isValidEmailAddress(cleanTo)) {
    return '#';
  }
  const cleanSubject = sanitizeFormText(subject).replace(/[\r\n]+/g, ' ');
  const cleanBody = sanitizeFormText(body);
  const params = new URLSearchParams({
    view: 'cm',
    fs: '1',
    to: cleanTo,
    su: cleanSubject,
  });
  if (cleanBody.length > 0) {
    params.set('body', cleanBody);
  }
  return `https://mail.google.com/mail/?${params.toString()}`;
}

/**
 * Triggers the visitor's email client via an anchor element click
 * rather than mutating window.location directly inside SPA/iframe contexts.
 */
export function triggerMailtoLink(mailtoHref: string): boolean {
  if (!mailtoHref.toLowerCase().startsWith('mailto:')) {
    return false;
  }
  try {
    const link = document.createElement('a');
    link.href = mailtoHref;
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    return true;
  } catch {
    return false;
  }
}

/**
 * Triggers Gmail Compose in a new tab synchronously inside a user gesture so
 * browsers do not block the redirect or prompt for a desktop mailto handler.
 */
export function triggerGmailComposeLink(gmailHref: string): boolean {
  try {
    const parsed = new URL(gmailHref);
    if (parsed.origin !== 'https://mail.google.com' || parsed.pathname !== '/mail/') {
      return false;
    }
    const link = document.createElement('a');
    link.href = parsed.toString();
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    return true;
  } catch {
    return false;
  }
}

/**
 * Copies text safely to clipboard with a fallback textarea mechanism
 * for restricted browser environments.
 */
export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to legacy execCommand fallback
    }
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    textarea.style.pointerEvents = 'none';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

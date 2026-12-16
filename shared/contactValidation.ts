export type PreferredContactMethod = 'voice' | 'email' | 'either';
export type PreferredTimeWindow = 'morning' | 'afternoon' | 'evening' | 'late' | 'flexible';

export interface ValidatedContactRequest {
  preferredMethod: PreferredContactMethod;
  callbackPhone: string;
  nameOrAlias: string;
  replyEmail: string;
  preferredDate: string;
  preferredTime: string;
  timeWindow: PreferredTimeWindow;
  timezone: string;
  availabilityNote: string;
  message: string;
  consentAccepted: true;
  consentTimestamp: string;
}

export interface StoredContactRequest extends ValidatedContactRequest {
  id: string;
  createdAt: string;
  expiresAt: string;
  emailDeliveredAt: string;
}

export const DEFAULT_EXPECTED_RESPONSE_TIME =
  'Read personally by the founder as time allows (usually within 24–48 hours; no guaranteed reply window)';

const METHOD_LABELS: Record<PreferredContactMethod, string> = {
  voice: 'Voice Call Preferred',
  email: 'Email Reply Only',
  either: 'Open to Either Voice or Email',
};

const WINDOW_LABELS: Record<PreferredTimeWindow, string> = {
  morning: 'Morning (8 AM – 12 PM)',
  afternoon: 'Afternoon (12 PM – 4 PM)',
  evening: 'Evening (4 PM – 8 PM)',
  late: 'Late Evening (8 PM – 11 PM)',
  flexible: 'Flexible (Any calm hour)',
};

export function sanitizeSingleLine(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[\u0000-\u001F\u007F-\u009F\u202A-\u202E\u2066-\u2069]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export function sanitizeMultiline(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u202A-\u202E\u2066-\u2069]/g, '')
    .trim()
    .slice(0, maxLen);
}

export function isValidEmailAddress(email: string): boolean {
  const trimmed = email.trim();
  if (!trimmed || trimmed.length > 254) return false;
  if (trimmed.includes('..')) return false;
  return /^[a-zA-Z0-9_%+-]+(?:\.[a-zA-Z0-9_%+-]+)*@[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)*\.[a-zA-Z]{2,}$/.test(
    trimmed
  );
}

export function isValidPhoneNumber(phone: string): boolean {
  const cleaned = sanitizeSingleLine(phone, 28);
  if (!cleaned || cleaned.length > 28) return false;
  if (!/^\+?[\d\s().-]+$/.test(cleaned)) return false;
  const digits = cleaned.replace(/\D/g, '');
  return digits.length >= 7 && digits.length <= 16;
}

export function isValidIanaTimezone(tz: string): boolean {
  const trimmed = tz.trim();
  if (!trimmed || trimmed.length > 80) return false;
  if (/^[+-]\d/.test(trimmed)) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: trimmed });
    return true;
  } catch {
    return false;
  }
}

export function getTodayAndMinutesInTimezone(timeZone: string): {
  todayIso: string;
  currentMinutes: number;
} {
  const now = new Date();
  try {
    const formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
    const parts = formatter.formatToParts(now);
    const get = (type: string) => parts.find((p) => p.type === type)?.value || '';
    const year = get('year');
    const month = get('month');
    const day = get('day');
    let hour = Number(get('hour'));
    if (hour === 24) hour = 0;
    const minute = Number(get('minute'));
    return {
      todayIso: `${year}-${month}-${day}`,
      currentMinutes: hour * 60 + minute,
    };
  } catch {
    const y = now.getUTCFullYear();
    const m = String(now.getUTCMonth() + 1).padStart(2, '0');
    const d = String(now.getUTCDate()).padStart(2, '0');
    return {
      todayIso: `${y}-${m}-${d}`,
      currentMinutes: now.getUTCHours() * 60 + now.getUTCMinutes(),
    };
  }
}

export type ValidationOutcome =
  | { ok: true; data: ValidatedContactRequest }
  | { ok: false; status: number; code: string; error: string };

export function validateContactRequestPayload(body: unknown): ValidationOutcome {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return {
      ok: false,
      status: 400,
      code: 'BAD_REQUEST',
      error: 'Invalid contact request payload.',
    };
  }

  const raw = body as Record<string, unknown>;

  // Honeypot anti-spam trap
  if (typeof raw.website === 'string' && raw.website.trim().length > 0) {
    return {
      ok: false,
      status: 400,
      code: 'SPAM_DETECTED',
      error: 'Your submission could not be processed. Please refresh and try again.',
    };
  }

  // Minimum human interaction dwell time check (when reported by client)
  if (typeof raw.formElapsedMs === 'number' && Number.isFinite(raw.formElapsedMs) && raw.formElapsedMs < 800) {
    return {
      ok: false,
      status: 400,
      code: 'SUBMISSION_TOO_FAST',
      error: 'Please take a moment before submitting your request.',
    };
  }

  const methodRaw = typeof raw.preferredMethod === 'string' ? raw.preferredMethod.trim() : '';
  if (methodRaw !== 'voice' && methodRaw !== 'email' && methodRaw !== 'either') {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_METHOD',
      error: 'Please choose a valid preferred conversation method (voice, email, or either).',
    };
  }
  const preferredMethod: PreferredContactMethod = methodRaw;

  const windowRaw = typeof raw.timeWindow === 'string' ? raw.timeWindow.trim() : 'flexible';
  const timeWindow: PreferredTimeWindow =
    windowRaw === 'morning' ||
    windowRaw === 'afternoon' ||
    windowRaw === 'evening' ||
    windowRaw === 'late' ||
    windowRaw === 'flexible'
      ? windowRaw
      : 'flexible';

  const nameOrAlias = sanitizeSingleLine(raw.nameOrAlias, 80);
  const replyEmail = sanitizeSingleLine(raw.replyEmail, 140);
  const rawPhone = sanitizeSingleLine(raw.callbackPhone, 28);
  const callbackPhone = preferredMethod === 'email' ? '' : rawPhone;
  const preferredDate = sanitizeSingleLine(raw.preferredDate, 20);
  const preferredTime = sanitizeSingleLine(raw.preferredTime, 20);
  const timezoneInput = sanitizeSingleLine(raw.timezone, 80);
  const timezone = timezoneInput || 'Asia/Kolkata';
  const availabilityNote = sanitizeSingleLine(raw.availabilityNote, 120);
  const message = sanitizeMultiline(raw.message, 2500);

  const combinedText = `${nameOrAlias} ${replyEmail} ${callbackPhone} ${preferredDate} ${preferredTime} ${timezone} ${availabilityNote} ${message}`;
  if (/\b(?:javascript|data|vbscript):/i.test(combinedText)) {
    return {
      ok: false,
      status: 400,
      code: 'UNSAFE_CONTENT',
      error: 'Executable script or data URI links are not permitted in a contact request.',
    };
  }

  const urlMatches = combinedText.match(
    /https?:\/\/|www\.|\b(?:bit\.ly|tinyurl\.com|t\.co|t\.me|wa\.me)\//gi
  );
  if (urlMatches && urlMatches.length > 2) {
    return {
      ok: false,
      status: 400,
      code: 'TOO_MANY_LINKS',
      error: 'Please remove extra external links (maximum 2 links allowed) before submitting.',
    };
  }

  if (!isValidIanaTimezone(timezone)) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_TIMEZONE',
      error: 'Please choose a valid IANA timezone (for example, Asia/Kolkata, UTC, or America/New_York).',
    };
  }

  if (replyEmail.length > 0 && !isValidEmailAddress(replyEmail)) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_EMAIL',
      error: 'Please enter a valid email address.',
    };
  }

  if (preferredMethod === 'email' && !replyEmail) {
    return {
      ok: false,
      status: 400,
      code: 'EMAIL_REQUIRED',
      error: 'Please enter a reply email address for an email-only conversation request.',
    };
  }

  if (callbackPhone.length > 0 && !isValidPhoneNumber(callbackPhone)) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_PHONE',
      error: 'If you include a callback phone number, please enter 7–16 digits (e.g., +91 98XXX XXXXX).',
    };
  }

  if (preferredMethod !== 'email' && !replyEmail && !callbackPhone) {
    return {
      ok: false,
      status: 400,
      code: 'CONTACT_CHANNEL_REQUIRED',
      error:
        'Please share either a reply email address or an optional callback phone number so UNHEARD can reach you.',
    };
  }

  if (preferredDate) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(preferredDate)) {
      return {
        ok: false,
        status: 400,
        code: 'INVALID_DATE',
        error: 'Preferred date must use YYYY-MM-DD format.',
      };
    }
    const { todayIso, currentMinutes } = getTodayAndMinutesInTimezone(timezone);
    if (preferredDate < todayIso) {
      return {
        ok: false,
        status: 400,
        code: 'PAST_DATE',
        error: 'Please choose today or a future date in your selected timezone.',
      };
    }
    if (preferredTime) {
      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(preferredTime)) {
        return {
          ok: false,
          status: 400,
          code: 'INVALID_TIME',
          error: 'Preferred time must be a valid 24-hour HH:MM time.',
        };
      }
      const [hh, mm] = preferredTime.split(':').map(Number);
      const selectedMinutes = hh * 60 + mm;
      if (preferredDate === todayIso && selectedMinutes < currentMinutes - 1) {
        return {
          ok: false,
          status: 400,
          code: 'PAST_TIME',
          error: 'That time has already passed today in your selected timezone. Please pick an upcoming time or leave the time blank.',
        };
      }
    }
  } else if (preferredTime) {
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(preferredTime)) {
      return {
        ok: false,
        status: 400,
        code: 'INVALID_TIME',
        error: 'Preferred time must be a valid 24-hour HH:MM time.',
      };
    }
  }

  if (raw.consentAccepted !== true) {
    return {
      ok: false,
      status: 400,
      code: 'CONSENT_REQUIRED',
      error:
        'Please check the consent box confirming you are asking UNHEARD to contact you using the details you provided.',
    };
  }

  return {
    ok: true,
    data: {
      preferredMethod,
      callbackPhone,
      nameOrAlias,
      replyEmail,
      preferredDate,
      preferredTime,
      timeWindow,
      timezone,
      availabilityNote,
      message,
      consentAccepted: true,
      consentTimestamp: new Date().toISOString(),
    },
  };
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildOwnerNotificationEmail(params: {
  request: ValidatedContactRequest;
  requestId: string;
  submittedAt: string;
}): { subject: string; text: string; html: string } {
  const { request, requestId, submittedAt } = params;
  const methodLabel = METHOD_LABELS[request.preferredMethod];
  const windowLabel = WINDOW_LABELS[request.timeWindow];
  const subject = `UNHEARD Contact Request (${methodLabel}) · ${requestId.slice(0, 8)}`;

  const lines = [
    'You received a new Request a Conversation submission on UNHEARD.',
    '',
    `Request ID: ${requestId}`,
    `Submitted At (UTC): ${submittedAt}`,
    `Preferred Method: ${methodLabel}`,
    `Name / Alias: ${request.nameOrAlias || 'Not provided (optional)'}`,
    `Reply Email: ${request.replyEmail || 'Not provided'}`,
    `Callback Phone: ${
      request.preferredMethod === 'email'
        ? 'Not needed (Email-only request)'
        : request.callbackPhone || 'Not provided'
    }`,
    `Preferred Date (unconfirmed request): ${request.preferredDate || 'Flexible / not specified'}`,
    `Preferred Time Window (unconfirmed request): ${windowLabel}${
      request.preferredTime ? ` · Specific time: ${request.preferredTime}` : ''
    }`,
    `Timezone: ${request.timezone}`,
    ...(request.availabilityNote ? [`Additional Timing Note: ${request.availabilityNote}`] : []),
    '',
    'Visitor Message:',
    request.message || 'No written note included.',
    '',
    '---',
    `Consent confirmed at: ${request.consentTimestamp}`,
    'Reminder: Preferred time is a request only, not a confirmed appointment.',
  ];

  const text = lines.join('\n');

  const row = (label: string, value: string) =>
    `<tr><td style="padding:6px 10px;border-bottom:1px solid #e5e7eb;font-weight:600;color:#374151;vertical-align:top;width:210px;">${escapeHtml(
      label
    )}</td><td style="padding:6px 10px;border-bottom:1px solid #e5e7eb;color:#111827;white-space:pre-wrap;">${escapeHtml(
      value
    )}</td></tr>`;

  const html = `
    <div style="font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;max-width:640px;margin:0 auto;padding:20px;color:#111827;">
      <h2 style="margin:0 0 8px;font-size:18px;color:#1f1137;">New UNHEARD Conversation Request</h2>
      <p style="margin:0 0 16px;font-size:13px;color:#4b5563;">
        A visitor asked you to contact them using the details below. Preferred times are requests, not confirmed appointments.
      </p>
      <table style="width:100%;border-collapse:collapse;border:1px solid #e5e7eb;border-radius:8px;font-size:13px;">
        ${row('Request ID', requestId)}
        ${row('Submitted At (UTC)', submittedAt)}
        ${row('Preferred Method', methodLabel)}
        ${row('Name / Alias', request.nameOrAlias || 'Not provided (optional)')}
        ${row('Reply Email', request.replyEmail || 'Not provided')}
        ${row(
          'Callback Phone',
          request.preferredMethod === 'email'
            ? 'Not needed (Email-only request)'
            : request.callbackPhone || 'Not provided'
        )}
        ${row('Preferred Date', request.preferredDate || 'Flexible / not specified')}
        ${row(
          'Preferred Time Window',
          `${windowLabel}${request.preferredTime ? ` · ${request.preferredTime}` : ''}`
        )}
        ${row('Timezone', request.timezone)}
        ${request.availabilityNote ? row('Timing Note', request.availabilityNote) : ''}
        ${row('Visitor Message', request.message || 'No written note included.')}
        ${row('Consent Recorded', request.consentTimestamp)}
      </table>
    </div>
  `.trim();

  return { subject, text, html };
}

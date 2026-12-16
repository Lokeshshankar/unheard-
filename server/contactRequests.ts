import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import nodemailer from 'nodemailer';
import {
  DEFAULT_EXPECTED_RESPONSE_TIME,
  buildOwnerNotificationEmail,
  getTodayAndMinutesInTimezone,
  isValidEmailAddress,
  isValidIanaTimezone,
  isValidPhoneNumber,
  sanitizeMultiline,
  sanitizeSingleLine,
  validateContactRequestPayload,
  type PreferredContactMethod,
  type PreferredTimeWindow,
  type StoredContactRequest,
  type ValidatedContactRequest,
  type ValidationOutcome,
} from '../shared/contactValidation.ts';

export {
  DEFAULT_EXPECTED_RESPONSE_TIME,
  buildOwnerNotificationEmail,
  getTodayAndMinutesInTimezone,
  isValidEmailAddress,
  isValidIanaTimezone,
  isValidPhoneNumber,
  sanitizeMultiline,
  sanitizeSingleLine,
  validateContactRequestPayload,
  type PreferredContactMethod,
  type PreferredTimeWindow,
  type StoredContactRequest,
  type ValidatedContactRequest,
  type ValidationOutcome,
};

export interface ContactEmailDeliveryResult {
  provider: 'resend' | 'smtp' | 'custom';
  messageId?: string;
}

export type ContactEmailSenderFn = (params: {
  request: ValidatedContactRequest;
  requestId: string;
  submittedAt: string;
}) => Promise<ContactEmailDeliveryResult>;

export interface EmailProviderConfig {
  configured: boolean;
  provider: 'resend' | 'smtp' | 'none';
  ownerEmail: string;
  fromEmail: string;
  resendApiKey: string;
  smtpHost: string;
  smtpPort: number;
  smtpUser: string;
  smtpPass: string;
}

export function resolveEmailProviderConfig(): EmailProviderConfig {
  const ownerEmail = (process.env.OWNER_NOTIFICATION_EMAIL || '').trim();
  const fromEmail = (process.env.CONTACT_FROM_EMAIL || '').trim();
  const resendApiKey = (process.env.RESEND_API_KEY || '').trim();
  const smtpHost = (process.env.SMTP_HOST || '').trim();
  const smtpPort = Number(process.env.SMTP_PORT) || 465;
  const smtpUser = (process.env.SMTP_USER || '').trim();
  const smtpPass = (process.env.SMTP_PASS || '').trim();

  const hasValidOwner = isValidEmailAddress(ownerEmail);

  if (hasValidOwner && resendApiKey) {
    return {
      configured: true,
      provider: 'resend',
      ownerEmail,
      fromEmail: fromEmail || 'UNHEARD Listening <onboarding@resend.dev>',
      resendApiKey,
      smtpHost,
      smtpPort,
      smtpUser,
      smtpPass,
    };
  }

  if (hasValidOwner && smtpHost && smtpUser && smtpPass) {
    return {
      configured: true,
      provider: 'smtp',
      ownerEmail,
      fromEmail: fromEmail || smtpUser,
      resendApiKey,
      smtpHost,
      smtpPort,
      smtpUser,
      smtpPass,
    };
  }

  return {
    configured: false,
    provider: 'none',
    ownerEmail,
    fromEmail,
    resendApiKey,
    smtpHost,
    smtpPort,
    smtpUser,
    smtpPass,
  };
}

export function getExpectedResponseTime(): string {
  const raw = sanitizeSingleLine(process.env.EXPECTED_RESPONSE_TIME, 220);
  return raw || DEFAULT_EXPECTED_RESPONSE_TIME;
}

export function getContactRetentionDays(): number {
  const parsed = Number(process.env.CONTACT_RETENTION_DAYS);
  if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 90) {
    return Math.floor(parsed);
  }
  return 14;
}

export class EmailProviderNotConfiguredError extends Error {
  constructor() {
    super(
      'Automatic email delivery is not configured on the server yet. Please configure RESEND_API_KEY (or SMTP credentials) and OWNER_NOTIFICATION_EMAIL in server secrets.'
    );
    this.name = 'EmailProviderNotConfiguredError';
  }
}

export class EmailDeliveryError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'EmailDeliveryError';
  }
}

export async function sendContactRequestNotification(params: {
  request: ValidatedContactRequest;
  requestId: string;
  submittedAt: string;
}): Promise<ContactEmailDeliveryResult> {
  const cfg = resolveEmailProviderConfig();
  if (!cfg.configured) {
    throw new EmailProviderNotConfiguredError();
  }

  const emailContent = buildOwnerNotificationEmail(params);
  const replyTo =
    params.request.replyEmail && isValidEmailAddress(params.request.replyEmail)
      ? params.request.replyEmail.replace(/[\r\n]/g, '')
      : undefined;

  if (cfg.provider === 'resend') {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${cfg.resendApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: cfg.fromEmail,
        to: [cfg.ownerEmail],
        ...(replyTo ? { reply_to: replyTo } : {}),
        subject: emailContent.subject,
        text: emailContent.text,
        html: emailContent.html,
      }),
      signal: AbortSignal.timeout(15_000),
    });

    if (!res.ok) {
      let errDetail = '';
      try {
        const parsed = (await res.json()) as { message?: string };
        if (typeof parsed?.message === 'string') {
          errDetail = parsed.message.slice(0, 140);
        }
      } catch {
        errDetail = '';
      }
      throw new EmailDeliveryError(
        errDetail
          ? `Email provider rejected notification (${res.status}): ${errDetail}`
          : `Email provider returned status ${res.status} while sending owner notification.`
      );
    }

    const data = (await res.json()) as { id?: string };
    return { provider: 'resend', messageId: data.id };
  }

  // SMTP via nodemailer
  const transporter = nodemailer.createTransport({
    host: cfg.smtpHost,
    port: cfg.smtpPort,
    secure: cfg.smtpPort === 465,
    auth: {
      user: cfg.smtpUser,
      pass: cfg.smtpPass,
    },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 15_000,
  });

  try {
    const info = await transporter.sendMail({
      from: cfg.fromEmail,
      to: cfg.ownerEmail,
      ...(replyTo ? { replyTo } : {}),
      subject: emailContent.subject,
      text: emailContent.text,
      html: emailContent.html,
    });
    return { provider: 'smtp', messageId: info.messageId };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'SMTP delivery failed';
    throw new EmailDeliveryError(`Could not deliver email via SMTP: ${msg.slice(0, 140)}`);
  }
}

export class ContactRequestStore {
  private readonly filePath: string;
  private mutationQueue: Promise<unknown> = Promise.resolve();

  constructor(storeFilePath: string) {
    this.filePath = path.resolve(storeFilePath);
  }

  private runSerialized<T>(fn: () => Promise<T>): Promise<T> {
    const next = this.mutationQueue.then(fn, fn);
    this.mutationQueue = next.then(
      () => undefined,
      () => undefined
    );
    return next;
  }

  private readAndPruneSync(): { records: StoredContactRequest[]; prunedCount: number } {
    if (!fs.existsSync(this.filePath)) {
      return { records: [], prunedCount: 0 };
    }
    try {
      const raw = fs.readFileSync(this.filePath, 'utf8');
      if (!raw.trim()) return { records: [], prunedCount: 0 };
      const parsed = JSON.parse(raw) as unknown;
      if (!Array.isArray(parsed)) return { records: [], prunedCount: 0 };

      const nowMs = Date.now();
      const valid: StoredContactRequest[] = [];
      let prunedCount = 0;

      for (const item of parsed) {
        if (!item || typeof item !== 'object') continue;
        const rec = item as StoredContactRequest;
        const expMs = Date.parse(rec.expiresAt || '');
        if (!Number.isFinite(expMs) || expMs <= nowMs) {
          prunedCount += 1;
          continue;
        }
        valid.push(rec);
      }

      if (prunedCount > 0) {
        this.writeSync(valid);
      }
      return { records: valid, prunedCount };
    } catch {
      return { records: [], prunedCount: 0 };
    }
  }

  private writeSync(records: StoredContactRequest[]): void {
    const dir = path.dirname(this.filePath);
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    const tmpPath = `${this.filePath}.${crypto.randomBytes(6).toString('hex')}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(records, null, 2), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmpPath, this.filePath);
  }

  add(record: StoredContactRequest): Promise<void> {
    return this.runSerialized(async () => {
      const { records } = this.readAndPruneSync();
      records.push(record);
      this.writeSync(records);
    });
  }

  list(): Promise<StoredContactRequest[]> {
    return this.runSerialized(async () => {
      const { records } = this.readAndPruneSync();
      return [...records].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    });
  }

  deleteById(id: string): Promise<boolean> {
    return this.runSerialized(async () => {
      const { records } = this.readAndPruneSync();
      const filtered = records.filter((r) => r.id !== id);
      if (filtered.length === records.length) {
        return false;
      }
      this.writeSync(filtered);
      return true;
    });
  }

  deleteAll(): Promise<number> {
    return this.runSerialized(async () => {
      const { records } = this.readAndPruneSync();
      const count = records.length;
      if (fs.existsSync(this.filePath)) {
        this.writeSync([]);
      }
      return count;
    });
  }
}

function sha256Buffer(value: string): Buffer {
  return crypto.createHash('sha256').update(value, 'utf8').digest();
}

export class OwnerAuthManager {
  private readonly sessionSigningKey: Buffer;
  private readonly passcodeOverride?: string;
  private readonly tokenTtlMs = 2 * 60 * 60 * 1000;

  constructor(passcodeOverride?: string) {
    this.passcodeOverride = passcodeOverride;
    const envSigningSecret = (process.env.OWNER_SESSION_SECRET || '').trim();
    this.sessionSigningKey = envSigningSecret
      ? sha256Buffer(envSigningSecret)
      : crypto.randomBytes(32);
  }

  getConfiguredPasscode(): string {
    const raw =
      this.passcodeOverride !== undefined
        ? this.passcodeOverride
        : process.env.OWNER_ADMIN_PASSCODE || '';
    const trimmed = raw.trim();
    return trimmed.length >= 8 ? trimmed : '';
  }

  isConfigured(): boolean {
    return this.getConfiguredPasscode().length >= 8;
  }

  verifyPasscode(candidate: string): boolean {
    const configured = this.getConfiguredPasscode();
    if (!configured || typeof candidate !== 'string' || !candidate.trim()) {
      return false;
    }
    return crypto.timingSafeEqual(sha256Buffer(configured), sha256Buffer(candidate.trim()));
  }

  issueSessionToken(): { token: string; expiresAt: string } {
    const expMs = Date.now() + this.tokenTtlMs;
    const nonce = crypto.randomBytes(16).toString('hex');
    const payload = `${expMs}.${nonce}`;
    const sig = crypto.createHmac('sha256', this.sessionSigningKey).update(payload).digest('hex');
    return {
      token: `${payload}.${sig}`,
      expiresAt: new Date(expMs).toISOString(),
    };
  }

  verifyBearerHeader(authHeader: string | undefined): boolean {
    if (!this.isConfigured() || typeof authHeader !== 'string') return false;
    const match = authHeader.match(/^Bearer\s+(.+)$/i);
    if (!match?.[1]) return false;
    const token = match[1].trim();
    if (!token) return false;

    // Allow signed short-lived owner session tokens
    const parts = token.split('.');
    if (parts.length === 3) {
      const [expStr, nonce, sig] = parts;
      const expMs = Number(expStr);
      if (Number.isFinite(expMs) && expMs > Date.now() && /^[a-f0-9]{32}$/.test(nonce)) {
        const expectedSig = crypto
          .createHmac('sha256', this.sessionSigningKey)
          .update(`${expStr}.${nonce}`)
          .digest('hex');
        if (
          /^[a-f0-9]{64}$/.test(sig) &&
          crypto.timingSafeEqual(Buffer.from(sig, 'hex'), Buffer.from(expectedSig, 'hex'))
        ) {
          return true;
        }
      }
    }

    return false;
  }
}

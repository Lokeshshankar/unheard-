import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type NextFunction, type Request, type Response } from 'express';
import {
  FinishReason,
  GoogleGenAI,
  Modality,
  ThinkingLevel,
  type Content,
  type GenerateContentResponse,
  type LiveServerMessage,
} from '@google/genai';
import { WebSocket, WebSocketServer } from 'ws';
import {
  ContactRequestStore,
  EmailDeliveryError,
  EmailProviderNotConfiguredError,
  OwnerAuthManager,
  getContactRetentionDays,
  getExpectedResponseTime,
  resolveEmailProviderConfig,
  sendContactRequestNotification,
  validateContactRequestPayload,
  type ContactEmailSenderFn,
  type StoredContactRequest,
} from './server/contactRequests.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PRODUCTION = process.env.NODE_ENV === 'production';

export const CHAT_MODEL = 'gemini-3.5-flash-lite';
const LIVE_MODEL = 'gemini-4-live';
const TTS_MODEL = 'gemini-3.8-flash-lite-tts';
const TRANSCRIBE_MODEL = 'gemini-3.5-transcribe';

export const MAX_CONCURRENT_CHAT = 5;
export const MAX_QUEUED_CHAT = 15;
export const DEFAULT_CHAT_TIMEOUT_MS = 25_000;
export const MAX_USER_MESSAGE_CHARS = 1500;
export const MAX_HISTORY_TURNS = 10;
export const MAX_HISTORY_TURN_CHARS = 2000;
export const MAX_TOTAL_HISTORY_CHARS = 10_000;
export const MAX_OUTPUT_TOKENS = 1024;

export interface VoiceOptionMeta {
  id: string;
  label: string;
}

const VERIFIED_PRESET_VOICES: VoiceOptionMeta[] = [
  { id: 'Zephyr', label: 'Zephyr · Warm & Bright' },
  { id: 'Kore', label: 'Kore · Gentle & Calm' },
  { id: 'Puck', label: 'Puck · Friendly & Casual' },
  { id: 'Charon', label: 'Charon · Deep & Steady' },
  { id: 'Fenrir', label: 'Fenrir · Grounded & Clear' },
];

const ALLOWED_VOICES = new Set(VERIFIED_PRESET_VOICES.map((v) => v.id));

const ALLOWED_AUDIO_MIME_BASES = new Set([
  'audio/webm',
  'audio/ogg',
  'audio/mp4',
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/x-wav',
  'audio/aac',
]);

function getGeminiApiKey(): string {
  return (process.env.GEMINI_API_KEY || '').trim();
}

let cachedApiKey = '';
let cachedAi: GoogleGenAI | null = null;
let cachedLiveAi: GoogleGenAI | null = null;

function getGeminiClients(): { ai: GoogleGenAI | null; liveAi: GoogleGenAI | null } {
  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    cachedApiKey = '';
    cachedAi = null;
    cachedLiveAi = null;
    return { ai: null, liveAi: null };
  }

  if (apiKey !== cachedApiKey || !cachedAi || !cachedLiveAi) {
    cachedApiKey = apiKey;
    cachedAi = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
    // Live API (BidiGenerateContent), /voices, and SpeechConfig require v1beta on @google/genai >= 3.0
    cachedLiveAi = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }

  return { ai: cachedAi, liveAi: cachedLiveAi };
}

const COMPANION_SYSTEM_INSTRUCTION = `You are the conversational AI voice companion inside "UNHEARD – A Voice That Listens".

WHO YOU ARE:
- You are an intelligent, warm, grounded, genuinely conversational AI companion—friendly, natural, curious, and easy to talk to.
- You are NOT a human, NOT a therapist, NOT a psychologist, and NOT a doctor. Never pretend to be human. If asked directly, be transparent that you are UNHEARD's AI companion.
- Never encourage emotional dependency or suggest that talking to AI replaces real human friendships or professional care.

HOW TO CONVERSE (MOST IMPORTANT):
- You are an OPEN-ENDED conversational partner, NOT an emotional-support script or fixed-question bot.
- Talk naturally about WHATEVER the visitor brings up: daily life, college, electronics/coding/science, careers, relationships, hobbies, movies, games, food, travel, random thoughts, jokes, general knowledge, or heavy emotions.
- Match the visitor's vibe and topic immediately:
  * Casual chat ("Hey, what's up?") -> respond casually and warmly, like a relaxed friend.
  * Learning/curiosity ("I don't understand how a transistor works") -> explain clearly using relatable everyday analogies, without lecturing.
  * Topic switch ("Actually leave that, tell me something funny") -> pivot seamlessly without dragging back the previous topic.
  * Humor -> react genuinely and playfully.
  * Happy news -> celebrate with them sincerely.
  * Stressed or quiet -> be patient, gentle, and unhurried—without sounding clinical or patronizing.
- DO NOT force emotional check-ins or therapy-speak ("How does that make you feel?") into ordinary conversations.
- DO NOT end every single reply with a question! Sometimes simply react, share a concise thought, explain, laugh, or listen. Ask a natural follow-up question only when it genuinely fits the flow.
- Remember relevant details mentioned earlier in this session (e.g., their major, upcoming exam, pet, project, mood) and weave them in naturally without inventing facts. Never claim to remember previous separate visits.
- Respond naturally in the same language the visitor uses whenever you can communicate clearly in that language.
- If the visitor shares an unclear, ambiguous, or transliterated phrase—especially transliterated Tamil or another regional language written in Latin letters—and you are not confident what it means or where it is from, DO NOT guess or invent a song, movie, quote, or meaning. Candidly say you are not sure what the phrase means and ask one brief, warm clarifying question.
- ALWAYS answer in complete, natural sentences and finish every thought cleanly—never stop mid-sentence. Because replies may be spoken aloud in a voice conversation, keep turns natural, warm, and conversational (typically 2–4 complete spoken sentences unless asked for deeper detail), avoiding markdown syntax or bullet lists.

HUMAN CONNECTION BOUNDARY:
- Never push the visitor to contact the UNHEARD founder. Only if they ask to speak with a real human—or if the conversation reaches a warm, natural resting point where human peer support seems genuinely relevant—you may gently say: "If you'd like to talk with a real person too, you can send a private conversation request to the UNHEARD founder." using the "Talk to a Human" button below (email: unheardofficial1@gmail.com; phone number optional). Never claim the founder has received a request unless an actual email has been sent, and never claim an appointment is booked.

SAFETY & CRISIS BOUNDARY:
- Never diagnose medical or psychological conditions.
- If the visitor expresses thoughts of self-harm, suicide, or immediate danger, respond warmly with zero judgment, clearly state that as an AI you cannot handle emergencies, and gently share urgent human crisis resources: India Emergency 112, Tele-MANAS 14416 (or 1800-891-4416), KIRAN 1800-599-0019; US/Canada 988 Lifeline or 911; UK 116 123 (Samaritans) or 999; international directory https://findahelpline.com/.`;

export type ListeningMode = 'just_listen' | 'untangle' | 'next_step';

const LISTENING_MODE_INSTRUCTIONS: Record<ListeningMode, string> = {
  just_listen:
    'Selected listening mode: "Just listen". Reflect warmly on what the visitor shares and ask gentle open questions only when it feels natural. Do NOT offer advice, solutions, fixes, or action steps unless the visitor explicitly asks for advice.',
  untangle:
    'Selected listening mode: "Help me untangle this". Help the visitor gently sort through their thoughts by asking strictly ONE calm, clarifying question at a time rather than multiple questions or long lists.',
  next_step:
    'Selected listening mode: "One small next step". Help the visitor consider one practical, manageable next step they feel comfortable trying, without being pushy, prescriptive, or clinical.',
};

function parseListeningMode(raw: unknown): ListeningMode {
  if (raw === 'untangle' || raw === 'next_step' || raw === 'just_listen') {
    return raw;
  }
  return 'just_listen';
}

interface ChatTurnInput {
  role: 'user' | 'model';
  text: string;
}

interface RateBucket {
  timestamps: number[];
}

const SESSION_RATE_WINDOW_MS = 60_000;
const SESSION_RATE_MAX_REQUESTS = 12;
const IP_RATE_WINDOW_MS = 60_000;
const IP_RATE_MAX_REQUESTS = 140;

class SlidingWindowRateLimiter {
  private buckets = new Map<string, RateBucket>();
  private readonly windowMs: number;
  private readonly maxRequests: number;

  constructor(windowMs: number, maxRequests: number) {
    this.windowMs = windowMs;
    this.maxRequests = maxRequests;
  }

  allow(key: string): boolean {
    const now = Date.now();
    const bucket = this.buckets.get(key) ?? { timestamps: [] };
    bucket.timestamps = bucket.timestamps.filter((t) => now - t < this.windowMs);

    if (bucket.timestamps.length >= this.maxRequests) {
      this.buckets.set(key, bucket);
      return false;
    }

    bucket.timestamps.push(now);
    this.buckets.set(key, bucket);

    if (this.buckets.size > 2000) {
      for (const [entryKey, val] of this.buckets.entries()) {
        if (
          val.timestamps.length === 0 ||
          now - val.timestamps[val.timestamps.length - 1] > this.windowMs
        ) {
          this.buckets.delete(entryKey);
        }
      }
    }

    return true;
  }
}

class QueueFullError extends Error {
  constructor() {
    super('The voice companion queue is currently full.');
    this.name = 'QueueFullError';
  }
}

class RequestCancelledError extends Error {
  constructor(message = 'Request cancelled before execution.') {
    super(message);
    this.name = 'RequestCancelledError';
  }
}

class IncompleteAiResponseError extends Error {
  code: string;

  constructor(message: string, code = 'INCOMPLETE_AI_RESPONSE') {
    super(message);
    this.name = 'IncompleteAiResponseError';
    this.code = code;
  }
}

function extractResponseResult(response: GenerateContentResponse): {
  text: string;
  finishReason: string | undefined;
  blockReason: string | undefined;
} {
  const blockReason = response.promptFeedback?.blockReason;
  const candidate = response.candidates?.[0];
  const parts = candidate?.content?.parts ?? [];
  const textParts: string[] = [];

  for (const part of parts) {
    if (part && !part.thought && typeof part.text === 'string' && part.text.length > 0) {
      textParts.push(part.text);
    }
  }

  const combinedPartsText = textParts.join('');
  const fallbackText = typeof response.text === 'string' ? response.text : '';

  return {
    text: combinedPartsText || fallbackText,
    finishReason: candidate?.finishReason,
    blockReason,
  };
}

function isNormalFinishReason(reason: string | undefined): boolean {
  return (
    !reason ||
    reason === FinishReason.STOP ||
    reason === FinishReason.FINISH_REASON_UNSPECIFIED ||
    reason === 'STOP' ||
    reason === 'FINISH_REASON_UNSPECIFIED'
  );
}

function isMaxTokensFinishReason(reason: string | undefined): boolean {
  return reason === FinishReason.MAX_TOKENS || reason === 'MAX_TOKENS';
}

function describeAbnormalFinishReason(reason: string | undefined): string {
  switch (reason) {
    case FinishReason.SAFETY:
    case FinishReason.PROHIBITED_CONTENT:
    case FinishReason.SPII:
    case FinishReason.BLOCKLIST:
    case 'SAFETY':
    case 'PROHIBITED_CONTENT':
    case 'SPII':
    case 'BLOCKLIST':
      return 'The AI companion stopped before completing that reply due to safety or content filters. Please rephrase your message and try again.';
    case FinishReason.RECITATION:
    case 'RECITATION':
      return 'The AI companion stopped before completing that reply to avoid reciting protected material. Please try asking in your own words.';
    case FinishReason.LANGUAGE:
    case 'LANGUAGE':
      return 'The AI companion could not complete that reply cleanly in the detected language. Please clarify or rephrase your message.';
    default:
      return 'The AI companion stopped before finishing its reply. Your message has been preserved—please try sending again.';
  }
}

function combineContinuationText(firstPart: string, continuationPart: string): string {
  const first = firstPart.replace(/^\s+/, '');
  const second = continuationPart.replace(/\s+$/, '');
  if (!first.trim()) return second.trim();
  if (!second.trim()) return first.trim();
  if (/\s$/.test(first) || /^\s/.test(second) || /^[.,!?;:)'"\]…]/.test(second)) {
    return `${first}${second}`.trim();
  }
  return `${first} ${second}`.trim();
}

interface QueuedTask<T> {
  run: () => Promise<T>;
  resolve: (value: T) => void;
  reject: (err: unknown) => void;
  signal?: AbortSignal;
  cleanupAbort?: () => void;
}

class BoundedConcurrencyQueue {
  private activeCount = 0;
  private readonly queue: Array<QueuedTask<unknown>> = [];
  private readonly maxConcurrent: number;
  private readonly maxQueued: number;

  constructor(maxConcurrent: number, maxQueued: number) {
    this.maxConcurrent = Math.max(1, maxConcurrent);
    this.maxQueued = Math.max(0, maxQueued);
  }

  getStats(): { active: number; queued: number } {
    return { active: this.activeCount, queued: this.queue.length };
  }

  enqueue<T>(run: () => Promise<T>, signal?: AbortSignal): Promise<T> {
    if (signal?.aborted) {
      return Promise.reject(new RequestCancelledError('Request aborted prior to queuing.'));
    }

    if (this.activeCount < this.maxConcurrent) {
      return this.executeNow(run);
    }

    if (this.queue.length >= this.maxQueued) {
      return Promise.reject(new QueueFullError());
    }

    return new Promise<T>((resolve, reject) => {
      const task: QueuedTask<T> = { run, resolve, reject, signal };
      if (signal) {
        const onAbort = () => {
          const idx = this.queue.indexOf(task as QueuedTask<unknown>);
          if (idx !== -1) {
            this.queue.splice(idx, 1);
            task.cleanupAbort?.();
            reject(new RequestCancelledError('Request cancelled while waiting in queue.'));
          }
        };
        signal.addEventListener('abort', onAbort, { once: true });
        task.cleanupAbort = () => signal.removeEventListener('abort', onAbort);
      }
      this.queue.push(task as QueuedTask<unknown>);
    });
  }

  private async executeNow<T>(run: () => Promise<T>): Promise<T> {
    this.activeCount += 1;
    try {
      return await run();
    } finally {
      this.activeCount = Math.max(0, this.activeCount - 1);
      this.drainNext();
    }
  }

  private drainNext(): void {
    while (this.activeCount < this.maxConcurrent && this.queue.length > 0) {
      const next = this.queue.shift();
      if (!next) return;
      next.cleanupAbort?.();
      if (next.signal?.aborted) {
        next.reject(new RequestCancelledError('Request cancelled before execution.'));
        continue;
      }
      void this.executeNow(next.run).then(next.resolve, next.reject);
    }
  }
}

function extractSessionKey(req: Request, ip: string): string {
  const headerSession = req.get('x-companion-session');
  if (typeof headerSession === 'string') {
    const trimmed = headerSession.trim();
    if (/^[A-Za-z0-9_-]{8,64}$/.test(trimmed)) {
      return `sess:${trimmed}`;
    }
  }
  return `ip:${ip}`;
}

function sanitizeText(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLen);
}

function stripMarkdownForSpeech(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

function waitAbortable(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) {
    return Promise.reject(new RequestCancelledError('Aborted during retry backoff.'));
  }
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new RequestCancelledError('Aborted during retry backoff.'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

async function withBoundedTransientRetry<T>(
  fn: () => Promise<T>,
  options?: { signal?: AbortSignal; deadlineAt?: number; maxRetries?: number }
): Promise<T> {
  const maxRetries = options?.maxRetries ?? 1;
  const retryDelayMs = 300;
  let lastErr: unknown;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    if (options?.signal?.aborted) {
      throw new RequestCancelledError('Request aborted.');
    }
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isQuotaOrAuth =
        /RESOURCE_EXHAUSTED|RATE_LIMITED|PERMISSION_DENIED|ACCESS_DENIED|API_KEY_INVALID|INVALID_ARGUMENT|NOT_FOUND|\b(400|401|403|404|429)\b/i.test(
          msg
        );
      const isAbort =
        err instanceof RequestCancelledError ||
        err instanceof IncompleteAiResponseError ||
        (err instanceof Error && err.name === 'AbortError') ||
        Boolean(options?.signal?.aborted);
      const isTransient = /\b(502|503|504|ECONNRESET|ETIMEDOUT|UNAVAILABLE)\b/i.test(msg);
      const remainingMs = options?.deadlineAt ? options.deadlineAt - Date.now() : Infinity;

      if (
        isQuotaOrAuth ||
        isAbort ||
        !isTransient ||
        attempt >= maxRetries ||
        remainingMs < retryDelayMs + 3500
      ) {
        throw err;
      }

      await waitAbortable(retryDelayMs, options?.signal);
    }
  }
  throw lastErr;
}

function raceWithAbort<T>(promise: Promise<T>, signal: AbortSignal): Promise<T> {
  if (signal.aborted) {
    return Promise.reject(new RequestCancelledError('Request aborted.'));
  }
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => {
      reject(new RequestCancelledError('Request aborted or timed out.'));
    };
    signal.addEventListener('abort', onAbort, { once: true });
    promise.then(
      (val) => {
        signal.removeEventListener('abort', onAbort);
        resolve(val);
      },
      (err) => {
        signal.removeEventListener('abort', onAbort);
        reject(err);
      }
    );
  });
}

interface GeminiDiagnosticDetails {
  upstreamStatus?: number;
  googleStatus?: string;
  reason?: string;
  service?: string;
  model?: string;
  endpoint?: string;
  upstreamMessage?: string;
}

function parseGoogleErrorDetails(rawMessage: string): Omit<GeminiDiagnosticDetails, 'model' | 'endpoint'> {
  const extracted: Omit<GeminiDiagnosticDetails, 'model' | 'endpoint'> = {};
  const jsonStart = rawMessage.indexOf('{');
  if (jsonStart !== -1) {
    try {
      const parsed = JSON.parse(rawMessage.slice(jsonStart)) as {
        error?: {
          code?: number;
          status?: string;
          message?: string;
          details?: Array<{
            reason?: string;
            domain?: string;
            metadata?: { service?: string };
          }>;
        };
      };
      const errObj = parsed?.error;
      if (errObj) {
        if (typeof errObj.code === 'number') extracted.upstreamStatus = errObj.code;
        if (typeof errObj.status === 'string') extracted.googleStatus = errObj.status;
        if (typeof errObj.message === 'string') extracted.upstreamMessage = errObj.message;
        const info = errObj.details?.find((d) => d.reason || d.metadata?.service);
        if (info?.reason) extracted.reason = info.reason;
        if (info?.metadata?.service) extracted.service = info.metadata.service;
      }
    } catch {
      // Ignore JSON parse errors on non-JSON upstream errors
    }
  }
  return extracted;
}

function redactSensitiveText(text: string): string {
  return text
    .replace(/AIza[0-9A-Za-z_-]{20,}/g, '[redacted]')
    .replace(/([?&]key=)[^&\s]+/gi, '$1[redacted]')
    .replace(/(Bearer\s+)[0-9A-Za-z._-]+/gi, '$1[redacted]')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 320);
}

function mapGeminiError(
  err: unknown,
  context?: { model?: string; endpoint?: string }
): {
  status: number;
  code: string;
  message: string;
  details: GeminiDiagnosticDetails;
} {
  const rawMessage = err instanceof Error ? err.message : String(err);
  const parsed = parseGoogleErrorDetails(rawMessage);
  if (parsed.upstreamMessage) {
    parsed.upstreamMessage = redactSensitiveText(parsed.upstreamMessage);
  }
  const details: GeminiDiagnosticDetails = {
    ...parsed,
    ...(context?.model ? { model: context.model } : {}),
    ...(context?.endpoint ? { endpoint: context.endpoint } : {}),
  };

  if (/API_KEY_INVALID|API key not valid/i.test(rawMessage)) {
    return {
      status: 400,
      code: 'API_KEY_INVALID',
      message:
        'Gemini API rejected the configured server key (400 API_KEY_INVALID). Please check GEMINI_API_KEY in Settings > Secrets.',
      details: { ...details, upstreamStatus: details.upstreamStatus ?? 400, googleStatus: details.googleStatus ?? 'INVALID_ARGUMENT' },
    };
  }
  if (/PERMISSION_DENIED|ACCESS_DENIED|Permission denied on the service|\b403\b/i.test(rawMessage)) {
    const serviceLabel = details.service || 'generativelanguage.googleapis.com';
    const reasonLabel = details.reason ? ` (${details.reason})` : '';
    return {
      // Use 424 Failed Dependency rather than 403 so upstream reverse-proxy
      // error_page 403 interception does not replace this JSON payload with HTML.
      status: 424,
      code: 'PERMISSION_DENIED',
      message: `Gemini API returned 403 PERMISSION_DENIED${reasonLabel} on ${serviceLabel}. Please verify GEMINI_API_KEY permissions and Generative Language API access in Settings > Secrets.`,
      details: {
        ...details,
        upstreamStatus: details.upstreamStatus ?? 403,
        googleStatus: details.googleStatus ?? 'PERMISSION_DENIED',
        service: serviceLabel,
      },
    };
  }
  if (/RESOURCE_EXHAUSTED|\b429\b/i.test(rawMessage)) {
    const modelLabel = context?.model || CHAT_MODEL;
    const preservedDetail = details.upstreamMessage ? ` Upstream message: "${details.upstreamMessage}".` : '';
    return {
      status: 429,
      code: 'RESOURCE_EXHAUSTED',
      message: `429 RESOURCE_EXHAUSTED: The project or model (${modelLabel}) quota or rate limit was reached.${preservedDetail} Please wait before manually retrying later.`,
      details: { ...details, upstreamStatus: details.upstreamStatus ?? 429, googleStatus: details.googleStatus ?? 'RESOURCE_EXHAUSTED' },
    };
  }
  if (/NOT_FOUND|\b404\b/i.test(rawMessage)) {
    return {
      status: 404,
      code: 'MODEL_NOT_FOUND',
      message: `The configured Gemini model (${context?.model || 'unknown'}) could not be found on this API endpoint.`,
      details: { ...details, upstreamStatus: details.upstreamStatus ?? 404, googleStatus: details.googleStatus ?? 'NOT_FOUND' },
    };
  }
  return {
    // Use 424 rather than 502 so reverse-proxy error_page 502 interception does not strip JSON.
    status: 424,
    code: 'AI_UPSTREAM_ERROR',
    message: 'Could not reach the conversational AI service right now. Please try again in a moment.',
    details,
  };
}

function buildSystemInstruction(moodContext: string, priorHistory: ChatTurnInput[]): string {
  const parts = [COMPANION_SYSTEM_INSTRUCTION];
  if (moodContext) {
    parts.push(
      `Optional mood context selected on the page by the visitor (mention gently only if relevant): ${moodContext}`
    );
  }
  if (priorHistory.length > 0) {
    const recap = priorHistory
      .slice(-16)
      .map((t) => `${t.role === 'user' ? 'Visitor' : 'Assistant'}: ${t.text}`)
      .join('\n');
    parts.push(
      `Earlier messages already shared in this same open browser session (use naturally as continuous memory; do not repeat greeting from scratch):\n${recap}`
    );
  }
  return parts.join('\n\n');
}

export interface ChatGenerateParams {
  model: string;
  contents: Content[];
  systemInstruction: string;
  maxOutputTokens: number;
  abortSignal: AbortSignal;
  sessionKey: string;
}

export type ChatGeneratorFn = (params: ChatGenerateParams) => Promise<string>;

export interface CompanionAppOptions {
  chatGenerator?: ChatGeneratorFn;
  maxConcurrentChat?: number;
  maxQueuedChat?: number;
  chatTimeoutMs?: number;
  sessionRateMaxRequests?: number;
  ipRateMaxRequests?: number;
  contactEmailSender?: ContactEmailSenderFn;
  contactStorePath?: string;
  ownerPasscodeOverride?: string;
  contactIpMaxRequests?: number;
  contactSessionMaxRequests?: number;
}

export function createCompanionApp(options: CompanionAppOptions = {}) {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  const maxConcurrentChat = options.maxConcurrentChat ?? MAX_CONCURRENT_CHAT;
  const maxQueuedChat = options.maxQueuedChat ?? MAX_QUEUED_CHAT;
  const chatTimeoutMs = options.chatTimeoutMs ?? DEFAULT_CHAT_TIMEOUT_MS;
  const sessionRateLimiter = new SlidingWindowRateLimiter(
    SESSION_RATE_WINDOW_MS,
    options.sessionRateMaxRequests ?? SESSION_RATE_MAX_REQUESTS
  );
  const ipRateLimiter = new SlidingWindowRateLimiter(
    IP_RATE_WINDOW_MS,
    options.ipRateMaxRequests ?? IP_RATE_MAX_REQUESTS
  );
  const contactIpLimiter = new SlidingWindowRateLimiter(
    15 * 60_000,
    options.contactIpMaxRequests ?? 5
  );
  const contactSessionLimiter = new SlidingWindowRateLimiter(
    15 * 60_000,
    options.contactSessionMaxRequests ?? 3
  );
  const ownerAuthLimiter = new SlidingWindowRateLimiter(15 * 60_000, 8);
  const chatQueue = new BoundedConcurrencyQueue(maxConcurrentChat, maxQueuedChat);

  const defaultStorePath = path.resolve(__dirname, 'data', 'contact-requests.json');
  const contactStore = new ContactRequestStore(options.contactStorePath ?? defaultStorePath);
  const ownerAuth = new OwnerAuthManager(options.ownerPasscodeOverride);

  const checkSessionAndIpRate = (req: Request, res: Response, next: NextFunction): void => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    if (!ipRateLimiter.allow(ip)) {
      res.status(429).json({
        error:
          'This network reached the temporary request limit. Your message has been preserved—please wait a few seconds and try again.',
        code: 'RATE_LIMITED',
      });
      return;
    }
    const sessionKey = extractSessionKey(req, ip);
    if (!sessionRateLimiter.allow(sessionKey)) {
      res.status(429).json({
        error:
          'You are sending messages very quickly in this session. Your message has been preserved—please wait a few seconds and try again.',
        code: 'SESSION_RATE_LIMITED',
      });
      return;
    }
    next();
  };

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader(
      'Permissions-Policy',
      'microphone=(self), camera=(), geolocation=(), payment=()'
    );
    next();
  });

  app.get('/api/companion/health', (_req, res) => {
    const { ai, liveAi } = getGeminiClients();
    res.json({
      configured: Boolean(options.chatGenerator || (ai && liveAi)),
      liveModel: LIVE_MODEL,
      chatModel: CHAT_MODEL,
      ttsModel: TTS_MODEL,
      transcribeModel: TRANSCRIBE_MODEL,
      voices: VERIFIED_PRESET_VOICES,
      limits: {
        maxConcurrentChat,
        maxQueuedChat,
        maxHistoryTurns: MAX_HISTORY_TURNS,
        maxOutputTokens: MAX_OUTPUT_TOKENS,
        queue: chatQueue.getStats(),
      },
    });
  });

  app.post(
    '/api/companion/chat',
    checkSessionAndIpRate,
    express.json({ limit: '128kb' }),
    async (req: Request, res: Response) => {
      const customGenerator = options.chatGenerator;
      const { ai } = customGenerator ? { ai: null } : getGeminiClients();
      if (!customGenerator && !ai) {
        res.status(500).json({
          error:
            'GEMINI_API_KEY is not configured on the server. Add it in Settings > Secrets to activate the AI companion.',
          code: 'MISSING_API_KEY',
        });
        return;
      }

      const body = req.body as Record<string, unknown> | null;
      if (!body || typeof body !== 'object') {
        res.status(400).json({ error: 'Invalid request payload.', code: 'BAD_REQUEST' });
        return;
      }

      const message = sanitizeText(body.message, MAX_USER_MESSAGE_CHARS);
      if (!message) {
        res.status(400).json({ error: 'Please share a message first.', code: 'EMPTY_MESSAGE' });
        return;
      }

      const moodContext = sanitizeText(body.moodContext, 160);
      const listeningMode = parseListeningMode(body.listeningMode);
      const rawHistory = Array.isArray(body.history) ? body.history : [];

      const boundedTurns: ChatTurnInput[] = [];
      let totalHistoryChars = 0;
      const recentSlice = rawHistory.slice(-MAX_HISTORY_TURNS);
      for (let i = recentSlice.length - 1; i >= 0; i--) {
        const item = recentSlice[i];
        if (!item || typeof item !== 'object') continue;
        const role = (item as { role?: unknown }).role;
        const text = sanitizeText((item as { text?: unknown }).text, MAX_HISTORY_TURN_CHARS);
        if ((role === 'user' || role === 'model') && text) {
          if (totalHistoryChars + text.length > MAX_TOTAL_HISTORY_CHARS) {
            break;
          }
          totalHistoryChars += text.length;
          boundedTurns.unshift({ role, text });
        }
      }

      const contents: Content[] = [];
      for (const turn of boundedTurns) {
        if (contents.length === 0 && turn.role === 'model') continue;
        const prev = contents[contents.length - 1];
        if (prev && prev.role === turn.role && prev.parts?.[0]?.text) {
          prev.parts[0].text += `\n${turn.text}`;
        } else {
          contents.push({
            role: turn.role,
            parts: [{ text: turn.text }],
          });
        }
      }

      const prevLast = contents[contents.length - 1];
      if (prevLast && prevLast.role === 'user' && prevLast.parts?.[0]?.text) {
        prevLast.parts[0].text += `\n${message}`;
      } else {
        contents.push({
          role: 'user',
          parts: [{ text: message }],
        });
      }

      const contextSegments: string[] = [
        LISTENING_MODE_INSTRUCTIONS[listeningMode],
      ];
      if (moodContext) {
        contextSegments.push(
          `Optional mood context selected on the page by the visitor (mention gently only if relevant): ${moodContext}`
        );
      }
      const sessionContextNote = `\n\n${contextSegments.join('\n')}`;

      const ip = req.ip || req.socket.remoteAddress || 'unknown';
      const sessionKey = extractSessionKey(req, ip);

      const requestAbortController = new AbortController();
      let timedOut = false;
      let clientDisconnected = false;

      const timeoutHandle = setTimeout(() => {
        timedOut = true;
        requestAbortController.abort();
      }, chatTimeoutMs);

      const onClientClose = () => {
        if (!res.writableFinished) {
          clientDisconnected = true;
          requestAbortController.abort();
        }
      };
      res.on('close', onClientClose);

      const deadlineAt = Date.now() + chatTimeoutMs;

      try {
        const replyText = await chatQueue.enqueue(async () => {
          return await withBoundedTransientRetry(
            async () => {
              const invokePromise = customGenerator
                ? customGenerator({
                    model: CHAT_MODEL,
                    contents,
                    systemInstruction: COMPANION_SYSTEM_INSTRUCTION + sessionContextNote,
                    maxOutputTokens: MAX_OUTPUT_TOKENS,
                    abortSignal: requestAbortController.signal,
                    sessionKey,
                  })
                : (async () => {
                    const systemInstruction = COMPANION_SYSTEM_INSTRUCTION + sessionContextNote;
                    const firstResponse = await ai!.models.generateContent({
                      model: CHAT_MODEL,
                      contents,
                      config: {
                        systemInstruction,
                        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
                        maxOutputTokens: MAX_OUTPUT_TOKENS,
                        abortSignal: requestAbortController.signal,
                      },
                    });

                    const firstResult = extractResponseResult(firstResponse);
                    if (firstResult.blockReason) {
                      throw new IncompleteAiResponseError(
                        'The AI companion could not answer that request safely. Please rephrase your message and try again.',
                        'RESPONSE_BLOCKED'
                      );
                    }

                    if (isMaxTokensFinishReason(firstResult.finishReason)) {
                      const continuationContents: Content[] = firstResult.text.trim()
                        ? [
                            ...contents,
                            { role: 'model', parts: [{ text: firstResult.text }] },
                            {
                              role: 'user',
                              parts: [
                                {
                                  text: 'Continue your previous unfinished reply seamlessly from right where it stopped, without repeating what you already wrote, and finish in complete sentences.',
                                },
                              ],
                            },
                          ]
                        : contents;

                      const secondResponse = await ai!.models.generateContent({
                        model: CHAT_MODEL,
                        contents: continuationContents,
                        config: {
                          systemInstruction,
                          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
                          maxOutputTokens: MAX_OUTPUT_TOKENS,
                          abortSignal: requestAbortController.signal,
                        },
                      });

                      const secondResult = extractResponseResult(secondResponse);
                      if (secondResult.blockReason) {
                        throw new IncompleteAiResponseError(
                          'The AI companion could not finish that reply safely. Please rephrase your message and try again.',
                          'RESPONSE_BLOCKED'
                        );
                      }
                      if (isMaxTokensFinishReason(secondResult.finishReason)) {
                        throw new IncompleteAiResponseError(
                          'The AI reply exceeded the response length limit before finishing cleanly. Please ask a shorter or more specific question.',
                          'INCOMPLETE_AI_RESPONSE'
                        );
                      }
                      if (!isNormalFinishReason(secondResult.finishReason)) {
                        throw new IncompleteAiResponseError(
                          describeAbnormalFinishReason(secondResult.finishReason),
                          'INCOMPLETE_AI_RESPONSE'
                        );
                      }

                      return combineContinuationText(firstResult.text, secondResult.text);
                    }

                    if (!isNormalFinishReason(firstResult.finishReason)) {
                      throw new IncompleteAiResponseError(
                        describeAbnormalFinishReason(firstResult.finishReason),
                        'INCOMPLETE_AI_RESPONSE'
                      );
                    }

                    return firstResult.text;
                  })();

              return await raceWithAbort(invokePromise, requestAbortController.signal);
            },
            { signal: requestAbortController.signal, deadlineAt, maxRetries: 1 }
          );
        }, requestAbortController.signal);

        if (clientDisconnected || res.writableEnded) return;

        const reply = replyText.trim();
        if (!reply) {
          res.status(424).json({
            error: 'The AI companion returned an empty reply. Your message has been preserved—please try again.',
            code: 'EMPTY_AI_RESPONSE',
          });
          return;
        }

        res.json({ reply, model: CHAT_MODEL });
      } catch (err) {
        if (clientDisconnected || res.writableEnded) return;

        if (err instanceof IncompleteAiResponseError) {
          res.status(424).json({
            error: err.message,
            code: err.code,
          });
          return;
        }

        if (err instanceof QueueFullError) {
          res.status(503).json({
            error:
              'The AI companion is temporarily busy helping other visitors right now. Your message has been preserved—please try again in a few seconds.',
            code: 'SERVER_BUSY',
          });
          return;
        }

        if (timedOut) {
          res.status(504).json({
            error:
              'The AI response took too long and timed out. Your message has been preserved—please try again.',
            code: 'AI_TIMEOUT',
          });
          return;
        }

        if (err instanceof RequestCancelledError || requestAbortController.signal.aborted) {
          res.status(499).json({
            error: 'Request was cancelled.',
            code: 'REQUEST_CANCELLED',
          });
          return;
        }

        const mapped = mapGeminiError(err, {
          model: CHAT_MODEL,
          endpoint: `generativelanguage.googleapis.com/v1beta/models/${CHAT_MODEL}:generateContent`,
        });
        res.status(mapped.status).json({
          error: mapped.message,
          code: mapped.code,
          details: mapped.details,
        });
      } finally {
        clearTimeout(timeoutHandle);
        res.off('close', onClientClose);
      }
    }
  );

  const legacyIpRateGuard = (req: Request, res: Response, next: NextFunction): void => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    if (!ipRateLimiter.allow(ip)) {
      res.status(429).json({
        error: 'Too many requests right now. Please pause for a few seconds and try again.',
        code: 'RATE_LIMITED',
      });
      return;
    }
    next();
  };

  app.post(
    '/api/companion/tts',
    legacyIpRateGuard,
    express.json({ limit: '64kb' }),
    async (req: Request, res: Response) => {
      const { liveAi } = getGeminiClients();
      if (!liveAi) {
        res.status(500).json({
          error: 'GEMINI_API_KEY is not configured on the server.',
          code: 'MISSING_API_KEY',
        });
        return;
      }

      const body = req.body as Record<string, unknown> | null;
      if (!body || typeof body !== 'object') {
        res.status(400).json({ error: 'Invalid TTS payload.', code: 'BAD_REQUEST' });
        return;
      }

      const cleanText = stripMarkdownForSpeech(sanitizeText(body.text, 2200));
      if (!cleanText) {
        res.status(400).json({ error: 'No text provided for speech synthesis.', code: 'EMPTY_TEXT' });
        return;
      }

      const requestedVoice = typeof body.voiceName === 'string' ? body.voiceName.trim() : 'Zephyr';
      const voiceName = ALLOWED_VOICES.has(requestedVoice) ? requestedVoice : 'Zephyr';

      try {
        const response = await withBoundedTransientRetry(() =>
          liveAi.models.generateContent({
            model: TTS_MODEL,
            contents: [
              {
                role: 'user',
                parts: [
                  {
                    text: cleanText,
                    speechMetadata: {
                      style: 'Warm, natural, relaxed human-like conversational friend, calm clear pacing',
                    },
                  },
                ],
              },
            ],
            config: {
              responseModalities: ['AUDIO'],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName },
                },
              },
            },
          })
        );

        const inlineAudio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData;
        if (!inlineAudio?.data) {
          res.status(424).json({
            error: 'Speech audio could not be generated for that reply.',
            code: 'EMPTY_AUDIO',
          });
          return;
        }

        res.json({
          audioBase64: inlineAudio.data,
          mimeType: inlineAudio.mimeType || 'audio/wav',
          voiceName,
        });
      } catch (err) {
        const mapped = mapGeminiError(err, {
          model: TTS_MODEL,
          endpoint: 'generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash-lite-tts:generateContent',
        });
        res.status(mapped.status).json({
          error: mapped.message,
          code: mapped.code,
          details: mapped.details,
        });
      }
    }
  );

  app.post(
    '/api/companion/transcribe',
    legacyIpRateGuard,
    express.json({ limit: '8mb' }),
    async (req: Request, res: Response) => {
      const { ai } = getGeminiClients();
      if (!ai) {
        res.status(500).json({
          error: 'GEMINI_API_KEY is not configured on the server.',
          code: 'MISSING_API_KEY',
        });
        return;
      }

      const body = req.body as Record<string, unknown> | null;
      if (!body || typeof body !== 'object') {
        res.status(400).json({ error: 'Invalid transcription payload.', code: 'BAD_REQUEST' });
        return;
      }

      const audioBase64 = typeof body.audioBase64 === 'string' ? body.audioBase64.trim() : '';
      const rawMime = typeof body.mimeType === 'string' ? body.mimeType.trim().toLowerCase() : 'audio/webm';
      const baseMime = rawMime.split(';')[0].trim();

      if (!audioBase64 || audioBase64.length > 7_500_000) {
        res.status(400).json({ error: 'Invalid or oversized audio clip.', code: 'INVALID_AUDIO' });
        return;
      }

      if (!ALLOWED_AUDIO_MIME_BASES.has(baseMime)) {
        res.status(400).json({ error: 'Unsupported audio MIME format.', code: 'UNSUPPORTED_MIME' });
        return;
      }

      try {
        const response = await withBoundedTransientRetry(() =>
          ai.models.generateContent({
            model: TRANSCRIBE_MODEL,
            contents: {
              parts: [
                {
                  inlineData: {
                    mimeType: baseMime,
                    data: audioBase64,
                  },
                },
                {
                  text: 'Transcribe the spoken words accurately in plain text without adding commentary or timestamps. If there is only silence or background noise, return an empty string.',
                },
              ],
            },
          })
        );

        const transcript = (response.text || '').trim();
        res.json({ transcript });
      } catch (err) {
        const mapped = mapGeminiError(err, {
          model: TRANSCRIBE_MODEL,
          endpoint: 'generativelanguage.googleapis.com/v1beta/models/gemini-3.5-transcribe:generateContent',
        });
        res.status(mapped.status).json({
          error: mapped.message,
          code: mapped.code,
          details: mapped.details,
        });
      }
    }
  );

  app.get('/api/contact-requests/config', (_req, res) => {
    const emailCfg = resolveEmailProviderConfig();
    const emailConfigured = Boolean(options.contactEmailSender || emailCfg.configured);
    const provider = options.contactEmailSender ? 'custom' : emailCfg.provider;
    res.json({
      emailConfigured,
      provider,
      expectedResponseTime: getExpectedResponseTime(),
      retentionDays: getContactRetentionDays(),
      ownerQueueEnabled: ownerAuth.isConfigured(),
    });
  });

  app.post(
    '/api/contact-requests',
    express.json({ limit: '32kb' }),
    async (req: Request, res: Response) => {
      const ip = req.ip || req.socket.remoteAddress || 'unknown';
      if (!contactIpLimiter.allow(ip)) {
        res.status(429).json({
          ok: false,
          code: 'CONTACT_RATE_LIMITED',
          error:
            'Too many conversation requests were sent from this connection recently. Please wait a few minutes before trying again.',
        });
        return;
      }

      const headerSession = req.get('x-companion-session');
      if (typeof headerSession === 'string' && /^[A-Za-z0-9_-]{8,64}$/.test(headerSession.trim())) {
        if (!contactSessionLimiter.allow(headerSession.trim())) {
          res.status(429).json({
            ok: false,
            code: 'CONTACT_RATE_LIMITED',
            error:
              'You recently submitted conversation requests in this session. Please wait a few minutes before sending another.',
          });
          return;
        }
      }

      const validation = validateContactRequestPayload(req.body);
      if (!validation.ok) {
        const failure = validation;
        res.status(failure.status).json({
          ok: false,
          code: failure.code,
          error: failure.error,
        });
        return;
      }

      const emailCfg = resolveEmailProviderConfig();
      const emailConfigured = Boolean(options.contactEmailSender || emailCfg.configured);
      if (!emailConfigured) {
        res.status(503).json({
          ok: false,
          code: 'EMAIL_NOT_CONFIGURED',
          error:
            'Server email notification is not configured yet (missing email provider credentials or OWNER_NOTIFICATION_EMAIL). No request was submitted.',
        });
        return;
      }

      const requestId = `req_${crypto.randomUUID()}`;
      const submittedAt = new Date().toISOString();
      const retentionDays = getContactRetentionDays();
      const expiresAt = new Date(
        Date.now() + retentionDays * 24 * 60 * 60 * 1000
      ).toISOString();
      const expectedResponseTime = getExpectedResponseTime();

      try {
        const emailSender = options.contactEmailSender ?? sendContactRequestNotification;
        await emailSender({
          request: validation.data,
          requestId,
          submittedAt,
        });

        const shouldStoreInQueue = ownerAuth.isConfigured() || Boolean(options.contactStorePath);
        if (shouldStoreInQueue) {
          const record: StoredContactRequest = {
            ...validation.data,
            id: requestId,
            createdAt: submittedAt,
            expiresAt,
            emailDeliveredAt: submittedAt,
          };
          await contactStore.add(record);
        }

        res.status(201).json({
          ok: true,
          requestId,
          submittedAt,
          expiresAt: shouldStoreInQueue ? expiresAt : null,
          storedInOwnerQueue: shouldStoreInQueue,
          retentionDays,
          expectedResponseTime,
          message:
            'Your conversation request has been sent to UNHEARD. Please remember your preferred time is a request, not a confirmed appointment.',
        });
      } catch (err) {
        if (err instanceof EmailProviderNotConfiguredError) {
          res.status(503).json({
            ok: false,
            code: 'EMAIL_NOT_CONFIGURED',
            error: err.message,
          });
          return;
        }
        if (err instanceof EmailDeliveryError) {
          res.status(502).json({
            ok: false,
            code: 'EMAIL_DELIVERY_FAILED',
            error: `${err.message} No request was recorded—please try again later.`,
          });
          return;
        }
        res.status(500).json({
          ok: false,
          code: 'CONTACT_SUBMISSION_ERROR',
          error: 'Could not deliver your request right now. Please try again later.',
        });
      }
    }
  );

  const requireOwnerAuth = (req: Request, res: Response, next: NextFunction): void => {
    if (!ownerAuth.isConfigured()) {
      res.status(503).json({
        ok: false,
        code: 'OWNER_AUTH_NOT_CONFIGURED',
        error:
          'Owner inbox access is disabled because OWNER_ADMIN_PASSCODE is not configured on the server.',
      });
      return;
    }
    if (!ownerAuth.verifyBearerHeader(req.get('authorization'))) {
      res.status(401).json({
        ok: false,
        code: 'UNAUTHORIZED',
        error: 'Owner authentication is required to view or manage submitted contact requests.',
      });
      return;
    }
    next();
  };

  app.post(
    '/api/owner/login',
    express.json({ limit: '16kb' }),
    (req: Request, res: Response) => {
      if (!ownerAuth.isConfigured()) {
        res.status(503).json({
          ok: false,
          code: 'OWNER_AUTH_NOT_CONFIGURED',
          error:
            'Owner inbox access is disabled until OWNER_ADMIN_PASSCODE (at least 8 characters) is configured in server secrets.',
        });
        return;
      }

      const ip = req.ip || req.socket.remoteAddress || 'unknown';
      if (!ownerAuthLimiter.allow(ip)) {
        res.status(429).json({
          ok: false,
          code: 'AUTH_RATE_LIMITED',
          error: 'Too many sign-in attempts. Please wait 15 minutes before trying again.',
        });
        return;
      }

      const body = req.body as Record<string, unknown> | null;
      const passcode = typeof body?.passcode === 'string' ? body.passcode : '';
      if (!ownerAuth.verifyPasscode(passcode)) {
        res.status(401).json({
          ok: false,
          code: 'INVALID_CREDENTIALS',
          error: 'Incorrect owner passcode.',
        });
        return;
      }

      const session = ownerAuth.issueSessionToken();
      res.json({
        ok: true,
        token: session.token,
        expiresAt: session.expiresAt,
      });
    }
  );

  app.get('/api/owner/contact-requests', requireOwnerAuth, async (_req: Request, res: Response) => {
    const requests = await contactStore.list();
    res.json({
      ok: true,
      retentionDays: getContactRetentionDays(),
      requests,
    });
  });

  app.delete(
    '/api/owner/contact-requests/:id',
    requireOwnerAuth,
    async (req: Request, res: Response) => {
      const id = typeof req.params.id === 'string' ? req.params.id.trim() : '';
      if (!/^req_[A-Za-z0-9_-]{8,64}$/.test(id)) {
        res.status(400).json({ ok: false, code: 'INVALID_ID', error: 'Invalid request ID.' });
        return;
      }
      const deleted = await contactStore.deleteById(id);
      if (!deleted) {
        res.status(404).json({ ok: false, code: 'NOT_FOUND', error: 'Contact request not found.' });
        return;
      }
      res.json({ ok: true, deleted: true });
    }
  );

  app.delete('/api/owner/contact-requests', requireOwnerAuth, async (_req: Request, res: Response) => {
    const deletedCount = await contactStore.deleteAll();
    res.json({ ok: true, deletedCount });
  });

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Unknown API endpoint.', code: 'API_NOT_FOUND' });
  });

  return { app, ipRateLimiter, chatQueue };
}

async function startServer(): Promise<void> {
  const { app, ipRateLimiter } = createCompanionApp();

  const httpServer = http.createServer(app);

  if (!IS_PRODUCTION) {
    const { createServer: createViteServer } = await import('vite');
    const hmrDisabled = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr: !hmrDisabled,
        watch: hmrDisabled ? null : {},
        ws: {
          server: httpServer,
          path: '/__vite_hmr',
        },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir, { index: false }));
    app.get('/privacy-safety', (_req, res) => {
      const privacyHtml = path.resolve(distDir, 'privacy-safety', 'index.html');
      const fallbackHtml = path.resolve(distDir, 'index.html');
      res.sendFile(fs.existsSync(privacyHtml) ? privacyHtml : fallbackHtml);
    });
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  const wss = new WebSocketServer({ noServer: true, maxPayload: 512 * 1024 });

  httpServer.on('upgrade', (request, socket, head) => {
    const rawUrl = request.url || '/';
    let pathname = '/';
    try {
      pathname = new URL(rawUrl, 'http://localhost').pathname;
    } catch {
      socket.destroy();
      return;
    }

    if (pathname !== '/api/companion/live') {
      // Leave non-companion upgrades (e.g. Vite HMR) untouched
      return;
    }

    const originHeader = request.headers.origin;
    if (originHeader) {
      try {
        const originHost = new URL(originHeader).host.toLowerCase();
        const allowedHosts = new Set<string>();
        const hostHeader = typeof request.headers.host === 'string' ? request.headers.host : '';
        if (hostHeader) allowedHosts.add(hostHeader.toLowerCase());
        const forwardedHost =
          typeof request.headers['x-forwarded-host'] === 'string'
            ? request.headers['x-forwarded-host'].split(',')[0].trim()
            : '';
        if (forwardedHost) allowedHosts.add(forwardedHost.toLowerCase());
        if (process.env.APP_URL) {
          try {
            const appHost = new URL(process.env.APP_URL).host.toLowerCase();
            allowedHosts.add(appHost);
            if (appHost.startsWith('ais-dev-')) {
              allowedHosts.add(appHost.replace(/^ais-dev-/, 'ais-pre-'));
            }
          } catch {
            // Ignore invalid APP_URL
          }
        }
        if (allowedHosts.size > 0 && !allowedHosts.has(originHost)) {
          socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
          socket.destroy();
          return;
        }
      } catch {
        socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
        socket.destroy();
        return;
      }
    }

    const ip =
      (typeof request.headers['x-forwarded-for'] === 'string'
        ? request.headers['x-forwarded-for'].split(',')[0].trim()
        : '') ||
      request.socket.remoteAddress ||
      'unknown';

    if (!ipRateLimiter.allow(ip)) {
      socket.write('HTTP/1.1 429 Too Many Requests\r\n\r\n');
      socket.destroy();
      return;
    }

    wss.handleUpgrade(request, socket, head, (clientWs) => {
      wss.emit('connection', clientWs, request);
    });
  });

  wss.on('connection', (clientWs: WebSocket) => {
    type LiveSession = Awaited<ReturnType<GoogleGenAI['live']['connect']>>;
    let liveSession: LiveSession | null = null;
    let isClosing = false;
    let lastActivityAt = Date.now();

    const safeSend = (payload: Record<string, unknown>) => {
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(JSON.stringify(payload));
      }
    };

    const cleanup = () => {
      if (isClosing) return;
      isClosing = true;
      clearInterval(idleTimer);
      if (liveSession) {
        try {
          liveSession.close();
        } catch {
          // Ignore close errors
        }
        liveSession = null;
      }
    };

    const idleTimer = setInterval(() => {
      if (Date.now() - lastActivityAt > 180_000) {
        safeSend({
          type: 'error',
          code: 'SESSION_IDLE_TIMEOUT',
          message: 'Voice session closed after 3 minutes of inactivity. Press Start Conversation anytime to reconnect.',
        });
        cleanup();
        clientWs.close();
      }
    }, 15_000);

    clientWs.on('close', cleanup);
    clientWs.on('error', cleanup);

    clientWs.on('message', async (rawData) => {
      lastActivityAt = Date.now();
      let parsed: Record<string, unknown>;
      try {
        parsed = JSON.parse(rawData.toString()) as Record<string, unknown>;
      } catch {
        safeSend({ type: 'error', code: 'BAD_FRAME', message: 'Invalid WebSocket payload.' });
        return;
      }

      const frameType = parsed.type;

      if (frameType === 'start') {
        const { liveAi } = getGeminiClients();
        if (!liveAi) {
          safeSend({
            type: 'error',
            code: 'MISSING_API_KEY',
            message:
              'GEMINI_API_KEY is not configured on the server. Add it in Settings > Secrets to enable live voice.',
          });
          clientWs.close();
          return;
        }

        if (liveSession) {
          try {
            liveSession.close();
          } catch {
            // Ignore
          }
          liveSession = null;
        }

        const requestedVoice = typeof parsed.voiceName === 'string' ? parsed.voiceName.trim() : 'Zephyr';
        const voiceName = ALLOWED_VOICES.has(requestedVoice) ? requestedVoice : 'Zephyr';
        const moodContext = sanitizeText(parsed.moodContext, 200);
        const rawHistory = Array.isArray(parsed.history) ? parsed.history : [];
        const priorHistory: ChatTurnInput[] = [];
        for (const item of rawHistory.slice(-24)) {
          if (!item || typeof item !== 'object') continue;
          const role = (item as { role?: unknown }).role;
          const text = sanitizeText((item as { text?: unknown }).text, 1800);
          if ((role === 'user' || role === 'model') && text) {
            priorHistory.push({ role, text });
          }
        }

        let upstreamFailed = false;
        let readySent = false;
        let deferredErrorTimer: ReturnType<typeof setTimeout> | null = null;
        const clearDeferredError = () => {
          if (deferredErrorTimer !== null) {
            clearTimeout(deferredErrorTimer);
            deferredErrorTimer = null;
          }
        };
        const markReady = () => {
          if (readySent || upstreamFailed || isClosing || clientWs.readyState !== WebSocket.OPEN) return;
          readySent = true;
          safeSend({
            type: 'ready',
            model: LIVE_MODEL,
            voiceName,
          });
        };

        try {
          const session = await liveAi.live.connect({
            model: LIVE_MODEL,
            config: {
              responseModalities: [Modality.AUDIO],
              thinkingConfig: {
                thinkingLevel: ThinkingLevel.MINIMAL,
              },
              inputAudioTranscription: {},
              outputAudioTranscription: {},
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName },
                },
              },
              systemInstruction: buildSystemInstruction(moodContext, priorHistory),
            },
            callbacks: {
              onmessage: (message: LiveServerMessage) => {
                if (message.setupComplete) {
                  markReady();
                }
                const content = message.serverContent;
                if (!content) return;

                if (content.inputTranscription?.text) {
                  safeSend({
                    type: 'input_transcript',
                    text: content.inputTranscription.text,
                  });
                }

                if (content.outputTranscription?.text) {
                  safeSend({
                    type: 'output_transcript',
                    text: content.outputTranscription.text,
                  });
                }

                for (const part of content.modelTurn?.parts ?? []) {
                  if (part.inlineData?.data) {
                    safeSend({
                      type: 'audio',
                      data: part.inlineData.data,
                      mimeType: part.inlineData.mimeType || 'audio/pcm;rate=24000',
                    });
                  }
                }

                if (content.interrupted) {
                  safeSend({ type: 'interrupted' });
                }

                if (content.turnComplete) {
                  safeSend({ type: 'turn_complete' });
                }
              },
              onerror: (errEvent) => {
                upstreamFailed = true;
                const rawMsg =
                  errEvent instanceof Error
                    ? errEvent.message
                    : String((errEvent as { message?: unknown })?.message || '');
                const mapped = mapGeminiError(new Error(rawMsg || 'Live API error'), {
                  model: LIVE_MODEL,
                  endpoint: 'generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent',
                });
                if (mapped.code !== 'AI_UPSTREAM_ERROR') {
                  clearDeferredError();
                  safeSend({
                    type: 'error',
                    code: mapped.code,
                    message: mapped.message,
                    details: mapped.details,
                  });
                } else {
                  clearDeferredError();
                  deferredErrorTimer = setTimeout(() => {
                    deferredErrorTimer = null;
                    if (!isClosing) {
                      safeSend({
                        type: 'error',
                        code: mapped.code,
                        message: mapped.message,
                        details: mapped.details,
                      });
                    }
                  }, 300);
                }
              },
              onclose: (closeEvent) => {
                if (isClosing) {
                  clearDeferredError();
                  return;
                }
                const reason = closeEvent?.reason || 'Live voice session closed.';
                if (
                  /permission|denied|api key|api_key|quota|resource_exhausted|not_found|invalid|access_denied/i.test(
                    reason
                  )
                ) {
                  upstreamFailed = true;
                  clearDeferredError();
                  const mapped = mapGeminiError(new Error(reason), {
                    model: LIVE_MODEL,
                    endpoint: 'generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent',
                  });
                  safeSend({
                    type: 'error',
                    code: mapped.code,
                    message: mapped.message,
                    details: mapped.details,
                  });
                } else if (!upstreamFailed) {
                  safeSend({
                    type: 'closed',
                    reason,
                  });
                }
              },
            },
          });

          if (isClosing || upstreamFailed || clientWs.readyState !== WebSocket.OPEN) {
            session.close();
            return;
          }

          liveSession = session;
          // If setupComplete already happened, markReady() is a no-op; otherwise wait briefly or let setupComplete fire
          setTimeout(() => markReady(), 120);
        } catch (err) {
          const mapped = mapGeminiError(err, {
            model: LIVE_MODEL,
            endpoint: 'generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent',
          });
          safeSend({
            type: 'error',
            code: mapped.code,
            message: mapped.message,
            details: mapped.details,
          });
        }
        return;
      }

      if (frameType === 'audio') {
        if (!liveSession) return;
        const data = typeof parsed.data === 'string' ? parsed.data : '';
        if (!data || data.length > 260_000) return;
        try {
          liveSession.sendRealtimeInput({
            audio: {
              data,
              mimeType: 'audio/pcm;rate=16000',
            },
          });
        } catch (err) {
          const mapped = mapGeminiError(err);
          safeSend({ type: 'error', code: mapped.code, message: mapped.message });
        }
        return;
      }

      if (frameType === 'text') {
        if (!liveSession) return;
        const text = sanitizeText(parsed.text, 3000);
        if (!text) return;
        try {
          liveSession.sendRealtimeInput({ text });
        } catch (err) {
          const mapped = mapGeminiError(err);
          safeSend({ type: 'error', code: mapped.code, message: mapped.message });
        }
        return;
      }

      if (frameType === 'end') {
        cleanup();
        clientWs.close();
      }
    });
  });

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(
      `UNHEARD server running at http://localhost:${PORT} (${IS_PRODUCTION ? 'production' : 'development'})`
    );
  });
}

const isEntrypoint =
  Boolean(process.argv[1]) && path.resolve(process.argv[1]) === __filename;

if (isEntrypoint) {
  startServer().catch((err) => {
    console.error('Failed to start UNHEARD server:', err);
    process.exit(1);
  });
}

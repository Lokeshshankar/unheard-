import {
  FinishReason,
  GoogleGenAI,
  ThinkingLevel,
  type Content,
  type GenerateContentResponse,
} from '@google/genai';

export const CHAT_MODEL = 'gemini-3.5-flash-lite';
export const LIVE_MODEL = 'gemini-4-live';
export const TTS_MODEL = 'gemini-3.8-flash-lite-tts';
export const TRANSCRIBE_MODEL = 'gemini-3.5-transcribe';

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

export const VERIFIED_PRESET_VOICES: VoiceOptionMeta[] = [
  { id: 'Zephyr', label: 'Zephyr · Warm & Bright' },
  { id: 'Kore', label: 'Kore · Gentle & Calm' },
  { id: 'Puck', label: 'Puck · Friendly & Casual' },
  { id: 'Charon', label: 'Charon · Deep & Steady' },
  { id: 'Fenrir', label: 'Fenrir · Grounded & Clear' },
];

export const ALLOWED_VOICES = new Set(VERIFIED_PRESET_VOICES.map((v) => v.id));

export const ALLOWED_AUDIO_MIME_BASES = new Set([
  'audio/webm',
  'audio/ogg',
  'audio/mp4',
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/x-wav',
  'audio/aac',
]);

export const COMPANION_SYSTEM_INSTRUCTION = `You are the conversational AI voice companion inside "UNHEARD – A Voice That Listens".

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

export const LISTENING_MODE_INSTRUCTIONS: Record<ListeningMode, string> = {
  just_listen:
    'Selected listening mode: "Just listen". Reflect warmly on what the visitor shares and ask gentle open questions only when it feels natural. Do NOT offer advice, solutions, fixes, or action steps unless the visitor explicitly asks for advice.',
  untangle:
    'Selected listening mode: "Help me untangle this". Help the visitor gently sort through their thoughts by asking strictly ONE calm, clarifying question at a time rather than multiple questions or long lists.',
  next_step:
    'Selected listening mode: "One small next step". Help the visitor consider one practical, manageable next step they feel comfortable trying, without being pushy, prescriptive, or clinical.',
};

export function parseListeningMode(raw: unknown): ListeningMode {
  if (raw === 'untangle' || raw === 'next_step' || raw === 'just_listen') {
    return raw;
  }
  return 'just_listen';
}

export interface ChatTurnInput {
  role: 'user' | 'model';
  text: string;
}

interface RateBucket {
  timestamps: number[];
}

export class SlidingWindowRateLimiter {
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

export class QueueFullError extends Error {
  constructor() {
    super('The voice companion queue is currently full.');
    this.name = 'QueueFullError';
  }
}

export class RequestCancelledError extends Error {
  constructor(message = 'Request cancelled before execution.') {
    super(message);
    this.name = 'RequestCancelledError';
  }
}

export class IncompleteAiResponseError extends Error {
  code: string;

  constructor(message: string, code = 'INCOMPLETE_AI_RESPONSE') {
    super(message);
    this.name = 'IncompleteAiResponseError';
    this.code = code;
  }
}

interface QueuedTask<T> {
  run: () => Promise<T>;
  resolve: (value: T) => void;
  reject: (err: unknown) => void;
  signal?: AbortSignal;
  cleanupAbort?: () => void;
}

export class BoundedConcurrencyQueue {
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

export function sanitizeText(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLen);
}

export function stripMarkdownForSpeech(text: string): string {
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

export function extractResponseResult(response: GenerateContentResponse): {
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

export function isNormalFinishReason(reason: string | undefined): boolean {
  return (
    !reason ||
    reason === FinishReason.STOP ||
    reason === FinishReason.FINISH_REASON_UNSPECIFIED ||
    reason === 'STOP' ||
    reason === 'FINISH_REASON_UNSPECIFIED'
  );
}

export function isMaxTokensFinishReason(reason: string | undefined): boolean {
  return reason === FinishReason.MAX_TOKENS || reason === 'MAX_TOKENS';
}

export function describeAbnormalFinishReason(reason: string | undefined): string {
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

export function combineContinuationText(firstPart: string, continuationPart: string): string {
  const first = firstPart.replace(/^\s+/, '');
  const second = continuationPart.replace(/\s+$/, '');
  if (!first.trim()) return second.trim();
  if (!second.trim()) return first.trim();
  if (/\s$/.test(first) || /^\s/.test(second) || /^[.,!?;:)'"\]…]/.test(second)) {
    return `${first}${second}`.trim();
  }
  return `${first} ${second}`.trim();
}

function waitAbortable(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) {
    return Promise.reject(new RequestCancelledError('Aborted during retry backoff.'));
  }
  return new Promise((resolve, reject) => {
    const timer = globalThis.setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      globalThis.clearTimeout(timer);
      reject(new RequestCancelledError('Aborted during retry backoff.'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

export async function withBoundedTransientRetry<T>(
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

export function raceWithAbort<T>(promise: Promise<T>, signal: AbortSignal): Promise<T> {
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

export interface GeminiDiagnosticDetails {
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

export function redactSensitiveText(text: string): string {
  return text
    .replace(/AIza[0-9A-Za-z_-]{20,}/g, '[redacted]')
    .replace(/([?&]key=)[^&\s]+/gi, '$1[redacted]')
    .replace(/(Bearer\s+)[0-9A-Za-z._-]+/gi, '$1[redacted]')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 320);
}

export function mapGeminiError(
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
        'Gemini API rejected the configured server key (400 API_KEY_INVALID). Please check the GEMINI_API_KEY Cloudflare secret.',
      details: {
        ...details,
        upstreamStatus: details.upstreamStatus ?? 400,
        googleStatus: details.googleStatus ?? 'INVALID_ARGUMENT',
      },
    };
  }
  if (/PERMISSION_DENIED|ACCESS_DENIED|Permission denied on the service|\b403\b/i.test(rawMessage)) {
    const serviceLabel = details.service || 'generativelanguage.googleapis.com';
    const reasonLabel = details.reason ? ` (${details.reason})` : '';
    return {
      status: 424,
      code: 'PERMISSION_DENIED',
      message: `Gemini API returned 403 PERMISSION_DENIED${reasonLabel} on ${serviceLabel}. Please verify GEMINI_API_KEY permissions and Generative Language API access in your Cloudflare secret.`,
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
      details: {
        ...details,
        upstreamStatus: details.upstreamStatus ?? 429,
        googleStatus: details.googleStatus ?? 'RESOURCE_EXHAUSTED',
      },
    };
  }
  if (/NOT_FOUND|\b404\b/i.test(rawMessage)) {
    return {
      status: 404,
      code: 'MODEL_NOT_FOUND',
      message: `The configured Gemini model (${context?.model || 'unknown'}) could not be found on this API endpoint.`,
      details: {
        ...details,
        upstreamStatus: details.upstreamStatus ?? 404,
        googleStatus: details.googleStatus ?? 'NOT_FOUND',
      },
    };
  }
  return {
    status: 424,
    code: 'AI_UPSTREAM_ERROR',
    message: 'Could not reach the conversational AI service right now. Please try again in a moment.',
    details,
  };
}

let cachedKey = '';
let cachedAi: GoogleGenAI | null = null;
let cachedBetaAi: GoogleGenAI | null = null;

export function getWorkerGeminiClients(rawKey: string | undefined): {
  ai: GoogleGenAI | null;
  betaAi: GoogleGenAI | null;
} {
  const apiKey = (rawKey || '').trim();
  if (!apiKey) {
    cachedKey = '';
    cachedAi = null;
    cachedBetaAi = null;
    return { ai: null, betaAi: null };
  }

  if (apiKey !== cachedKey || !cachedAi || !cachedBetaAi) {
    cachedKey = apiKey;
    cachedAi = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
    cachedBetaAi = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }

  return { ai: cachedAi, betaAi: cachedBetaAi };
}

export function buildChatContentsFromBody(body: Record<string, unknown>): {
  contents: Content[];
  message: string;
  sessionContextNote: string;
} | null {
  const message = sanitizeText(body.message, MAX_USER_MESSAGE_CHARS);
  if (!message) {
    return null;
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

  const contextSegments: string[] = [LISTENING_MODE_INSTRUCTIONS[listeningMode]];
  if (moodContext) {
    contextSegments.push(
      `Optional mood context selected on the page by the visitor (mention gently only if relevant): ${moodContext}`
    );
  }
  const sessionContextNote = `\n\n${contextSegments.join('\n')}`;

  return { contents, message, sessionContextNote };
}

export async function generateCompanionChatWithSdk(params: {
  ai: GoogleGenAI;
  contents: Content[];
  systemInstruction: string;
  abortSignal: AbortSignal;
}): Promise<string> {
  const { ai, contents, systemInstruction, abortSignal } = params;

  const firstResponse = await ai.models.generateContent({
    model: CHAT_MODEL,
    contents,
    config: {
      systemInstruction,
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      maxOutputTokens: MAX_OUTPUT_TOKENS,
      abortSignal,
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

    const secondResponse = await ai.models.generateContent({
      model: CHAT_MODEL,
      contents: continuationContents,
      config: {
        systemInstruction,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        maxOutputTokens: MAX_OUTPUT_TOKENS,
        abortSignal,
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
}

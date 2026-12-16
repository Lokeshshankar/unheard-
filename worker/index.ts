import type { Content } from '@google/genai';
import {
  DEFAULT_EXPECTED_RESPONSE_TIME,
  buildOwnerNotificationEmail,
  isValidEmailAddress,
  sanitizeSingleLine,
  validateContactRequestPayload,
  type ValidatedContactRequest,
} from '../shared/contactValidation.ts';
import {
  ALLOWED_AUDIO_MIME_BASES,
  ALLOWED_VOICES,
  BoundedConcurrencyQueue,
  CHAT_MODEL,
  COMPANION_SYSTEM_INSTRUCTION,
  DEFAULT_CHAT_TIMEOUT_MS,
  IncompleteAiResponseError,
  LIVE_MODEL,
  MAX_CONCURRENT_CHAT,
  MAX_HISTORY_TURNS,
  MAX_OUTPUT_TOKENS,
  MAX_QUEUED_CHAT,
  QueueFullError,
  RequestCancelledError,
  SlidingWindowRateLimiter,
  TRANSCRIBE_MODEL,
  TTS_MODEL,
  VERIFIED_PRESET_VOICES,
  buildChatContentsFromBody,
  generateCompanionChatWithSdk,
  getWorkerGeminiClients,
  mapGeminiError,
  raceWithAbort,
  sanitizeText,
  stripMarkdownForSpeech,
  withBoundedTransientRetry,
} from './companion.ts';
import type { WorkerEnv } from './types.ts';

export type WorkerChatGeneratorFn = (params: {
  model: string;
  contents: Content[];
  systemInstruction: string;
  maxOutputTokens: number;
  abortSignal: AbortSignal;
  sessionKey: string;
}) => Promise<string>;

export type WorkerContactEmailSenderFn = (params: {
  request: ValidatedContactRequest;
  requestId: string;
  submittedAt: string;
  env: WorkerEnv;
}) => Promise<{ provider: 'resend' | 'custom'; messageId?: string }>;

export interface WorkerHandlerOptions {
  chatGenerator?: WorkerChatGeneratorFn;
  maxConcurrentChat?: number;
  maxQueuedChat?: number;
  chatTimeoutMs?: number;
  sessionRateMaxRequests?: number;
  ipRateMaxRequests?: number;
  contactIpMaxRequests?: number;
  contactSessionMaxRequests?: number;
  contactEmailSender?: WorkerContactEmailSenderFn;
  fetchImpl?: typeof fetch;
}

const SECURITY_HEADERS: Record<string, string> = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'X-Frame-Options': 'DENY',
  'Permissions-Policy': 'microphone=(self), camera=(), geolocation=(), payment=()',
  'Cache-Control': 'no-store',
};

function parseAllowedOrigins(raw: string | undefined): Set<string> {
  const allowed = new Set<string>();
  if (!raw) return allowed;
  for (const part of raw.split(',')) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        allowed.add(parsed.origin);
      }
    } catch {
      // Ignore invalid origin entries
    }
  }
  return allowed;
}

function buildCorsHeaders(request: Request, env: WorkerEnv): {
  headers: Record<string, string>;
  crossOriginRejected: boolean;
} {
  const origin = request.headers.get('Origin');
  if (!origin) {
    return { headers: {}, crossOriginRejected: false };
  }

  let requestOrigin = '';
  try {
    requestOrigin = new URL(request.url).origin;
  } catch {
    requestOrigin = '';
  }

  if (requestOrigin && origin === requestOrigin) {
    return { headers: {}, crossOriginRejected: false };
  }

  const allowlist = parseAllowedOrigins(env.ALLOWED_ORIGIN);
  if (allowlist.has(origin)) {
    return {
      crossOriginRejected: false,
      headers: {
        'Access-Control-Allow-Origin': origin,
        'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, X-Companion-Session, Authorization',
        'Access-Control-Max-Age': '86400',
        Vary: 'Origin',
      },
    };
  }

  return { headers: { Vary: 'Origin' }, crossOriginRejected: true };
}

function jsonResponse(
  data: unknown,
  status = 200,
  extraHeaders: Record<string, string> = {}
): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...SECURITY_HEADERS,
      ...extraHeaders,
    },
  });
}

function getClientIp(request: Request): string {
  const cfIp = request.headers.get('CF-Connecting-IP');
  if (cfIp && cfIp.trim()) return cfIp.trim();
  const forwarded = request.headers.get('X-Forwarded-For');
  if (forwarded && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  return 'unknown';
}

function extractSessionKey(request: Request, ip: string): string {
  const headerSession = request.headers.get('X-Companion-Session');
  if (headerSession) {
    const trimmed = headerSession.trim();
    if (/^[A-Za-z0-9_-]{8,64}$/.test(trimmed)) {
      return `sess:${trimmed}`;
    }
  }
  return `ip:${ip}`;
}

type JsonParseResult =
  | { ok: true; data: Record<string, unknown> }
  | { ok: false; status: number; code: string; error: string };

async function readJsonBodyWithLimit(request: Request, maxBytes: number): Promise<JsonParseResult> {
  const contentLengthHeader = request.headers.get('Content-Length');
  if (contentLengthHeader) {
    const parsedLength = Number(contentLengthHeader);
    if (Number.isFinite(parsedLength) && parsedLength > maxBytes) {
      return {
        ok: false,
        status: 413,
        code: 'PAYLOAD_TOO_LARGE',
        error: 'Request payload exceeds the allowed size limit.',
      };
    }
  }

  let rawText = '';
  try {
    rawText = await request.text();
  } catch {
    return {
      ok: false,
      status: 400,
      code: 'BAD_REQUEST',
      error: 'Could not read request payload.',
    };
  }

  const byteLen = new TextEncoder().encode(rawText).byteLength;
  if (byteLen > maxBytes) {
    return {
      ok: false,
      status: 413,
      code: 'PAYLOAD_TOO_LARGE',
      error: 'Request payload exceeds the allowed size limit.',
    };
  }

  try {
    const parsed = JSON.parse(rawText) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {
        ok: false,
        status: 400,
        code: 'BAD_REQUEST',
        error: 'Invalid JSON object payload.',
      };
    }
    return { ok: true, data: parsed as Record<string, unknown> };
  } catch {
    return {
      ok: false,
      status: 400,
      code: 'BAD_REQUEST',
      error: 'Invalid JSON request payload.',
    };
  }
}

function getExpectedResponseTime(env: WorkerEnv): string {
  const raw = sanitizeSingleLine(env.EXPECTED_RESPONSE_TIME, 220);
  return raw || DEFAULT_EXPECTED_RESPONSE_TIME;
}

function getContactRetentionDays(env: WorkerEnv): number {
  const parsed = Number(env.CONTACT_RETENTION_DAYS);
  if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 90) {
    return Math.floor(parsed);
  }
  return 14;
}

function resolveWorkerEmailConfig(env: WorkerEnv): {
  configured: boolean;
  provider: 'resend' | 'none';
  ownerEmail: string;
  fromEmail: string;
  resendApiKey: string;
} {
  const ownerEmail = (env.OWNER_NOTIFICATION_EMAIL || '').trim();
  const fromEmail = (env.CONTACT_FROM_EMAIL || '').trim();
  const resendApiKey = (env.RESEND_API_KEY || '').trim();

  if (isValidEmailAddress(ownerEmail) && resendApiKey) {
    return {
      configured: true,
      provider: 'resend',
      ownerEmail,
      fromEmail: fromEmail || 'UNHEARD Listening <onboarding@resend.dev>',
      resendApiKey,
    };
  }

  return {
    configured: false,
    provider: 'none',
    ownerEmail,
    fromEmail,
    resendApiKey,
  };
}

class WorkerEmailDeliveryError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'WorkerEmailDeliveryError';
  }
}

export function createWorkerHandler(options: WorkerHandlerOptions = {}) {
  const maxConcurrentChat = options.maxConcurrentChat ?? MAX_CONCURRENT_CHAT;
  const maxQueuedChat = options.maxQueuedChat ?? MAX_QUEUED_CHAT;
  const chatTimeoutMs = options.chatTimeoutMs ?? DEFAULT_CHAT_TIMEOUT_MS;

  const sessionRateLimiter = new SlidingWindowRateLimiter(
    60_000,
    options.sessionRateMaxRequests ?? 12
  );
  const ipRateLimiter = new SlidingWindowRateLimiter(60_000, options.ipRateMaxRequests ?? 140);
  const contactIpLimiter = new SlidingWindowRateLimiter(
    15 * 60_000,
    options.contactIpMaxRequests ?? 5
  );
  const contactSessionLimiter = new SlidingWindowRateLimiter(
    15 * 60_000,
    options.contactSessionMaxRequests ?? 3
  );
  const chatQueue = new BoundedConcurrencyQueue(maxConcurrentChat, maxQueuedChat);
  const fetchFn: typeof fetch =
    options.fetchImpl ?? ((input, init) => globalThis.fetch(input, init));

  async function sendResendEmail(params: {
    request: ValidatedContactRequest;
    requestId: string;
    submittedAt: string;
    env: WorkerEnv;
  }): Promise<{ provider: 'resend' | 'custom'; messageId?: string }> {
    const cfg = resolveWorkerEmailConfig(params.env);
    if (!cfg.configured) {
      throw new Error('EMAIL_NOT_CONFIGURED');
    }

    const emailContent = buildOwnerNotificationEmail({
      request: params.request,
      requestId: params.requestId,
      submittedAt: params.submittedAt,
    });
    const replyTo =
      params.request.replyEmail && isValidEmailAddress(params.request.replyEmail)
        ? params.request.replyEmail.replace(/[\r\n]/g, '')
        : undefined;

    const res = await fetchFn('https://api.resend.com/emails', {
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
      throw new WorkerEmailDeliveryError(
        errDetail
          ? `Email provider rejected notification (${res.status}): ${errDetail}`
          : `Email provider returned status ${res.status} while sending owner notification.`
      );
    }

    const data = (await res.json()) as { id?: string };
    return { provider: 'resend', messageId: data.id };
  }

  return async function handleRequest(request: Request, env: WorkerEnv = {}): Promise<Response> {
    try {
      const url = new URL(request.url);
      const pathname = url.pathname;
      const method = request.method.toUpperCase();

      // Non-API routes pass straight through to Cloudflare Static Assets without touching Gemini or secrets
      if (!pathname.startsWith('/api/')) {
        if (env?.ASSETS && typeof env.ASSETS.fetch === 'function') {
          return await env.ASSETS.fetch(request);
        }
        return jsonResponse({ error: 'Not found.', code: 'NOT_FOUND' }, 404);
      }

    const { headers: corsHeaders, crossOriginRejected } = buildCorsHeaders(request, env);

    if (method === 'OPTIONS') {
      if (crossOriginRejected) {
        return jsonResponse(
          { error: 'Cross-origin request denied.', code: 'ORIGIN_NOT_ALLOWED' },
          403,
          corsHeaders
        );
      }
      return new Response(null, {
        status: 204,
        headers: {
          ...SECURITY_HEADERS,
          ...corsHeaders,
        },
      });
    }

    if (crossOriginRejected && method !== 'GET' && method !== 'HEAD') {
      return jsonResponse(
        { error: 'Cross-origin request denied.', code: 'ORIGIN_NOT_ALLOWED' },
        403,
        corsHeaders
      );
    }

    // 1. Companion Health
    if (pathname === '/api/companion/health' && method === 'GET') {
      const hasKey = Boolean((env.GEMINI_API_KEY || '').trim());
      return jsonResponse(
        {
          configured: Boolean(options.chatGenerator || hasKey),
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
        },
        200,
        corsHeaders
      );
    }

    // 2. Companion Chat
    if (pathname === '/api/companion/chat' && method === 'POST') {
      const ip = getClientIp(request);
      if (!ipRateLimiter.allow(ip)) {
        return jsonResponse(
          {
            error:
              'This network reached the temporary request limit. Your message has been preserved—please wait a few seconds and try again.',
            code: 'RATE_LIMITED',
          },
          429,
          corsHeaders
        );
      }

      const sessionKey = extractSessionKey(request, ip);
      if (!sessionRateLimiter.allow(sessionKey)) {
        return jsonResponse(
          {
            error:
              'You are sending messages very quickly in this session. Your message has been preserved—please wait a few seconds and try again.',
            code: 'SESSION_RATE_LIMITED',
          },
          429,
          corsHeaders
        );
      }

      const customGenerator = options.chatGenerator;
      const { ai } = customGenerator ? { ai: null } : getWorkerGeminiClients(env.GEMINI_API_KEY);
      if (!customGenerator && !ai) {
        return jsonResponse(
          {
            error:
              'GEMINI_API_KEY is not configured on the Cloudflare Worker. Add it as a Worker secret to activate the AI companion.',
            code: 'MISSING_API_KEY',
          },
          500,
          corsHeaders
        );
      }

      const parsedBody = await readJsonBodyWithLimit(request, 128 * 1024);
      if (!parsedBody.ok) {
        const failure = parsedBody;
        return jsonResponse(
          { error: failure.error, code: failure.code },
          failure.status,
          corsHeaders
        );
      }

      const built = buildChatContentsFromBody(parsedBody.data);
      if (!built) {
        return jsonResponse(
          { error: 'Please share a message first.', code: 'EMPTY_MESSAGE' },
          400,
          corsHeaders
        );
      }

      const requestAbortController = new AbortController();
      let timedOut = false;
      const deadlineAt = Date.now() + chatTimeoutMs;

      const onUpstreamAbort = () => {
        requestAbortController.abort();
      };
      if (request.signal) {
        if (request.signal.aborted) {
          return jsonResponse(
            { error: 'Request was cancelled.', code: 'REQUEST_CANCELLED' },
            499,
            corsHeaders
          );
        }
        request.signal.addEventListener('abort', onUpstreamAbort, { once: true });
      }

      const timeoutHandle = globalThis.setTimeout(() => {
        timedOut = true;
        requestAbortController.abort();
      }, chatTimeoutMs);

      try {
        const replyText = await chatQueue.enqueue(async () => {
          return await withBoundedTransientRetry(
            async () => {
              const systemInstruction = COMPANION_SYSTEM_INSTRUCTION + built.sessionContextNote;
              const invokePromise = customGenerator
                ? customGenerator({
                    model: CHAT_MODEL,
                    contents: built.contents,
                    systemInstruction,
                    maxOutputTokens: MAX_OUTPUT_TOKENS,
                    abortSignal: requestAbortController.signal,
                    sessionKey,
                  })
                : generateCompanionChatWithSdk({
                    ai: ai!,
                    contents: built.contents,
                    systemInstruction,
                    abortSignal: requestAbortController.signal,
                  });
              return await raceWithAbort(invokePromise, requestAbortController.signal);
            },
            { signal: requestAbortController.signal, deadlineAt, maxRetries: 1 }
          );
        }, requestAbortController.signal);

        const reply = replyText.trim();
        if (!reply) {
          return jsonResponse(
            {
              error:
                'The AI companion returned an empty reply. Your message has been preserved—please try again.',
              code: 'EMPTY_AI_RESPONSE',
            },
            424,
            corsHeaders
          );
        }

        return jsonResponse({ reply, model: CHAT_MODEL }, 200, corsHeaders);
      } catch (err) {
        if (err instanceof IncompleteAiResponseError) {
          return jsonResponse({ error: err.message, code: err.code }, 424, corsHeaders);
        }
        if (err instanceof QueueFullError) {
          return jsonResponse(
            {
              error:
                'The AI companion is temporarily busy helping other visitors right now. Your message has been preserved—please try again in a few seconds.',
              code: 'SERVER_BUSY',
            },
            503,
            corsHeaders
          );
        }
        if (timedOut) {
          return jsonResponse(
            {
              error:
                'The AI response took too long and timed out. Your message has been preserved—please try again.',
              code: 'AI_TIMEOUT',
            },
            504,
            corsHeaders
          );
        }
        if (err instanceof RequestCancelledError || requestAbortController.signal.aborted) {
          return jsonResponse(
            { error: 'Request was cancelled.', code: 'REQUEST_CANCELLED' },
            499,
            corsHeaders
          );
        }

        const mapped = mapGeminiError(err, {
          model: CHAT_MODEL,
          endpoint: `generativelanguage.googleapis.com/v1beta/models/${CHAT_MODEL}:generateContent`,
        });
        return jsonResponse(
          { error: mapped.message, code: mapped.code, details: mapped.details },
          mapped.status,
          corsHeaders
        );
      } finally {
        globalThis.clearTimeout(timeoutHandle);
        request.signal?.removeEventListener('abort', onUpstreamAbort);
      }
    }

    // 3. Companion TTS (optional compatibility endpoint)
    if (pathname === '/api/companion/tts' && method === 'POST') {
      const ip = getClientIp(request);
      if (!ipRateLimiter.allow(ip)) {
        return jsonResponse(
          {
            error: 'Too many requests right now. Please pause for a few seconds and try again.',
            code: 'RATE_LIMITED',
          },
          429,
          corsHeaders
        );
      }

      const { betaAi } = getWorkerGeminiClients(env.GEMINI_API_KEY);
      if (!betaAi) {
        return jsonResponse(
          { error: 'GEMINI_API_KEY is not configured on the Worker.', code: 'MISSING_API_KEY' },
          500,
          corsHeaders
        );
      }

      const parsedBody = await readJsonBodyWithLimit(request, 64 * 1024);
      if (!parsedBody.ok) {
        const failure = parsedBody;
        return jsonResponse(
          { error: failure.error, code: failure.code },
          failure.status,
          corsHeaders
        );
      }

      const cleanText = stripMarkdownForSpeech(sanitizeText(parsedBody.data.text, 2200));
      if (!cleanText) {
        return jsonResponse(
          { error: 'No text provided for speech synthesis.', code: 'EMPTY_TEXT' },
          400,
          corsHeaders
        );
      }

      const requestedVoice =
        typeof parsedBody.data.voiceName === 'string' ? parsedBody.data.voiceName.trim() : 'Zephyr';
      const voiceName = ALLOWED_VOICES.has(requestedVoice) ? requestedVoice : 'Zephyr';

      try {
        const response = await withBoundedTransientRetry(() =>
          betaAi.models.generateContent({
            model: TTS_MODEL,
            contents: [
              {
                role: 'user',
                parts: [
                  {
                    text: cleanText,
                    speechMetadata: {
                      style:
                        'Warm, natural, relaxed human-like conversational friend, calm clear pacing',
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
          return jsonResponse(
            { error: 'Speech audio could not be generated for that reply.', code: 'EMPTY_AUDIO' },
            424,
            corsHeaders
          );
        }

        return jsonResponse(
          {
            audioBase64: inlineAudio.data,
            mimeType: inlineAudio.mimeType || 'audio/wav',
            voiceName,
          },
          200,
          corsHeaders
        );
      } catch (err) {
        const mapped = mapGeminiError(err, {
          model: TTS_MODEL,
          endpoint: `generativelanguage.googleapis.com/v1beta/models/${TTS_MODEL}:generateContent`,
        });
        return jsonResponse(
          { error: mapped.message, code: mapped.code, details: mapped.details },
          mapped.status,
          corsHeaders
        );
      }
    }

    // 4. Companion Transcribe (optional compatibility endpoint)
    if (pathname === '/api/companion/transcribe' && method === 'POST') {
      const ip = getClientIp(request);
      if (!ipRateLimiter.allow(ip)) {
        return jsonResponse(
          {
            error: 'Too many requests right now. Please pause for a few seconds and try again.',
            code: 'RATE_LIMITED',
          },
          429,
          corsHeaders
        );
      }

      const { ai } = getWorkerGeminiClients(env.GEMINI_API_KEY);
      if (!ai) {
        return jsonResponse(
          { error: 'GEMINI_API_KEY is not configured on the Worker.', code: 'MISSING_API_KEY' },
          500,
          corsHeaders
        );
      }

      const parsedBody = await readJsonBodyWithLimit(request, 8 * 1024 * 1024);
      if (!parsedBody.ok) {
        const failure = parsedBody;
        return jsonResponse(
          { error: failure.error, code: failure.code },
          failure.status,
          corsHeaders
        );
      }

      const audioBase64 =
        typeof parsedBody.data.audioBase64 === 'string' ? parsedBody.data.audioBase64.trim() : '';
      const rawMime =
        typeof parsedBody.data.mimeType === 'string'
          ? parsedBody.data.mimeType.trim().toLowerCase()
          : 'audio/webm';
      const baseMime = rawMime.split(';')[0].trim();

      if (!audioBase64 || audioBase64.length > 7_500_000) {
        return jsonResponse(
          { error: 'Invalid or oversized audio clip.', code: 'INVALID_AUDIO' },
          400,
          corsHeaders
        );
      }
      if (!ALLOWED_AUDIO_MIME_BASES.has(baseMime)) {
        return jsonResponse(
          { error: 'Unsupported audio MIME format.', code: 'UNSUPPORTED_MIME' },
          400,
          corsHeaders
        );
      }

      try {
        const response = await withBoundedTransientRetry(() =>
          ai.models.generateContent({
            model: TRANSCRIBE_MODEL,
            contents: {
              parts: [
                { inlineData: { mimeType: baseMime, data: audioBase64 } },
                {
                  text: 'Transcribe the spoken words accurately in plain text without adding commentary or timestamps. If there is only silence or background noise, return an empty string.',
                },
              ],
            },
          })
        );
        const transcript = (response.text || '').trim();
        return jsonResponse({ transcript }, 200, corsHeaders);
      } catch (err) {
        const mapped = mapGeminiError(err, {
          model: TRANSCRIBE_MODEL,
          endpoint: `generativelanguage.googleapis.com/v1beta/models/${TRANSCRIBE_MODEL}:generateContent`,
        });
        return jsonResponse(
          { error: mapped.message, code: mapped.code, details: mapped.details },
          mapped.status,
          corsHeaders
        );
      }
    }

    // 5. Contact Requests Config
    if (pathname === '/api/contact-requests/config' && method === 'GET') {
      const cfg = resolveWorkerEmailConfig(env);
      const emailConfigured = Boolean(options.contactEmailSender || cfg.configured);
      const provider = options.contactEmailSender ? 'custom' : cfg.provider;
      return jsonResponse(
        {
          emailConfigured,
          provider,
          expectedResponseTime: getExpectedResponseTime(env),
          retentionDays: getContactRetentionDays(env),
          ownerQueueEnabled: false,
        },
        200,
        corsHeaders
      );
    }

    // 6. Contact Requests Submission (stateless email notification via Resend HTTPS API)
    if (pathname === '/api/contact-requests' && method === 'POST') {
      const ip = getClientIp(request);
      if (!contactIpLimiter.allow(ip)) {
        return jsonResponse(
          {
            ok: false,
            code: 'CONTACT_RATE_LIMITED',
            error:
              'Too many conversation requests were sent from this connection recently. Please wait a few minutes before trying again.',
          },
          429,
          corsHeaders
        );
      }

      const headerSession = request.headers.get('X-Companion-Session');
      if (headerSession && /^[A-Za-z0-9_-]{8,64}$/.test(headerSession.trim())) {
        if (!contactSessionLimiter.allow(headerSession.trim())) {
          return jsonResponse(
            {
              ok: false,
              code: 'CONTACT_RATE_LIMITED',
              error:
                'You recently submitted conversation requests in this session. Please wait a few minutes before sending another.',
            },
            429,
            corsHeaders
          );
        }
      }

      const parsedBody = await readJsonBodyWithLimit(request, 32 * 1024);
      if (!parsedBody.ok) {
        const failure = parsedBody;
        return jsonResponse(
          { ok: false, code: failure.code, error: failure.error },
          failure.status,
          corsHeaders
        );
      }

      const validation = validateContactRequestPayload(parsedBody.data);
      if (!validation.ok) {
        const failure = validation;
        return jsonResponse(
          { ok: false, code: failure.code, error: failure.error },
          failure.status,
          corsHeaders
        );
      }

      const cfg = resolveWorkerEmailConfig(env);
      const emailConfigured = Boolean(options.contactEmailSender || cfg.configured);
      if (!emailConfigured) {
        return jsonResponse(
          {
            ok: false,
            code: 'EMAIL_NOT_CONFIGURED',
            error:
              'Server email notification is not configured yet (missing RESEND_API_KEY or OWNER_NOTIFICATION_EMAIL Worker secrets). No request was submitted.',
          },
          503,
          corsHeaders
        );
      }

      const requestId = `req_${crypto.randomUUID()}`;
      const submittedAt = new Date().toISOString();
      const retentionDays = getContactRetentionDays(env);
      const expectedResponseTime = getExpectedResponseTime(env);

      try {
        const sender = options.contactEmailSender ?? sendResendEmail;
        await sender({
          request: validation.data,
          requestId,
          submittedAt,
          env,
        });

        return jsonResponse(
          {
            ok: true,
            requestId,
            submittedAt,
            expiresAt: null,
            storedInOwnerQueue: false,
            retentionDays,
            expectedResponseTime,
            message:
              'Your conversation request has been sent to UNHEARD. Please remember your preferred time is a request, not a confirmed appointment.',
          },
          201,
          corsHeaders
        );
      } catch (err) {
        if (err instanceof WorkerEmailDeliveryError) {
          return jsonResponse(
            {
              ok: false,
              code: 'EMAIL_DELIVERY_FAILED',
              error: `${err.message} No request was recorded—please try again later.`,
            },
            502,
            corsHeaders
          );
        }
        return jsonResponse(
          {
            ok: false,
            code: 'CONTACT_SUBMISSION_ERROR',
            error: 'Could not deliver your request right now. Please try again later.',
          },
          500,
          corsHeaders
        );
      }
    }

    // 7. Owner Inbox endpoints fail closed on stateless Worker (no database configured)
    if (pathname === '/api/owner/login' || pathname.startsWith('/api/owner/contact-requests')) {
      return jsonResponse(
        {
          ok: false,
          code: 'OWNER_AUTH_NOT_CONFIGURED',
          error:
            'The owner request queue is disabled on this stateless Cloudflare Worker deployment (no database is used). Submitted requests are delivered directly to OWNER_NOTIFICATION_EMAIL.',
        },
        503,
        corsHeaders
      );
    }

      return jsonResponse(
        { error: 'Unknown API endpoint.', code: 'API_NOT_FOUND' },
        404,
        corsHeaders
      );
    } catch (err) {
      const errName = err instanceof Error ? err.name : 'UnexpectedError';
      console.error('Worker request error:', errName);
      return jsonResponse(
        { error: 'The server encountered an unexpected error.', code: 'WORKER_INTERNAL_ERROR' },
        500
      );
    }
  };
}

const defaultHandler = createWorkerHandler();

export default {
  async fetch(request: Request, env: WorkerEnv = {}): Promise<Response> {
    return defaultHandler(request, env);
  },
};

import { resolveApiUrl } from './apiBase';

export type CompanionVoiceName = 'Zephyr' | 'Kore' | 'Puck' | 'Charon' | 'Fenrir';

export type ListeningMode = 'just_listen' | 'untangle' | 'next_step';

export interface CompanionVoiceOption {
  id: CompanionVoiceName;
  label: string;
}

export interface CompanionTurnPayload {
  role: 'user' | 'model';
  text: string;
}

export interface CompanionHealthResponse {
  configured: boolean;
  liveModel: string;
  chatModel: string;
  ttsModel: string;
  transcribeModel: string;
  voices: CompanionVoiceOption[];
}

export interface CompanionErrorDetails {
  upstreamStatus?: number;
  googleStatus?: string;
  reason?: string;
  service?: string;
  model?: string;
  endpoint?: string;
  upstreamMessage?: string;
}

export class CompanionApiError extends Error {
  status: number;
  code: string;
  details?: CompanionErrorDetails;

  constructor(
    message: string,
    status: number,
    code: string,
    details?: CompanionErrorDetails
  ) {
    super(message);
    this.name = 'CompanionApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

async function parseErrorResponse(res: Response): Promise<CompanionApiError> {
  let rawText = '';
  try {
    rawText = await res.text();
  } catch {
    rawText = '';
  }

  if (rawText) {
    try {
      const data = JSON.parse(rawText) as {
        error?: string;
        code?: string;
        details?: CompanionErrorDetails;
      };
      return new CompanionApiError(
        data.error || `Request failed with status ${res.status}`,
        res.status,
        data.code || 'API_ERROR',
        data.details
      );
    } catch {
      // Non-JSON response (for example an HTML/text 403 from an upstream preview/cloud proxy)
      const looksHtml = /<\s*(?:!doctype|html|head|body)\b/i.test(rawText);
      if (res.status === 403) {
        return new CompanionApiError(
          looksHtml
            ? 'HTTP 403 Forbidden from the upstream gateway before reaching the AI backend (refresh the preview session or check Settings > Secrets).'
            : `HTTP 403 Forbidden: ${rawText.replace(/\s+/g, ' ').trim().slice(0, 180)}`,
          res.status,
          'UPSTREAM_403'
        );
      }
      const cleanSnippet = looksHtml
        ? ''
        : rawText.replace(/\s+/g, ' ').trim().slice(0, 180);
      return new CompanionApiError(
        cleanSnippet
          ? `Server request failed with status ${res.status}: ${cleanSnippet}`
          : `Server request failed with status ${res.status}`,
        res.status,
        'API_ERROR'
      );
    }
  }

  if (res.status === 403) {
    return new CompanionApiError(
      'HTTP 403 Forbidden (empty response body) from the upstream proxy or gateway before reaching the AI backend. Refresh the preview session or check Settings > Secrets.',
      res.status,
      'UPSTREAM_403'
    );
  }

  return new CompanionApiError(
    `Server request failed with status ${res.status}`,
    res.status,
    'API_ERROR'
  );
}

export async function fetchCompanionHealth(
  signal?: AbortSignal
): Promise<CompanionHealthResponse> {
  const res = await fetch(resolveApiUrl('/api/companion/health'), { signal });
  if (!res.ok) {
    throw await parseErrorResponse(res);
  }
  return (await res.json()) as CompanionHealthResponse;
}

const DEFAULT_CHAT_CLIENT_TIMEOUT_MS = 30_000;

export async function sendCompanionChat(params: {
  message: string;
  history: CompanionTurnPayload[];
  sessionId?: string;
  moodContext?: string | null;
  listeningMode?: ListeningMode;
  signal?: AbortSignal;
  timeoutMs?: number;
}): Promise<{ reply: string; model: string }> {
  const controller = new AbortController();
  let timedOut = false;
  const timeoutMs = params.timeoutMs ?? DEFAULT_CHAT_CLIENT_TIMEOUT_MS;

  const onCallerAbort = () => {
    controller.abort();
  };

  if (params.signal?.aborted) {
    const abortErr = new Error('Request aborted');
    abortErr.name = 'AbortError';
    throw abortErr;
  }

  params.signal?.addEventListener('abort', onCallerAbort, { once: true });

  const timer = globalThis.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (params.sessionId && /^[A-Za-z0-9_-]{8,64}$/.test(params.sessionId)) {
    headers['X-Companion-Session'] = params.sessionId;
  }

  try {
    const res = await fetch(resolveApiUrl('/api/companion/chat'), {
      method: 'POST',
      headers,
      body: JSON.stringify({
        message: params.message,
        history: params.history,
        moodContext: params.moodContext ?? undefined,
        listeningMode: params.listeningMode ?? undefined,
      }),
      signal: controller.signal,
    });

    if (!res.ok) {
      throw await parseErrorResponse(res);
    }
    return (await res.json()) as { reply: string; model: string };
  } catch (err) {
    if (timedOut) {
      throw new CompanionApiError(
        'The AI response took too long and timed out. Your message has been preserved—please try again.',
        504,
        'AI_TIMEOUT'
      );
    }
    throw err;
  } finally {
    globalThis.clearTimeout(timer);
    params.signal?.removeEventListener('abort', onCallerAbort);
  }
}

export async function synthesizeCompanionSpeech(params: {
  text: string;
  voiceName: CompanionVoiceName;
  signal?: AbortSignal;
}): Promise<{ audioBase64: string; mimeType: string; voiceName: CompanionVoiceName }> {
  const res = await fetch(resolveApiUrl('/api/companion/tts'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      text: params.text,
      voiceName: params.voiceName,
    }),
    signal: params.signal,
  });

  if (!res.ok) {
    throw await parseErrorResponse(res);
  }
  return (await res.json()) as {
    audioBase64: string;
    mimeType: string;
    voiceName: CompanionVoiceName;
  };
}

export async function transcribeCompanionAudio(params: {
  audioBase64: string;
  mimeType: string;
  signal?: AbortSignal;
}): Promise<{ transcript: string }> {
  const res = await fetch(resolveApiUrl('/api/companion/transcribe'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      audioBase64: params.audioBase64,
      mimeType: params.mimeType,
    }),
    signal: params.signal,
  });

  if (!res.ok) {
    throw await parseErrorResponse(res);
  }
  return (await res.json()) as { transcript: string };
}

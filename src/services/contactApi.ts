import { resolveApiUrl } from './apiBase';

export type PreferredContactMethod = 'voice' | 'email' | 'either';
export type PreferredTimeWindow = 'morning' | 'afternoon' | 'evening' | 'late' | 'flexible';

export interface ContactServiceConfig {
  emailConfigured: boolean;
  provider: 'resend' | 'smtp' | 'custom' | 'none';
  expectedResponseTime: string;
  retentionDays: number;
  ownerQueueEnabled: boolean;
}

export interface SubmitContactRequestPayload {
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
  consentAccepted: boolean;
  website: string;
  formElapsedMs: number;
}

export interface SubmitContactRequestResponse {
  ok: true;
  requestId: string;
  submittedAt: string;
  expiresAt: string | null;
  storedInOwnerQueue: boolean;
  retentionDays: number;
  expectedResponseTime: string;
  message: string;
}

export interface StoredContactRequestItem {
  id: string;
  createdAt: string;
  expiresAt: string;
  emailDeliveredAt: string;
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

export class ContactApiError extends Error {
  status: number;
  code: string;

  constructor(message: string, status: number, code: string) {
    super(message);
    this.name = 'ContactApiError';
    this.status = status;
    this.code = code;
  }
}

async function parseContactError(res: Response): Promise<ContactApiError> {
  try {
    const data = (await res.json()) as { error?: string; code?: string };
    return new ContactApiError(
      data.error || `Request failed with status ${res.status}`,
      res.status,
      data.code || 'API_ERROR'
    );
  } catch {
    return new ContactApiError(
      `Server request failed with status ${res.status}`,
      res.status,
      'API_ERROR'
    );
  }
}

export async function fetchContactServiceConfig(
  signal?: AbortSignal
): Promise<ContactServiceConfig> {
  const res = await fetch(resolveApiUrl('/api/contact-requests/config'), { signal });
  if (!res.ok) {
    throw await parseContactError(res);
  }
  return (await res.json()) as ContactServiceConfig;
}

export async function submitContactRequest(
  payload: SubmitContactRequestPayload,
  sessionId?: string
): Promise<SubmitContactRequestResponse> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (sessionId && /^[A-Za-z0-9_-]{8,64}$/.test(sessionId)) {
    headers['X-Companion-Session'] = sessionId;
  }

  const res = await fetch(resolveApiUrl('/api/contact-requests'), {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    throw await parseContactError(res);
  }

  return (await res.json()) as SubmitContactRequestResponse;
}

export async function loginOwnerInbox(
  passcode: string
): Promise<{ ok: true; token: string; expiresAt: string }> {
  const res = await fetch(resolveApiUrl('/api/owner/login'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ passcode }),
  });
  if (!res.ok) {
    throw await parseContactError(res);
  }
  return (await res.json()) as { ok: true; token: string; expiresAt: string };
}

export async function fetchOwnerContactRequests(
  token: string
): Promise<{ ok: true; retentionDays: number; requests: StoredContactRequestItem[] }> {
  const res = await fetch(resolveApiUrl('/api/owner/contact-requests'), {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
  if (!res.ok) {
    throw await parseContactError(res);
  }
  return (await res.json()) as {
    ok: true;
    retentionDays: number;
    requests: StoredContactRequestItem[];
  };
}

export async function deleteOwnerContactRequest(token: string, id: string): Promise<void> {
  const res = await fetch(resolveApiUrl(`/api/owner/contact-requests/${encodeURIComponent(id)}`), {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
  if (!res.ok) {
    throw await parseContactError(res);
  }
}

export async function deleteAllOwnerContactRequests(
  token: string
): Promise<{ ok: true; deletedCount: number }> {
  const res = await fetch(resolveApiUrl('/api/owner/contact-requests'), {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
  if (!res.ok) {
    throw await parseContactError(res);
  }
  return (await res.json()) as { ok: true; deletedCount: number };
}

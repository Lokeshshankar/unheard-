import { FormEvent, useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CalendarClock,
  Lock,
  LogOut,
  Mail,
  PhoneCall,
  RefreshCw,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import {
  ContactApiError,
  StoredContactRequestItem,
  deleteAllOwnerContactRequests,
  deleteOwnerContactRequest,
  fetchOwnerContactRequests,
  loginOwnerInbox,
} from '../services/contactApi';

interface OwnerRequestsPageProps {
  onBackHome: (sectionId?: string) => void;
}

const METHOD_LABELS: Record<StoredContactRequestItem['preferredMethod'], string> = {
  voice: 'Voice Call Preferred',
  email: 'Email Reply Only',
  either: 'Open to Either Voice or Email',
};

function formatDateTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString(undefined, {
      dateStyle: 'medium',
      timeStyle: 'short',
    });
  } catch {
    return iso;
  }
}

export function OwnerRequestsPage({ onBackHome }: OwnerRequestsPageProps) {
  // Held in React state memory only (never localStorage or sessionStorage)
  const [ownerToken, setOwnerToken] = useState<string | null>(null);
  const [passcodeInput, setPasscodeInput] = useState('');
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [isLoadingList, setIsLoadingList] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [requests, setRequests] = useState<StoredContactRequestItem[]>([]);
  const [retentionDays, setRetentionDays] = useState<number>(14);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadRequests = useCallback(async (token: string) => {
    setIsLoadingList(true);
    setActionError(null);
    try {
      const res = await fetchOwnerContactRequests(token);
      setRequests(res.requests);
      setRetentionDays(res.retentionDays);
    } catch (err) {
      if (err instanceof ContactApiError && (err.status === 401 || err.status === 503)) {
        setOwnerToken(null);
        setRequests([]);
        setAuthError(err.message);
      } else {
        setActionError(
          err instanceof Error ? err.message : 'Unable to load contact requests right now.'
        );
      }
    } finally {
      setIsLoadingList(false);
    }
  }, []);

  useEffect(() => {
    if (ownerToken) {
      void loadRequests(ownerToken);
    }
  }, [ownerToken, loadRequests]);

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (!passcodeInput.trim()) {
      setAuthError('Enter your owner passcode to open the restricted contact-request inbox.');
      return;
    }

    setIsLoggingIn(true);
    try {
      const res = await loginOwnerInbox(passcodeInput.trim());
      setPasscodeInput('');
      setOwnerToken(res.token);
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Sign-in failed. Please verify your owner passcode.'
      );
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleSignOut = () => {
    setOwnerToken(null);
    setRequests([]);
    setPasscodeInput('');
    setConfirmClearAll(false);
    setActionError(null);
    setAuthError(null);
  };

  const handleDeleteOne = async (id: string) => {
    if (!ownerToken) return;
    setBusyId(id);
    setActionError(null);
    try {
      await deleteOwnerContactRequest(ownerToken, id);
      setRequests((prev) => prev.filter((item) => item.id !== id));
    } catch (err) {
      if (err instanceof ContactApiError && err.status === 401) {
        setOwnerToken(null);
        setRequests([]);
        setAuthError('Your owner session expired. Please sign in again.');
      } else {
        setActionError(err instanceof Error ? err.message : 'Could not delete request.');
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteAll = async () => {
    if (!ownerToken) return;
    setBusyId('__all__');
    setActionError(null);
    try {
      await deleteAllOwnerContactRequests(ownerToken);
      setRequests([]);
      setConfirmClearAll(false);
    } catch (err) {
      if (err instanceof ContactApiError && err.status === 401) {
        setOwnerToken(null);
        setRequests([]);
        setAuthError('Your owner session expired. Please sign in again.');
      } else {
        setActionError(err instanceof Error ? err.message : 'Could not clear requests.');
      }
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section
      aria-labelledby="owner-inbox-heading"
      className="bg-sanctuary-gradient min-h-[75vh] border-b border-[#E9D5FF]/12 py-10 sm:py-16"
    >
      <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault();
            onBackHome();
          }}
          className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 text-sm font-medium text-[#FFC66D] hover:text-[#FFF8FC] hover:underline underline-offset-4"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to Home
        </a>

        <div className="mt-4 flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-sm font-medium text-[#F044A7]">Restricted Owner Access</p>
            <h1
              id="owner-inbox-heading"
              className="mt-1 font-display text-2xl font-medium tracking-tight text-[#FFF8FC] sm:text-4xl"
            >
              Submitted Contact Requests
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#E9D5FF]">
              Strictly separated from AI conversations, &ldquo;Let It Out&rdquo; notes, and
              feelings check-ins (which remain session-only and are never stored here).
            </p>
          </div>

          {ownerToken && (
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-xl border border-[#E9D5FF]/20 bg-[#241044] px-4 py-2 text-xs font-semibold text-[#FFF8FC] hover:border-[#FF795C]/60"
            >
              <LogOut className="h-4 w-4 text-[#FF795C]" aria-hidden="true" />
              Sign Out
            </button>
          )}
        </div>

        {!ownerToken ? (
          <div className="mt-8 rounded-2xl border border-[#E9D5FF]/18 bg-[#241044]/92 p-6 shadow-[0_24px_64px_rgba(19,11,38,0.68)] sm:p-8">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#F044A7]/35 bg-[#130B26] text-[#F044A7]">
                <Lock className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h2 className="font-display text-xl font-medium text-[#FFF8FC]">
                  Owner Authentication Required
                </h2>
                <p className="mt-1 text-sm leading-relaxed text-[#E9D5FF]">
                  Visitors cannot view contact requests. Enter the server&apos;s configured{' '}
                  <code className="rounded bg-[#130B26] px-1.5 py-0.5 text-xs text-[#FFC66D]">
                    OWNER_ADMIN_PASSCODE
                  </code>{' '}
                  to view or delete submitted conversation requests.
                </p>
              </div>
            </div>

            <form onSubmit={(e) => void handleLogin(e)} className="mt-6 max-w-md space-y-4">
              <div>
                <label
                  htmlFor="owner-passcode-input"
                  className="block text-xs font-semibold text-[#FFF8FC] sm:text-sm"
                >
                  Owner passcode
                </label>
                <input
                  id="owner-passcode-input"
                  type="password"
                  autoComplete="current-password"
                  value={passcodeInput}
                  onChange={(e) => setPasscodeInput(e.target.value)}
                  placeholder="Enter OWNER_ADMIN_PASSCODE"
                  className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#E9D5FF]/22 bg-[#130B26] px-3.5 py-2 text-sm text-[#FFF8FC] placeholder:text-[#E9D5FF]/50 focus:border-[#F044A7]"
                />
              </div>

              {authError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-[#FF795C]/55 bg-[#130B26] p-3 text-xs text-[#FFE4DF] sm:text-sm"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#FFC66D]" aria-hidden="true" />
                  <span>{authError}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={isLoggingIn}
                className="bg-aurora-cta inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold text-[#130B26] disabled:opacity-60"
              >
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                {isLoggingIn ? 'Verifying...' : 'Unlock Owner Inbox'}
              </button>
            </form>
          </div>
        ) : (
          <div className="mt-8 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E9D5FF]/15 bg-[#241044]/90 px-5 py-4">
              <div className="text-xs leading-relaxed text-[#E9D5FF] sm:text-sm">
                <p className="font-semibold text-[#FFF8FC]">
                  {requests.length} active contact {requests.length === 1 ? 'request' : 'requests'}
                </p>
                <p className="text-xs text-[#E9D5FF]/80">
                  Records automatically expire and purge after {retentionDays} day
                  {retentionDays === 1 ? '' : 's'}, or can be deleted permanently below.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => void loadRequests(ownerToken)}
                  disabled={isLoadingList}
                  className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl border border-[#E9D5FF]/20 bg-[#130B26] px-3.5 py-2 text-xs font-medium text-[#FFF8FC] hover:border-[#FFC66D]/60 disabled:opacity-60"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 text-[#FFC66D] ${isLoadingList ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  Refresh
                </button>

                {requests.length > 0 && !confirmClearAll && (
                  <button
                    type="button"
                    onClick={() => setConfirmClearAll(true)}
                    className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl border border-[#FF795C]/45 bg-[#130B26] px-3.5 py-2 text-xs font-semibold text-[#FF795C] hover:bg-[#FF795C]/12"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Delete All
                  </button>
                )}

                {confirmClearAll && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={busyId === '__all__'}
                      onClick={() => void handleDeleteAll()}
                      className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl border border-[#FF5252] bg-[#FF5252]/20 px-3.5 py-2 text-xs font-semibold text-[#FFF8FC]"
                    >
                      Confirm Delete All
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmClearAll(false)}
                      className="inline-flex min-h-[40px] cursor-pointer items-center rounded-xl border border-[#E9D5FF]/20 bg-[#130B26] px-3 py-2 text-xs text-[#E9D5FF]"
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>
            </div>

            {actionError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-[#FF795C]/55 bg-[#130B26] p-3.5 text-xs text-[#FFE4DF] sm:text-sm"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#FFC66D]" aria-hidden="true" />
                <span>{actionError}</span>
              </div>
            )}

            {requests.length === 0 ? (
              <div className="rounded-2xl border border-[#E9D5FF]/15 bg-[#241044]/75 p-8 text-center">
                <p className="font-display text-lg font-medium text-[#FFF8FC]">
                  No stored contact requests right now
                </p>
                <p className="mt-1.5 text-sm text-[#E9D5FF]/80">
                  When visitors submit the Request a Conversation form, your email notification is
                  sent immediately and entries remain here only until deleted or expired.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {requests.map((item) => (
                  <article
                    key={item.id}
                    className="rounded-2xl border border-[#E9D5FF]/18 bg-[#241044]/90 p-5 shadow-[0_14px_40px_rgba(19,11,38,0.55)]"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E9D5FF]/12 pb-3">
                      <div>
                        <span className="inline-block rounded-lg border border-[#F044A7]/40 bg-[#130B26] px-2.5 py-1 text-xs font-semibold text-[#FFC66D]">
                          {METHOD_LABELS[item.preferredMethod]}
                        </span>
                        <p className="mt-2 text-xs text-[#E9D5FF]/80">
                          Submitted {formatDateTime(item.createdAt)} · Auto-expires{' '}
                          {formatDateTime(item.expiresAt)}
                        </p>
                      </div>

                      <button
                        type="button"
                        disabled={busyId === item.id}
                        onClick={() => void handleDeleteOne(item.id)}
                        className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-lg border border-[#FF795C]/45 bg-[#130B26] px-3 py-1.5 text-xs font-medium text-[#FF795C] hover:border-[#FF795C] hover:text-[#FFF8FC] disabled:opacity-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        {busyId === item.id ? 'Deleting...' : 'Delete'}
                      </button>
                    </div>

                    <dl className="mt-3 grid grid-cols-1 gap-2.5 text-xs text-[#E9D5FF] sm:grid-cols-2 sm:text-sm">
                      <div>
                        <dt className="text-[11px] font-semibold uppercase tracking-wide text-[#E9D5FF]/70">
                          Name / Alias
                        </dt>
                        <dd className="mt-0.5 text-[#FFF8FC]">
                          {item.nameOrAlias || 'Not provided'}
                        </dd>
                      </div>

                      <div>
                        <dt className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-[#E9D5FF]/70">
                          <Mail className="h-3 w-3 text-[#F044A7]" aria-hidden="true" />
                          Reply Email
                        </dt>
                        <dd className="mt-0.5 break-all text-[#FFC66D]">
                          {item.replyEmail || 'Not provided'}
                        </dd>
                      </div>

                      <div>
                        <dt className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-[#E9D5FF]/70">
                          <PhoneCall className="h-3 w-3 text-[#F044A7]" aria-hidden="true" />
                          Callback Phone
                        </dt>
                        <dd className="mt-0.5 text-[#FFF8FC]">
                          {item.callbackPhone || 'Not provided'}
                        </dd>
                      </div>

                      <div>
                        <dt className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-[#E9D5FF]/70">
                          <CalendarClock className="h-3 w-3 text-[#FFC66D]" aria-hidden="true" />
                          Requested Window (Unconfirmed)
                        </dt>
                        <dd className="mt-0.5 text-[#FFF8FC]">
                          {item.preferredDate || 'Flexible date'} · {item.timeWindow}
                          {item.preferredTime ? ` (${item.preferredTime})` : ''} · {item.timezone}
                        </dd>
                      </div>
                    </dl>

                    {item.availabilityNote && (
                      <p className="mt-2.5 text-xs text-[#FFC66D]">
                        Timing note: {item.availabilityNote}
                      </p>
                    )}

                    <div className="mt-3 rounded-xl border border-[#E9D5FF]/12 bg-[#130B26]/75 p-3.5 text-xs leading-relaxed whitespace-pre-wrap break-words text-[#E9D5FF] sm:text-sm">
                      {item.message || 'No written message included.'}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

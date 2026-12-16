import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CalendarClock,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Globe,
  Info,
  Loader2,
  Mail,
  PhoneCall,
  Send,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { siteConfig } from '../config/siteConfig';
import { useComfort } from '../context/ComfortContext';
import {
  ContactApiError,
  ContactServiceConfig,
  SubmitContactRequestResponse,
  fetchContactServiceConfig,
  submitContactRequest,
} from '../services/contactApi';
import { MOOD_OPTIONS } from './EmotionalEntrySection';
import { SceneFactoryContext, ViewportThreeCanvas } from './ViewportThreeCanvas';
import {
  createSchedulerScene,
  SchedulerController,
  TimeWindowPreset,
} from '../three/schedulerScene';
import {
  buildGmailComposeHref,
  buildMailtoHref,
  checkSubmissionAbuseGuard,
  copyTextToClipboard,
  isValidEmailAddress,
  isValidPhoneNumber,
  MAX_SAFE_GMAIL_URL_LENGTH,
  MAX_SAFE_MAILTO_LENGTH,
  sanitizeFormText,
} from '../utils/mailto';

export type ConversationFormat = 'voice' | 'email' | 'either';

interface RequestConversationProps {
  format: ConversationFormat;
  onFormatChange: (format: ConversationFormat) => void;
  selectedMoodId?: string | null;
  onClearMood?: () => void;
  selectedCheckInPrompt?: string | null;
  onClearCheckInPrompt?: () => void;
  carriedWritingNote?: string;
  onClearCarriedWriting?: () => void;
  onOpenVoiceCallInfo: () => void;
  onOpenPrivacyPage: () => void;
}

const FORMAT_LABELS: Record<ConversationFormat, string> = {
  voice: 'Voice Call Preferred',
  email: 'Email Reply Only',
  either: 'Open to Either Voice or Email',
};

const TIME_WINDOWS: Array<{
  id: TimeWindowPreset;
  label: string;
  range: string;
}> = [
  { id: 'morning', label: 'Morning', range: '8 AM – 12 PM' },
  { id: 'afternoon', label: 'Afternoon', range: '12 PM – 4 PM' },
  { id: 'evening', label: 'Evening', range: '4 PM – 8 PM' },
  { id: 'late', label: 'Late Evening', range: '8 PM – 11 PM' },
  { id: 'flexible', label: 'Flexible', range: 'Any calm hour' },
];

const DEFAULT_TIMEZONE = 'Asia/Kolkata';

const COMMON_TIMEZONES = [
  'Asia/Kolkata',
  'UTC',
  'Europe/London',
  'Europe/Berlin',
  'America/New_York',
  'America/Chicago',
  'America/Los_Angeles',
  'Asia/Dubai',
  'Asia/Singapore',
  'Australia/Sydney',
];

function detectBrowserTimezone(): string {
  try {
    const resolved = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (resolved) {
      new Intl.DateTimeFormat('en-US', { timeZone: resolved });
      return resolved;
    }
    return DEFAULT_TIMEZONE;
  } catch {
    return DEFAULT_TIMEZONE;
  }
}

function getLocalTodayIsoInTimezone(timeZone: string): string {
  const now = new Date();
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(now);
    const y = parts.find((p) => p.type === 'year')?.value;
    const m = parts.find((p) => p.type === 'month')?.value;
    const d = parts.find((p) => p.type === 'day')?.value;
    if (y && m && d) return `${y}-${m}-${d}`;
  } catch {
    // Fallback to local clock
  }
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getCurrentMinutesInTimezone(timeZone: string): number {
  const now = new Date();
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(now);
    let hh = Number(parts.find((p) => p.type === 'hour')?.value ?? now.getHours());
    if (hh === 24) hh = 0;
    const mm = Number(parts.find((p) => p.type === 'minute')?.value ?? now.getMinutes());
    return hh * 60 + mm;
  } catch {
    return now.getHours() * 60 + now.getMinutes();
  }
}

function generateRequestSessionId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `creq_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

export function RequestConversation({
  format,
  onFormatChange,
  selectedMoodId = null,
  onClearMood,
  selectedCheckInPrompt = null,
  onClearCheckInPrompt,
  carriedWritingNote = '',
  onClearCarriedWriting,
  onOpenVoiceCallInfo,
  onOpenPrivacyPage,
}: RequestConversationProps) {
  const osReducedMotion = useReducedMotion();
  const { settings } = useComfort();
  const motionPaused = Boolean(osReducedMotion || settings.reduceMotion || settings.simplifiedMode);

  const detectedTz = useMemo(() => detectBrowserTimezone(), []);
  const timezoneChoices = useMemo(() => {
    const set = new Set([detectedTz, DEFAULT_TIMEZONE, ...COMMON_TIMEZONES]);
    return Array.from(set);
  }, [detectedTz]);

  const [alias, setAlias] = useState('');
  const [replyEmail, setReplyEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [preferredDate, setPreferredDate] = useState('');
  const [preferredTime, setPreferredTime] = useState('');
  const [timeWindow, setTimeWindow] = useState<TimeWindowPreset>('flexible');
  const [timezone, setTimezone] = useState(detectedTz);
  const [availability, setAvailability] = useState('');
  const [message, setMessage] = useState('');
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [honeypot, setHoneypot] = useState('');

  const todayIso = useMemo(() => getLocalTodayIsoInTimezone(timezone), [timezone]);

  const [serviceConfig, setServiceConfig] = useState<ContactServiceConfig | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submissionSuccess, setSubmissionSuccess] = useState<SubmitContactRequestResponse | null>(
    null
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [manualFallbackDraft, setManualFallbackDraft] = useState<{
    mailtoHref: string;
    gmailHref: string;
    subject: string;
    body: string;
    exceedsMailtoLimit: boolean;
    exceedsGmailLimit: boolean;
  } | null>(null);
  const [copiedTarget, setCopiedTarget] = useState<'inbox' | 'draft' | null>(null);

  const schedulerSceneRef = useRef<SchedulerController | null>(null);
  const selectedMood = MOOD_OPTIONS.find((item) => item.id === selectedMoodId) ?? null;
  const mountedAtRef = useRef<number>(Date.now());
  const lastSubmittedAtRef = useRef<number | null>(null);
  const contactSessionIdRef = useRef<string>(generateRequestSessionId());

  useEffect(() => {
    const controller = new AbortController();
    fetchContactServiceConfig(controller.signal)
      .then((cfg) => setServiceConfig(cfg))
      .catch(() => {
        // Handled cleanly on submit if server is unreachable
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (carriedWritingNote.trim().length > 0) {
      setMessage(carriedWritingNote.slice(0, 2500));
    }
  }, [carriedWritingNote]);

  const handleCreateSchedulerScene = useCallback(
    (ctx: SceneFactoryContext) => createSchedulerScene(ctx.renderer, ctx),
    []
  );

  const clearFeedbackState = () => {
    if (errorMessage) setErrorMessage(null);
    if (submissionSuccess) setSubmissionSuccess(null);
    if (manualFallbackDraft) setManualFallbackDraft(null);
  };

  const handleSelectWindow = (preset: TimeWindowPreset) => {
    setTimeWindow(preset);
    schedulerSceneRef.current?.setTimeWindow(preset);
    clearFeedbackState();
  };

  const buildManualDraft = (cleanValues: {
    trimmedAlias: string;
    trimmedReplyEmail: string;
    trimmedPhone: string;
    cleanDate: string;
    cleanTime: string;
    cleanTz: string;
    trimmedAvailability: string;
    trimmedMessage: string;
  }) => {
    const selectedWindowInfo = TIME_WINDOWS.find((w) => w.id === timeWindow);
    const windowSummary = selectedWindowInfo
      ? `${selectedWindowInfo.label} (${selectedWindowInfo.range})`
      : 'Flexible';
    const subject =
      format === 'voice'
        ? 'UNHEARD Listening Request — Voice Call Callback'
        : format === 'email'
          ? 'UNHEARD Listening Request — Email Exchange'
          : 'UNHEARD Listening Request — Open to Voice or Email';

    const body = [
      'Hello,',
      '',
      'I am reaching out through UNHEARD – A Voice That Listens.',
      '',
      `Name / Alias: ${cleanValues.trimmedAlias || 'Left blank (optional)'}`,
      ...(cleanValues.trimmedReplyEmail
        ? [`Preferred Reply Email: ${cleanValues.trimmedReplyEmail}`]
        : []),
      `Conversation Preference: ${FORMAT_LABELS[format]}`,
      `Callback Phone Number (Optional): ${
        format === 'email'
          ? 'Not needed (Email reply only)'
          : cleanValues.trimmedPhone || 'Not provided'
      }`,
      `Preferred Date (unconfirmed request): ${cleanValues.cleanDate || 'Flexible / not specified'}`,
      `Preferred Time Window (unconfirmed request): ${windowSummary}${
        cleanValues.cleanTime ? ` · Specific time: ${cleanValues.cleanTime}` : ''
      }`,
      `Timezone: ${cleanValues.cleanTz}`,
      ...(cleanValues.trimmedAvailability
        ? [`Additional Timing Note: ${cleanValues.trimmedAvailability}`]
        : []),
      '',
      'Short note:',
      cleanValues.trimmedMessage || 'No written note included.',
      '',
      '---',
      'Preferred time is a request, not a confirmed appointment.',
    ].join('\n');

    const mailtoHref = buildMailtoHref({ to: siteConfig.contactEmail, subject, body });
    const gmailHref = buildGmailComposeHref({ to: siteConfig.contactEmail, subject, body });
    return {
      mailtoHref,
      gmailHref,
      subject,
      body,
      exceedsMailtoLimit: mailtoHref.length > MAX_SAFE_MAILTO_LENGTH,
      exceedsGmailLimit: gmailHref.length > MAX_SAFE_GMAIL_URL_LENGTH,
    };
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    setErrorMessage(null);
    setSubmissionSuccess(null);
    setManualFallbackDraft(null);

    const trimmedAlias = sanitizeFormText(alias).slice(0, 80);
    const trimmedReplyEmail = sanitizeFormText(replyEmail).slice(0, 140);
    const trimmedPhone = sanitizeFormText(phone).slice(0, 28);
    const cleanDate = sanitizeFormText(preferredDate).slice(0, 20);
    const cleanTime = sanitizeFormText(preferredTime).slice(0, 20);
    const cleanTz = sanitizeFormText(timezone).slice(0, 80) || DEFAULT_TIMEZONE;
    const trimmedAvailability = sanitizeFormText(availability).slice(0, 120);
    const trimmedMessage = sanitizeFormText(message).slice(0, 2500);

    const guardError = checkSubmissionAbuseGuard({
      text: `${trimmedAlias} ${trimmedReplyEmail} ${trimmedPhone} ${cleanDate} ${cleanTime} ${cleanTz} ${trimmedAvailability} ${trimmedMessage}`,
      honeypot,
      mountedAtMs: mountedAtRef.current,
      lastSubmittedAtMs: lastSubmittedAtRef.current,
    });
    if (guardError) {
      setErrorMessage(guardError);
      return;
    }

    try {
      new Intl.DateTimeFormat('en-US', { timeZone: cleanTz });
    } catch {
      setErrorMessage('Please select a valid timezone.');
      document.getElementById('request-timezone')?.focus();
      return;
    }

    if (trimmedReplyEmail.length > 0 && !isValidEmailAddress(trimmedReplyEmail)) {
      setErrorMessage('Please enter a valid reply email address, or clear it if not needed.');
      document.getElementById('request-reply-email')?.focus();
      return;
    }

    if (format === 'email' && trimmedReplyEmail.length === 0) {
      setErrorMessage(
        'Please enter your reply email address so UNHEARD can write back to you. No phone number is needed.'
      );
      document.getElementById('request-reply-email')?.focus();
      return;
    }

    if (format !== 'email' && trimmedPhone.length > 0 && !isValidPhoneNumber(trimmedPhone)) {
      setErrorMessage(
        'If you enter a callback phone number, please use 7–16 digits (e.g., +91 98XXX XXXXX), or leave it blank.'
      );
      document.getElementById('request-phone')?.focus();
      return;
    }

    if (format !== 'email' && trimmedReplyEmail.length === 0 && trimmedPhone.length === 0) {
      setErrorMessage(
        'Please include either a reply email address or an optional callback phone number so UNHEARD knows how to reach you.'
      );
      document.getElementById('request-reply-email')?.focus();
      return;
    }

    const currentToday = getLocalTodayIsoInTimezone(cleanTz);
    if (cleanDate) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDate) || cleanDate < currentToday) {
        setErrorMessage(
          'Please pick today or a future date in your selected timezone for your conversation request.'
        );
        document.getElementById('request-date')?.focus();
        return;
      }
      if (cleanDate === currentToday && cleanTime && /^\d{2}:\d{2}$/.test(cleanTime)) {
        const [hh, mm] = cleanTime.split(':').map(Number);
        const selectedMinutes = hh * 60 + mm;
        const currentMinutes = getCurrentMinutesInTimezone(cleanTz);
        if (selectedMinutes < currentMinutes - 1) {
          setErrorMessage(
            'That time has already passed today in your selected timezone. Please choose an upcoming time or leave the specific time blank.'
          );
          document.getElementById('request-time')?.focus();
          return;
        }
      }
    }

    if (!consentAccepted) {
      setErrorMessage(
        'Please check the consent box confirming you are asking UNHEARD to contact you using the details you provided.'
      );
      document.getElementById('request-consent-checkbox')?.focus();
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await submitContactRequest(
        {
          preferredMethod: format,
          callbackPhone: format === 'email' ? '' : trimmedPhone,
          nameOrAlias: trimmedAlias,
          replyEmail: trimmedReplyEmail,
          preferredDate: cleanDate,
          preferredTime: cleanTime,
          timeWindow,
          timezone: cleanTz,
          availabilityNote: trimmedAvailability,
          message: trimmedMessage,
          consentAccepted: true,
          website: honeypot,
          formElapsedMs: Date.now() - mountedAtRef.current,
        },
        contactSessionIdRef.current
      );

      lastSubmittedAtRef.current = Date.now();
      setSubmissionSuccess(response);

      // Clear submitted personal fields from client state after confirmed backend delivery
      setAlias('');
      setReplyEmail('');
      setPhone('');
      setPreferredDate('');
      setPreferredTime('');
      setAvailability('');
      setMessage('');
      setConsentAccepted(false);
      onClearCarriedWriting?.();
    } catch (err) {
      if (err instanceof ContactApiError && err.code === 'EMAIL_NOT_CONFIGURED') {
        setErrorMessage(
          `${err.message} If you prefer, you can still prepare a manual email using your own email app below.`
        );
        setManualFallbackDraft(
          buildManualDraft({
            trimmedAlias,
            trimmedReplyEmail,
            trimmedPhone,
            cleanDate,
            cleanTime,
            cleanTz,
            trimmedAvailability,
            trimmedMessage,
          })
        );
      } else {
        setErrorMessage(
          err instanceof Error
            ? err.message
            : 'Unable to submit your conversation request right now. Your inputs have been preserved—please try again.'
        );
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCopy = async (target: 'inbox' | 'draft', text: string) => {
    const ok = await copyTextToClipboard(text);
    if (ok) {
      setCopiedTarget(target);
      window.setTimeout(() => setCopiedTarget(null), 2500);
    } else {
      setErrorMessage('Clipboard access was unavailable. Please select and copy the text manually.');
    }
  };

  const handleReset = () => {
    setAlias('');
    setReplyEmail('');
    setPhone('');
    setPreferredDate('');
    setPreferredTime('');
    setTimeWindow('flexible');
    setTimezone(detectedTz);
    setAvailability('');
    setMessage('');
    setConsentAccepted(false);
    setSubmissionSuccess(null);
    setManualFallbackDraft(null);
    setErrorMessage(null);
    onClearCheckInPrompt?.();
    onClearCarriedWriting?.();
  };

  const expectedResponseMessage =
    serviceConfig?.expectedResponseTime || siteConfig.typicalReplyWindow;

  return (
    <section
      id="request-conversation"
      aria-labelledby="request-heading"
      className="bg-lavender-mist border-b border-[#E9D5FF]/12 py-12 sm:py-16"
    >
      <motion.div
        initial={motionPaused ? false : { opacity: 0, y: 14 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 'some' }}
        transition={{ duration: 0.44, ease: [0.16, 1, 0.3, 1] }}
        className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8"
      >
        <div className="max-w-2xl">
          <p className="text-sm font-medium text-[#F044A7]">Conversation Request</p>
          <h2
            id="request-heading"
            className="mt-1.5 font-display text-2xl font-medium tracking-tight text-[#FFF8FC] sm:text-4xl"
          >
            Let&apos;s find a time to talk.
          </h2>
          <p className="mt-2.5 text-sm leading-relaxed text-[#E9D5FF] sm:text-base">
            No account, real name, or mandatory phone number required. Submit a private request
            directly to UNHEARD—your preferred time is a request, not a confirmed appointment.
          </p>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-6 lg:mt-8 lg:grid-cols-12 lg:gap-10">
          {/* Guidance & 3D Scheduler Column */}
          <div className="order-2 space-y-5 lg:order-1 lg:col-span-5">
            <div className="overflow-hidden rounded-2xl border border-[#F044A7]/25 bg-[#130B26]/85 shadow-[0_20px_54px_rgba(19,11,38,0.6)]">
              <ViewportThreeCanvas<SchedulerController>
                createScene={handleCreateSchedulerScene}
                interactive
                ariaLabel="3D translucent glass calendar tablet and floating glowing glass clock with slowly orbiting hands surrounded by aurora time rings."
                onControllerReady={(ctrl) => {
                  schedulerSceneRef.current = ctrl;
                  ctrl?.setTimeWindow(timeWindow);
                }}
                className="h-[240px] w-full sm:h-[280px]"
              />
              <div className="border-t border-[#E9D5FF]/12 bg-[#241044]/85 px-4 py-3 text-xs leading-relaxed text-[#FFC66D]">
                <p className="flex items-start gap-2 font-medium">
                  <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#F044A7]" aria-hidden="true" />
                  <span>
                    Your preferred time is a request, not a confirmed appointment. UNHEARD will
                    reply to confirm availability.
                  </span>
                </p>
              </div>
            </div>

            <div className="rounded-2xl border border-[#E9D5FF]/15 bg-[#241044]/88 p-5 sm:p-6">
              <h3 className="font-display text-lg font-medium text-[#FFF8FC]">
                Prefer speaking over the phone?
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#E9D5FF]">
                A phone number is never required for email-only requests. If you would like a
                private callback, include your number in the request—UNHEARD never exposes the
                owner&apos;s personal phone number or places automatic calls.
              </p>
              <button
                type="button"
                onClick={onOpenVoiceCallInfo}
                className="mt-4 inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-[#E9D5FF]/20 bg-[#130B26]/85 px-4 py-2 text-sm font-medium text-[#FFF8FC] transition-colors hover:border-[#F044A7]/60 hover:text-[#FFC66D] sm:w-auto"
              >
                <PhoneCall className="h-4 w-4 text-[#F044A7]" aria-hidden="true" />
                How Voice Calls Work
              </button>
            </div>

            <div className="rounded-2xl border border-[#F044A7]/28 bg-[#241044]/90 p-5 sm:p-6">
              <div className="flex items-start gap-3">
                <Info className="mt-0.5 h-5 w-5 shrink-0 text-[#FFC66D]" aria-hidden="true" />
                <div className="min-w-0 space-y-2.5 text-sm leading-relaxed text-[#E9D5FF]">
                  <p className="font-semibold text-[#FFF8FC]">What happens when you submit</p>
                  <p>
                    Only the contact-request details you enter in this form are sent over HTTPS to
                    UNHEARD&apos;s server so an email notification reaches the owner
                    {serviceConfig?.ownerQueueEnabled
                      ? ` (and kept in a restricted, owner-only inbox for up to ${serviceConfig.retentionDays} days unless deleted sooner)`
                      : ''}
                    . AI chats, voice audio, &ldquo;Let It Out&rdquo; writing, and mood check-ins
                    are never saved with your request.
                  </p>
                  {isValidEmailAddress(siteConfig.contactEmail) && (
                    <div className="pt-0.5">
                      <button
                        type="button"
                        onClick={() => handleCopy('inbox', siteConfig.contactEmail)}
                        className="inline-flex min-h-[40px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[#E9D5FF]/20 bg-[#130B26]/85 px-3.5 py-2 text-xs font-medium text-[#FFF8FC] transition-colors hover:border-[#F044A7]/60 sm:w-auto"
                      >
                        {copiedTarget === 'inbox' ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-[#FFC66D]" aria-hidden="true" />
                            Email Address Copied
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5 text-[#F044A7]" aria-hidden="true" />
                            Copy Public Email ({siteConfig.contactEmail})
                          </>
                        )}
                      </button>
                    </div>
                  )}
                  <p className="text-xs text-[#E9D5FF]/78">
                    <a
                      href="/privacy-safety"
                      onClick={(e) => {
                        e.preventDefault();
                        onOpenPrivacyPage();
                      }}
                      className="cursor-pointer font-medium text-[#FF795C] underline underline-offset-4 hover:text-[#FFF8FC]"
                    >
                      Read full Privacy &amp; Safety details
                    </a>
                  </p>
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-[#FF795C]/30 bg-[#130B26]/90 p-5 text-[#FFF8FC] sm:p-6">
              <div className="flex items-start gap-3">
                <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-[#FF795C]" aria-hidden="true" />
                <div className="space-y-2 text-sm leading-relaxed">
                  <p className="font-semibold text-[#FFF8FC]">Need urgent help?</p>
                  <p className="text-xs leading-relaxed text-[#E9D5FF] sm:text-sm">
                    UNHEARD provides peer listening, not professional therapy, and cannot manage
                    mental health emergencies or guarantee immediate replies. If you are in
                    immediate danger, contact local emergency services (112 / 911 / 999).
                  </p>
                  <a
                    href="#emergency-guidance"
                    className="inline-flex min-h-[40px] items-center text-xs font-medium text-[#FFC66D] underline underline-offset-4 hover:text-[#FFF8FC] sm:text-sm"
                  >
                    View India &amp; International Emergency Helplines
                  </a>
                </div>
              </div>
            </div>
          </div>

          {/* Interactive Contact Request Form */}
          <div className="order-1 lg:order-2 lg:col-span-7">
            <div className="rounded-2xl border border-[#E9D5FF]/16 bg-[#241044]/92 p-5 shadow-[0_24px_64px_rgba(19,11,38,0.68)] sm:p-7">
              {serviceConfig && !serviceConfig.emailConfigured && (
                <div
                  role="status"
                  className="mb-5 rounded-xl border border-[#FFC66D]/45 bg-[#130B26]/90 p-4 text-xs leading-relaxed text-[#FFF8FC] sm:text-sm"
                >
                  <p className="font-semibold text-[#FFC66D]">
                    Automatic server email delivery is not configured yet
                  </p>
                  <p className="mt-1 text-[#E9D5FF]">
                    This server does not have email provider secrets configured yet, so submitting
                    this form cannot notify the owner automatically. If you try to submit, the
                    server will report an error and offer a manual draft for your own email app.
                  </p>
                </div>
              )}

              <form onSubmit={(e) => void handleSubmit(e)} noValidate className="space-y-5">
                {(selectedMood || selectedCheckInPrompt || carriedWritingNote.trim().length > 0) && (
                  <div className="space-y-2">
                    {selectedMood && (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#F044A7]/35 bg-[#130B26]/82 px-3.5 py-2.5 text-xs text-[#E9D5FF]">
                        <span>
                          Session check-in (stays on this device only):{' '}
                          <strong className="font-semibold text-[#FFC66D]">
                            {selectedMood.label}
                          </strong>
                          {selectedCheckInPrompt && (
                            <span className="text-[#E9D5FF]/90">
                              {' '}
                              · &ldquo;{selectedCheckInPrompt}&rdquo;
                            </span>
                          )}
                        </span>
                        {onClearMood && (
                          <button
                            type="button"
                            onClick={() => {
                              onClearMood();
                              onClearCheckInPrompt?.();
                            }}
                            className="inline-flex min-h-[32px] cursor-pointer items-center gap-1 text-xs font-medium text-[#FF795C] hover:text-[#FFF8FC]"
                          >
                            <X className="h-3.5 w-3.5" aria-hidden="true" />
                            Remove
                          </button>
                        )}
                      </div>
                    )}

                    {carriedWritingNote.trim().length > 0 && (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#8B5CF6]/40 bg-[#130B26]/82 px-3.5 py-2.5 text-xs text-[#E9D5FF]">
                        <span className="flex items-center gap-1.5">
                          <Sparkles className="h-3.5 w-3.5 text-[#FFC66D]" aria-hidden="true" />
                          Pre-filled into the editable note below from{' '}
                          <strong className="text-[#FFF8FC]">Let It Out</strong>
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setMessage('');
                            onClearCarriedWriting?.();
                            clearFeedbackState();
                          }}
                          className="inline-flex min-h-[32px] cursor-pointer items-center gap-1 text-xs font-medium text-[#FF795C] hover:text-[#FFF8FC]"
                        >
                          <X className="h-3.5 w-3.5" aria-hidden="true" />
                          Clear carried note
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* Honeypot anti-spam field */}
                <div className="sr-only" aria-hidden="true">
                  <label htmlFor="website-field">Leave this field blank</label>
                  <input
                    id="website-field"
                    name="website"
                    type="text"
                    tabIndex={-1}
                    autoComplete="off"
                    value={honeypot}
                    onChange={(e) => setHoneypot(e.target.value)}
                  />
                </div>

                {/* Step 1: Format Selection */}
                <fieldset>
                  <legend className="text-sm font-semibold text-[#FFF8FC]">
                    1. Preferred conversation method
                  </legend>
                  <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-3">
                    {(
                      [
                        { id: 'voice', label: 'Voice Call Preferred' },
                        { id: 'email', label: 'Email Reply Only' },
                        { id: 'either', label: 'Open to Either' },
                      ] as const
                    ).map((option) => {
                      const active = format === option.id;
                      return (
                        <button
                          key={option.id}
                          type="button"
                          onClick={() => {
                            onFormatChange(option.id);
                            clearFeedbackState();
                          }}
                          aria-pressed={active}
                          className={`min-h-[44px] cursor-pointer rounded-lg border px-3 py-2 text-sm font-medium transition-all sm:px-2.5 sm:text-xs xl:text-sm ${
                            active
                              ? 'bg-aurora-cta border-transparent font-semibold text-[#130B26] shadow-[0_0_20px_rgba(240,68,167,0.4)]'
                              : 'border-[#E9D5FF]/18 bg-[#130B26]/80 text-[#E9D5FF] hover:border-[#F044A7]/55 hover:text-[#FFF8FC]'
                          }`}
                        >
                          {option.label}
                        </button>
                      );
                    })}
                  </div>
                </fieldset>

                {/* Callback Phone Number — ALWAYS OPTIONAL */}
                <AnimatePresence initial={false}>
                  {format !== 'email' && (
                    <motion.div
                      key="callback-phone-field"
                      initial={motionPaused ? false : { opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={motionPaused ? undefined : { opacity: 0, height: 0 }}
                      transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                      className="overflow-hidden"
                    >
                      <label
                        htmlFor="request-phone"
                        className="block text-sm font-semibold text-[#FFF8FC]"
                      >
                        2. Callback phone number{' '}
                        <span className="font-normal text-[#FFC66D]">
                          (Optional — include if you want a private call back)
                        </span>
                      </label>
                      <input
                        id="request-phone"
                        aria-describedby="request-phone-hint"
                        type="tel"
                        inputMode="tel"
                        autoComplete="tel"
                        value={phone}
                        onChange={(e) => {
                          setPhone(e.target.value);
                          clearFeedbackState();
                        }}
                        placeholder="Optional, e.g., +91 98XXX XXXXX (or leave blank & enter reply email)"
                        maxLength={28}
                        className="mt-1.5 min-h-[44px] w-full rounded-lg border border-[#E9D5FF]/20 bg-[#130B26]/88 px-3.5 py-2 text-base text-[#FFF8FC] placeholder:text-[#E9D5FF]/50 focus:border-[#F044A7] sm:text-sm"
                      />
                      <p id="request-phone-hint" className="mt-1.5 text-xs text-[#E9D5FF]/78">
                        Phone numbers are optional—if you leave this blank, enter a reply email
                        below so UNHEARD can contact you to coordinate.
                      </p>
                    </motion.div>
                  )}
                </AnimatePresence>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="request-alias"
                      className="block text-sm font-medium text-[#FFF8FC]"
                    >
                      Nickname / name <span className="font-normal text-[#E9D5FF]/75">(optional)</span>
                    </label>
                    <input
                      id="request-alias"
                      aria-describedby="request-alias-hint"
                      type="text"
                      autoComplete="off"
                      value={alias}
                      onChange={(e) => {
                        setAlias(e.target.value);
                        clearFeedbackState();
                      }}
                      placeholder="Leave blank or enter a nickname"
                      maxLength={80}
                      className="mt-1.5 min-h-[44px] w-full rounded-lg border border-[#E9D5FF]/20 bg-[#130B26]/88 px-3.5 py-2 text-base text-[#FFF8FC] placeholder:text-[#E9D5FF]/50 focus:border-[#F044A7] sm:text-sm"
                    />
                    <p id="request-alias-hint" className="mt-1.5 text-xs text-[#E9D5FF]/78">
                      No real name needed.
                    </p>
                  </div>

                  <div>
                    <label
                      htmlFor="request-reply-email"
                      className="block text-sm font-medium text-[#FFF8FC]"
                    >
                      Reply email address{' '}
                      <span className="font-normal text-[#FFC66D]">
                        {format === 'email' ? '(required for email reply)' : '(optional if phone entered)'}
                      </span>
                    </label>
                    <input
                      id="request-reply-email"
                      aria-describedby="request-reply-email-hint"
                      type="email"
                      autoComplete="email"
                      required={format === 'email'}
                      value={replyEmail}
                      onChange={(e) => {
                        setReplyEmail(e.target.value);
                        clearFeedbackState();
                      }}
                      placeholder={
                        format === 'email' ? 'you@example.com' : 'you@example.com (optional)'
                      }
                      maxLength={140}
                      className="mt-1.5 min-h-[44px] w-full rounded-lg border border-[#E9D5FF]/20 bg-[#130B26]/88 px-3.5 py-2 text-base text-[#FFF8FC] placeholder:text-[#E9D5FF]/50 focus:border-[#F044A7] sm:text-sm"
                    />
                    <p id="request-reply-email-hint" className="mt-1.5 text-xs text-[#E9D5FF]/78">
                      Used only so the owner can reply to your request.
                    </p>
                  </div>
                </div>

                {/* Preferred Scheduling & Time-of-Day Preference */}
                <fieldset className="space-y-4 rounded-xl border border-[#E9D5FF]/15 bg-[#130B26]/68 p-4">
                  <legend className="flex items-center gap-1.5 px-1 text-sm font-medium text-[#FFF8FC]">
                    <CalendarClock className="h-4 w-4 text-[#FFC66D]" aria-hidden="true" />
                    Preferred Time &amp; Date{' '}
                    <span className="font-normal text-[#E9D5FF]/75">(optional · unconfirmed)</span>
                  </legend>

                  <div>
                    <p className="text-xs font-medium text-[#E9D5FF]">Time-of-day preference</p>
                    <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-5">
                      {TIME_WINDOWS.map((win) => {
                        const selected = timeWindow === win.id;
                        return (
                          <button
                            key={win.id}
                            type="button"
                            onClick={() => handleSelectWindow(win.id)}
                            aria-pressed={selected}
                            className={`relative cursor-pointer rounded-lg border px-2.5 py-2 text-left transition-all ${
                              selected
                                ? 'border-[#FFC66D]/75 bg-[#241044] text-[#FFF8FC] shadow-[0_0_16px_rgba(240,68,167,0.3)]'
                                : 'border-[#E9D5FF]/15 bg-[#130B26]/75 text-[#E9D5FF] hover:border-[#F044A7]/50'
                            }`}
                          >
                            <span className="block text-xs font-semibold text-[#FFF8FC]">
                              {win.label}
                            </span>
                            <span className="mt-0.5 block text-[10px] text-[#E9D5FF]/75">
                              {win.range}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <label
                        htmlFor="request-date"
                        className="block text-xs font-medium text-[#E9D5FF]"
                      >
                        Preferred date
                      </label>
                      <input
                        id="request-date"
                        type="date"
                        min={todayIso}
                        value={preferredDate}
                        onChange={(e) => {
                          setPreferredDate(e.target.value);
                          clearFeedbackState();
                        }}
                        className="mt-1 min-h-[44px] w-full rounded-lg border border-[#E9D5FF]/20 bg-[#130B26] px-3 py-2 text-base text-[#FFF8FC] [color-scheme:dark] focus:border-[#F044A7] sm:text-sm"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="request-time"
                        className="block text-xs font-medium text-[#E9D5FF]"
                      >
                        Preferred time (optional)
                      </label>
                      <input
                        id="request-time"
                        type="time"
                        value={preferredTime}
                        onChange={(e) => {
                          setPreferredTime(e.target.value);
                          clearFeedbackState();
                        }}
                        className="mt-1 min-h-[44px] w-full rounded-lg border border-[#E9D5FF]/20 bg-[#130B26] px-3 py-2 text-base text-[#FFF8FC] [color-scheme:dark] focus:border-[#F044A7] sm:text-sm"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="request-timezone"
                        className="flex items-center gap-1 text-xs font-medium text-[#E9D5FF]"
                      >
                        <Globe className="h-3 w-3 text-[#FFC66D]" aria-hidden="true" />
                        Timezone
                      </label>
                      <select
                        id="request-timezone"
                        value={timezone}
                        onChange={(e) => {
                          setTimezone(e.target.value);
                          clearFeedbackState();
                        }}
                        className="mt-1 min-h-[44px] w-full rounded-lg border border-[#E9D5FF]/20 bg-[#130B26] px-2.5 py-2 text-sm text-[#FFF8FC] focus:border-[#F044A7]"
                      >
                        {timezoneChoices.map((tz) => (
                          <option key={tz} value={tz}>
                            {tz}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="request-availability"
                      className="block text-xs font-medium text-[#E9D5FF]"
                    >
                      Additional timing note (optional)
                    </label>
                    <input
                      id="request-availability"
                      type="text"
                      autoComplete="off"
                      value={availability}
                      onChange={(e) => {
                        setAvailability(e.target.value);
                        clearFeedbackState();
                      }}
                      placeholder="e.g., Weekdays after 7 PM work best, or weekends anytime"
                      maxLength={120}
                      className="mt-1 min-h-[40px] w-full rounded-lg border border-[#E9D5FF]/20 bg-[#130B26] px-3 py-1.5 text-sm text-[#FFF8FC] placeholder:text-[#E9D5FF]/45 focus:border-[#F044A7]"
                    />
                  </div>

                  <p className="rounded-lg border border-[#FFC66D]/25 bg-[#241044]/65 px-3 py-2 text-xs leading-relaxed text-[#FFC66D]">
                    Your preferred time is a request, not a confirmed appointment. UNHEARD will reply
                    to confirm availability.
                  </p>
                </fieldset>

                <div>
                  <div className="flex items-baseline justify-between gap-2">
                    <label
                      htmlFor="request-message"
                      className="block text-sm font-semibold text-[#FFF8FC]"
                    >
                      {format === 'email' ? '2.' : '3.'} Short message{' '}
                      <span className="font-normal text-[#E9D5FF]/75">(optional)</span>
                    </label>
                    <span className="text-xs text-[#E9D5FF]/75 tabular-nums">
                      {message.length}/2500
                    </span>
                  </div>
                  <p id="request-message-hint" className="mt-1 text-xs leading-relaxed text-[#E9D5FF]/78">
                    Leave blank if words feel hard right now, though a short note helps UNHEARD
                    understand. Never enter passwords, bank details, or private IDs.
                  </p>
                  <textarea
                    id="request-message"
                    aria-describedby="request-message-hint"
                    rows={4}
                    value={message}
                    onChange={(e) => {
                      setMessage(e.target.value);
                      clearFeedbackState();
                    }}
                    placeholder="Share a sentence or two if you'd like, or leave blank..."
                    maxLength={2500}
                    className="mt-2 w-full rounded-lg border border-[#E9D5FF]/20 bg-[#130B26]/88 px-3.5 py-2.5 text-base leading-relaxed text-[#FFF8FC] placeholder:text-[#E9D5FF]/50 focus:border-[#F044A7] sm:text-sm"
                  />
                </div>

                {/* Required Consent Checkbox */}
                <div className="rounded-xl border border-[#E9D5FF]/15 bg-[#130B26]/74 p-4">
                  <label className="flex cursor-pointer items-start gap-3">
                    <input
                      id="request-consent-checkbox"
                      type="checkbox"
                      required
                      checked={consentAccepted}
                      onChange={(e) => {
                        setConsentAccepted(e.target.checked);
                        clearFeedbackState();
                      }}
                      className="mt-1 h-5 w-5 shrink-0 rounded border-[#E9D5FF]/35 bg-[#130B26] accent-[#F044A7] sm:h-4 sm:w-4"
                    />
                    <span className="text-xs leading-relaxed text-[#E9D5FF] sm:text-sm">
                      I am asking the UNHEARD owner to contact me using the details I provided
                      above. I understand that{' '}
                      <strong className="font-semibold text-[#FFF8FC]">
                        my submitted request details are emailed to the owner
                        {serviceConfig?.ownerQueueEnabled
                          ? ` (and temporarily stored for up to ${serviceConfig.retentionDays} days in the owner's restricted inbox)`
                          : ''}
                      </strong>
                      , that my preferred time is a request rather than a confirmed appointment, and
                      that a phone number is never required for email-only requests.
                    </span>
                  </label>
                </div>

                {/* Error Message */}
                {errorMessage && (
                  <div
                    role="alert"
                    aria-live="polite"
                    className="flex items-start gap-2.5 rounded-xl border border-[#FF795C]/50 bg-[#130B26]/95 p-3.5 text-sm text-[#FFE4DF]"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#FFC66D]" aria-hidden="true" />
                    <span>{errorMessage}</span>
                  </div>
                )}

                <div className="flex flex-col items-stretch gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-4">
                  <motion.button
                    type="submit"
                    disabled={isSubmitting}
                    whileHover={motionPaused || isSubmitting ? undefined : { y: -2, scale: 1.01 }}
                    whileTap={motionPaused || isSubmitting ? undefined : { scale: 0.985 }}
                    transition={{ type: 'spring', stiffness: 420, damping: 24 }}
                    className="bg-aurora-cta inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-lg px-6 py-3 text-sm font-semibold text-[#130B26] shadow-[0_0_28px_rgba(240,68,167,0.44)] transition-shadow hover:shadow-[0_0_36px_rgba(255,121,92,0.62)] disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
                  >
                    {isSubmitting ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                        Sending Request...
                      </>
                    ) : (
                      <>
                        <Send className="h-4 w-4" aria-hidden="true" />
                        Send Conversation Request
                      </>
                    )}
                  </motion.button>

                  <span className="text-center text-xs leading-relaxed text-[#E9D5FF]/78 sm:text-left">
                    {expectedResponseMessage}
                  </span>
                </div>
              </form>

              {/* Confirmed Backend Submission State */}
              {submissionSuccess && (
                <div
                  role="status"
                  aria-live="polite"
                  className="mt-6 rounded-xl border border-[#FFC66D]/55 bg-[#130B26]/92 p-5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <CheckCircle2
                        className="mt-0.5 h-5 w-5 shrink-0 text-[#FFC66D]"
                        aria-hidden="true"
                      />
                      <div>
                        <p className="text-sm font-semibold text-[#FFF8FC] sm:text-base">
                          Conversation request sent to UNHEARD
                        </p>
                        <p className="mt-1 text-xs leading-relaxed text-[#E9D5FF] sm:text-sm">
                          {submissionSuccess.message}
                        </p>
                        <p className="mt-2 text-xs text-[#FFC66D]">
                          Expected response: {submissionSuccess.expectedResponseTime}
                        </p>
                        <p className="mt-1 text-[11px] text-[#E9D5FF]/75">
                          Reference ID: <code>{submissionSuccess.requestId}</code>
                          {submissionSuccess.storedInOwnerQueue && submissionSuccess.expiresAt
                            ? ` · Auto-deletes after ${submissionSuccess.retentionDays} days`
                            : ' · Delivered via email notification (not saved to a database)'}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleReset}
                      className="min-h-[36px] shrink-0 cursor-pointer text-xs font-medium text-[#FFC66D] underline underline-offset-4 hover:text-[#FFF8FC]"
                    >
                      New request
                    </button>
                  </div>
                </div>
              )}

              {/* Honest Manual Email Fallback ONLY when server email delivery is unconfigured */}
              {manualFallbackDraft && (
                <div
                  aria-live="polite"
                  className="mt-6 rounded-xl border border-[#F044A7]/40 bg-[#130B26]/90 p-4 sm:p-5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-[#FFF8FC]">
                        Optional manual fallback: send using your own email app
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-[#E9D5FF]">
                        Because automatic server email delivery is not configured yet, your request
                        was <strong className="text-[#FFF8FC]">not</strong> submitted. You can open
                        a pre-filled draft to{' '}
                        <span className="break-all text-[#FFC66D]">{siteConfig.contactEmail}</span>{' '}
                        in your own email app instead.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleReset}
                      className="min-h-[36px] cursor-pointer text-xs font-medium text-[#FFC66D] underline underline-offset-4 hover:text-[#FFF8FC]"
                    >
                      Clear form
                    </button>
                  </div>

                  <div className="mt-4 flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:gap-3">
                    {!manualFallbackDraft.exceedsGmailLimit && (
                      <a
                        href={manualFallbackDraft.gmailHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="bg-aurora-cta inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold text-[#130B26] sm:min-h-[40px] sm:w-auto"
                      >
                        <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                        Open Gmail Compose
                      </a>
                    )}

                    {!manualFallbackDraft.exceedsMailtoLimit && (
                      <a
                        href={manualFallbackDraft.mailtoHref}
                        className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-lg border border-[#E9D5FF]/20 bg-[#241044] px-3.5 py-2 text-xs font-medium text-[#FFF8FC] hover:border-[#F044A7]/60 sm:min-h-[40px] sm:w-auto"
                      >
                        Other Mail App
                      </a>
                    )}

                    <button
                      type="button"
                      onClick={() =>
                        void handleCopy(
                          'draft',
                          `Subject: ${manualFallbackDraft.subject}\n\n${manualFallbackDraft.body}`
                        )
                      }
                      className="inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[#E9D5FF]/20 bg-[#241044] px-3.5 py-2 text-xs font-medium text-[#FFF8FC] hover:border-[#F044A7]/60 sm:min-h-[40px] sm:w-auto"
                    >
                      {copiedTarget === 'draft' ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-[#FFC66D]" aria-hidden="true" />
                          Message Draft Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5 text-[#F044A7]" aria-hidden="true" />
                          Copy Message Draft
                        </>
                      )}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </motion.div>
    </section>
  );
}

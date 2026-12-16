import { useRef, useState, FormEvent } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  ExternalLink,
  HeartHandshake,
  Mail,
  MessageSquareHeart,
} from 'lucide-react';
import { siteConfig } from '../config/siteConfig';
import { motion, useReducedMotion } from 'motion/react';
import { useComfort } from '../context/ComfortContext';
import {
  buildGmailComposeHref,
  buildMailtoHref,
  checkSubmissionAbuseGuard,
  copyTextToClipboard,
  isValidEmailAddress,
  MAX_SAFE_GMAIL_URL_LENGTH,
  MAX_SAFE_MAILTO_LENGTH,
  sanitizeFormText,
  triggerGmailComposeLink,
} from '../utils/mailto';
import {
  buildUpiPaymentHref,
  isValidUpiId,
  validateCustomUpiAmount,
} from '../utils/upi';

const PRESET_AMOUNTS = [10, 20, 50] as const;

type SatisfactionRating = 1 | 2 | 3 | 4 | 5;

const RATING_OPTIONS: Array<{ value: SatisfactionRating; label: string }> = [
  { value: 1, label: '1 · Did not feel heard' },
  { value: 2, label: '2 · Needed more space' },
  { value: 3, label: '3 · Neutral / Okay' },
  { value: 4, label: '4 · Felt listened to' },
  { value: 5, label: '5 · Deeply comforting' },
];

const TOPIC_LABELS = {
  experience: 'Conversation experience',
  suggestion: 'Suggestion for UNHEARD',
  accessibility: 'Accessibility or website note',
} as const;

type FeedbackTopic = keyof typeof TOPIC_LABELS;

export function SupportAndFeedback() {
  const osReducedMotion = useReducedMotion();
  const { settings } = useComfort();
  const motionPaused = Boolean(osReducedMotion || settings.reduceMotion || settings.simplifiedMode);
  // Appreciation state
  const hasValidUpi = isValidUpiId(siteConfig.upiId);
  const [selectedMode, setSelectedMode] = useState<'10' | '20' | '50' | 'custom'>('20');
  const [customAmountInput, setCustomAmountInput] = useState('');
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [copyUpiError, setCopyUpiError] = useState<string | null>(null);

  const customValidation =
    selectedMode === 'custom' ? validateCustomUpiAmount(customAmountInput) : null;
  const activeAmount: number | null =
    selectedMode === 'custom'
      ? customValidation?.valid
        ? customValidation.amount
        : null
      : Number(selectedMode);
  const upiHref =
    hasValidUpi && activeAmount !== null
      ? buildUpiPaymentHref({
          upiId: siteConfig.upiId,
          payeeName: siteConfig.upiDisplayName,
          amount: activeAmount,
        })
      : null;

  // Feedback state
  const [topic, setTopic] = useState<FeedbackTopic>('experience');
  const [rating, setRating] = useState<SatisfactionRating | null>(null);
  const [thankYouNote, setThankYouNote] = useState('');
  const [feedbackText, setFeedbackText] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [draftMailto, setDraftMailto] = useState<{
    href: string;
    blankHref: string;
    gmailHref: string;
    blankGmailHref: string;
    subject: string;
    body: string;
    exceedsMailtoLimit: boolean;
    exceedsGmailLimit: boolean;
  } | null>(null);
  const [copiedTarget, setCopiedTarget] = useState<'email' | 'draft' | null>(null);
  const [honeypot, setHoneypot] = useState('');
  const mountedAtRef = useRef<number>(Date.now());
  const lastSubmittedAtRef = useRef<number | null>(null);

  const handleCopyUpi = async () => {
    if (!hasValidUpi) return;
    setCopyUpiError(null);
    const ok = await copyTextToClipboard(siteConfig.upiId.trim());
    if (ok) {
      setCopiedUpi(true);
      window.setTimeout(() => setCopiedUpi(false), 2600);
    } else {
      setCopyUpiError('Could not copy automatically. Please select and copy the UPI ID above.');
    }
  };

  const clearFeedbackDraft = () => {
    if (errorMessage) setErrorMessage(null);
    if (draftMailto) setDraftMailto(null);
  };

  const handleFeedbackSubmit = (e: FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const trimmedThankYou = sanitizeFormText(thankYouNote).slice(0, 500);
    const trimmedSuggestions = sanitizeFormText(feedbackText).slice(0, 2000);
    const guardError = checkSubmissionAbuseGuard({
      text: `${trimmedThankYou} ${trimmedSuggestions}`,
      honeypot,
      mountedAtMs: mountedAtRef.current,
      lastSubmittedAtMs: lastSubmittedAtRef.current,
    });
    if (guardError) {
      setErrorMessage(guardError);
      return;
    }

    if (!isValidEmailAddress(siteConfig.contactEmail)) {
      setErrorMessage(
        'The public contact email address in siteConfig is not configured with a valid email format yet.'
      );
      return;
    }

    if (rating === null && trimmedThankYou.length === 0 && trimmedSuggestions.length === 0) {
      setErrorMessage(
        'Please select a satisfaction rating, write a thank-you note, or share a suggestion before preparing your email.'
      );
      return;
    }

    lastSubmittedAtRef.current = Date.now();

    const ratingSummary =
      rating !== null
        ? RATING_OPTIONS.find((item) => item.value === rating)?.label ?? `${rating}/5`
        : 'Not selected (skipped)';

    const subject = `UNHEARD Post-Conversation Feedback — ${TOPIC_LABELS[topic]}`;
    const body = [
      'Hello,',
      '',
      'I am sharing optional post-conversation feedback about UNHEARD – A Voice That Listens.',
      '',
      `Topic: ${TOPIC_LABELS[topic]}`,
      `Satisfaction Rating: ${ratingSummary}`,
      '',
      'Short Thank-You Message (optional):',
      trimmedThankYou || 'Left blank.',
      '',
      'Suggestions for Improvement (optional):',
      trimmedSuggestions || 'No additional suggestions included.',
      '',
      '---',
      'Drafted on the UNHEARD website (email-first submission; not stored in a website database; no name or phone number required).',
    ].join('\n');

    const href = buildMailtoHref({
      to: siteConfig.contactEmail,
      subject,
      body,
    });
    const blankHref = buildMailtoHref({
      to: siteConfig.contactEmail,
      subject,
      body: '',
    });
    const gmailHref = buildGmailComposeHref({
      to: siteConfig.contactEmail,
      subject,
      body,
    });
    const blankGmailHref = buildGmailComposeHref({
      to: siteConfig.contactEmail,
      subject,
      body: '',
    });
    const exceedsMailtoLimit = href.length > MAX_SAFE_MAILTO_LENGTH;
    const exceedsGmailLimit = gmailHref.length > MAX_SAFE_GMAIL_URL_LENGTH;

    setDraftMailto({
      href,
      blankHref,
      gmailHref,
      blankGmailHref,
      subject,
      body,
      exceedsMailtoLimit,
      exceedsGmailLimit,
    });

    const triggered = triggerGmailComposeLink(exceedsGmailLimit ? blankGmailHref : gmailHref);
    if (!triggered) {
      setErrorMessage(
        'Your browser did not open Gmail automatically. Click Open Gmail Compose below or copy the draft manually.'
      );
    }
  };

  const handleCopy = async (target: 'email' | 'draft', text: string) => {
    const ok = await copyTextToClipboard(text);
    if (ok) {
      setCopiedTarget(target);
      window.setTimeout(() => setCopiedTarget(null), 2500);
    } else {
      setErrorMessage('Could not access clipboard. Please copy your message manually.');
    }
  };

  const handleClearFeedback = () => {
    setRating(null);
    setThankYouNote('');
    setFeedbackText('');
    setDraftMailto(null);
    setErrorMessage(null);
  };

  return (
    <section
      aria-label="Optional appreciation and feedback"
      className="border-b border-[#E9D5FF]/12 bg-[#130B26]/65 py-10 sm:py-16"
    >
      <motion.div
        initial={motionPaused ? false : { opacity: 0, y: 20 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 'some' }}
        transition={{ duration: motionPaused ? 0 : 0.44, ease: [0.16, 1, 0.3, 1] }}
        className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8"
      >
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12 lg:gap-8">
          {/* Left Column: Optional Voluntary Appreciation */}
          <div
            id="appreciation"
            aria-labelledby="appreciation-heading"
            className="rounded-2xl border border-[#E9D5FF]/15 bg-[#241044]/90 p-5 shadow-[0_20px_54px_rgba(19,11,38,0.62)] sm:p-7 lg:col-span-5"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#F044A7]/35 bg-[#130B26] text-[#F044A7]">
                <HeartHandshake className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <p className="text-xs font-medium text-[#FFC66D]">Optional Appreciation</p>
                <h2
                  id="appreciation-heading"
                  className="font-display text-xl font-medium text-[#FFF8FC] sm:text-2xl"
                >
                  Always free. Never expected.
                </h2>
              </div>
            </div>

            <p className="mt-3 text-sm leading-relaxed text-[#E9D5FF]">
              There is no fee to write, no paywall for voice conversations, and no priority access
              for contributors. This website never collects card or bank details.
            </p>

            {hasValidUpi ? (
              <div className="mt-5 border-t border-[#E9D5FF]/12 pt-4">
                <fieldset>
                  <legend className="text-xs font-semibold text-[#FFF8FC]">
                    Choose an optional amount (INR)
                  </legend>
                  <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {PRESET_AMOUNTS.map((amt) => {
                      const modeKey = String(amt) as '10' | '20' | '50';
                      const active = selectedMode === modeKey;
                      return (
                        <button
                          key={amt}
                          type="button"
                          onClick={() => setSelectedMode(modeKey)}
                          aria-pressed={active}
                          className={`min-h-[44px] cursor-pointer rounded-lg border px-3 py-2 text-sm font-medium tabular-nums transition-all ${
                            active
                              ? 'bg-aurora-cta border-transparent font-semibold text-[#130B26]'
                              : 'border-[#E9D5FF]/18 bg-[#130B26]/82 text-[#FFF8FC] hover:border-[#F044A7]/55'
                          }`}
                        >
                          ₹{amt}
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      onClick={() => setSelectedMode('custom')}
                      aria-pressed={selectedMode === 'custom'}
                      className={`min-h-[44px] cursor-pointer rounded-lg border px-3 py-2 text-sm font-medium transition-all ${
                        selectedMode === 'custom'
                          ? 'bg-aurora-cta border-transparent font-semibold text-[#130B26]'
                          : 'border-[#E9D5FF]/18 bg-[#130B26]/82 text-[#FFF8FC] hover:border-[#F044A7]/55'
                      }`}
                    >
                      Custom
                    </button>
                  </div>
                </fieldset>

                {selectedMode === 'custom' && (
                  <div className="mt-3">
                    <label
                      htmlFor="custom-upi-amount"
                      className="block text-xs font-medium text-[#FFF8FC]"
                    >
                      Custom amount (₹1 – ₹1,00,000)
                    </label>
                    <div className="relative mt-1.5">
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-sm font-medium text-[#E9D5FF]"
                      >
                        ₹
                      </span>
                      <input
                        id="custom-upi-amount"
                        type="text"
                        inputMode="decimal"
                        autoComplete="off"
                        maxLength={10}
                        value={customAmountInput}
                        onChange={(e) => setCustomAmountInput(e.target.value)}
                        placeholder="Enter amount"
                        className="min-h-[44px] w-full rounded-lg border border-[#E9D5FF]/20 bg-[#130B26] py-2 pr-3.5 pl-8 text-base text-[#FFF8FC] tabular-nums placeholder:text-[#E9D5FF]/50 focus:border-[#F044A7] sm:text-sm"
                      />
                    </div>
                    {customAmountInput.length > 0 && customValidation && !customValidation.valid && (
                      <p
                        role="alert"
                        className="mt-1.5 flex items-center gap-1.5 text-xs text-[#FFB4A8]"
                      >
                        <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>{customValidation.error}</span>
                      </p>
                    )}
                  </div>
                )}

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E9D5FF]/15 bg-[#130B26]/85 px-3.5 py-2.5">
                  <div className="min-w-0">
                    <p className="text-[11px] font-medium text-[#E9D5FF]/75">Configured UPI ID</p>
                    <code className="text-xs font-semibold text-[#FFF8FC] break-all">
                      {siteConfig.upiId.trim()}
                    </code>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyUpi}
                    className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-lg border border-[#E9D5FF]/18 bg-[#241044] px-3 py-1.5 text-xs font-medium text-[#FFF8FC] transition-colors hover:border-[#F044A7]/55"
                  >
                    {copiedUpi ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-[#FFC66D]" aria-hidden="true" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5 text-[#F044A7]" aria-hidden="true" />
                        Copy UPI
                      </>
                    )}
                  </button>
                </div>

                <div className="mt-3">
                  {upiHref ? (
                    <a
                      href={upiHref}
                      className="bg-aurora-cta inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg px-5 py-2.5 text-sm font-semibold text-[#130B26] tabular-nums sm:w-auto"
                    >
                      <span>Open UPI App for ₹{activeAmount}</span>
                      <ExternalLink className="h-4 w-4" aria-hidden="true" />
                    </a>
                  ) : (
                    <button
                      type="button"
                      disabled
                      className="inline-flex min-h-[44px] w-full cursor-not-allowed items-center justify-center rounded-lg border border-[#E9D5FF]/15 bg-[#130B26]/65 px-4 py-2.5 text-xs font-medium text-[#E9D5FF]/70 sm:w-auto"
                    >
                      Enter a valid custom amount to continue
                    </button>
                  )}
                </div>

                {copyUpiError && (
                  <p role="alert" className="mt-2 text-xs text-[#FFB4A8]">
                    {copyUpiError}
                  </p>
                )}

                <p className="mt-3 text-xs leading-relaxed text-[#E9D5FF]/75">
                  UPI apps work directly on mobile. Your banking app may share your name with the
                  recipient under standard banking rules.
                </p>
              </div>
            ) : (
              <div className="mt-4 rounded-xl border border-[#E9D5FF]/12 bg-[#130B26]/82 p-4">
                <p className="text-xs font-semibold text-[#FFF8FC]">
                  No Payment Required — contributions currently off
                </p>
                <p className="mt-1 text-xs leading-relaxed text-[#E9D5FF]">
                  No UPI ID is active on this site, so payment buttons stay hidden. Sharing an
                  optional word of feedback next door is always more than enough.
                </p>
              </div>
            )}
          </div>

          {/* Right Column: Optional Email Feedback */}
          <div
            id="feedback"
            aria-labelledby="feedback-heading"
            className="rounded-2xl border border-[#E9D5FF]/15 bg-[#241044]/90 p-5 shadow-[0_20px_54px_rgba(19,11,38,0.62)] sm:p-7 lg:col-span-7"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#FF795C]/35 bg-[#130B26] text-[#FF795C]">
                <MessageSquareHeart className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <p className="text-xs font-medium text-[#FF795C]">Post-Conversation Feedback</p>
                <h2
                  id="feedback-heading"
                  className="font-display text-xl font-medium text-[#FFF8FC] sm:text-2xl"
                >
                  Share how it felt—only if you want to
                </h2>
              </div>
            </div>

            <p className="mt-3 text-xs leading-relaxed text-[#E9D5FF] sm:text-sm">
              Never asks for a name or phone number, and this site does{' '}
              <strong className="font-semibold text-[#FFF8FC]">not</strong> store feedback. Prepares
              a Gmail draft to{' '}
              {isValidEmailAddress(siteConfig.contactEmail) ? (
                <a
                  href={buildGmailComposeHref({
                    to: siteConfig.contactEmail,
                    subject: 'UNHEARD Optional Feedback',
                    body: '',
                  })}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="break-all font-medium text-[#FFC66D] underline underline-offset-4 hover:text-[#FFF8FC]"
                >
                  {siteConfig.contactEmail}
                </a>
              ) : (
                <span className="break-all font-medium text-[#FFF8FC]">
                  {siteConfig.contactEmail}
                </span>
              )}{' '}
              (sending reveals your sender email).
            </p>

            <form onSubmit={handleFeedbackSubmit} noValidate className="mt-4 space-y-4">
              {/* Honeypot anti-spam field */}
              <div className="sr-only" aria-hidden="true">
                <label htmlFor="feedback-website-field">Leave this field blank</label>
                <input
                  id="feedback-website-field"
                  name="website"
                  type="text"
                  tabIndex={-1}
                  autoComplete="off"
                  value={honeypot}
                  onChange={(e) => setHoneypot(e.target.value)}
                />
              </div>

              <div className="flex flex-wrap gap-2">
                {(Object.keys(TOPIC_LABELS) as FeedbackTopic[]).map((key) => {
                  const active = topic === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => {
                        setTopic(key);
                        clearFeedbackDraft();
                      }}
                      aria-pressed={active}
                      className={`min-h-[44px] cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-medium transition-all sm:min-h-[40px] ${
                        active
                          ? 'bg-aurora-cta border-transparent font-semibold text-[#130B26]'
                          : 'border-[#E9D5FF]/18 bg-[#130B26]/82 text-[#E9D5FF] hover:border-[#F044A7]/55 hover:text-[#FFF8FC]'
                      }`}
                    >
                      {TOPIC_LABELS[key]}
                    </button>
                  );
                })}
              </div>

              <fieldset>
                <div className="flex items-baseline justify-between gap-2">
                  <legend className="text-xs font-medium text-[#FFF8FC]">
                    Satisfaction rating <span className="font-normal text-[#E9D5FF]/75">(Optional)</span>
                  </legend>
                  {rating !== null && (
                    <button
                      type="button"
                      onClick={() => {
                        setRating(null);
                        clearFeedbackDraft();
                      }}
                      className="cursor-pointer text-xs font-medium text-[#FFC66D] underline underline-offset-4 hover:text-[#FFF8FC]"
                    >
                      Clear
                    </button>
                  )}
                </div>

                <div className="mt-2 grid grid-cols-5 gap-1.5">
                  {RATING_OPTIONS.map((option) => {
                    const active = rating === option.value;
                    return (
                      <button
                        key={option.value}
                        type="button"
                        onClick={() => {
                          setRating((prev) => (prev === option.value ? null : option.value));
                          clearFeedbackDraft();
                        }}
                        aria-pressed={active}
                        aria-label={option.label}
                        title={option.label}
                        className={`min-h-[44px] cursor-pointer rounded-lg border px-1.5 py-1.5 text-center text-xs font-medium transition-all ${
                          active
                            ? 'bg-aurora-cta border-transparent font-semibold text-[#130B26]'
                            : 'border-[#E9D5FF]/18 bg-[#130B26]/82 text-[#E9D5FF] hover:border-[#F044A7]/55 hover:text-[#FFF8FC]'
                        }`}
                      >
                        <span className="block text-sm font-semibold tabular-nums">
                          {option.value}/5
                        </span>
                      </button>
                    );
                  })}
                </div>
                <p className="mt-1.5 flex items-center justify-between text-[11px] text-[#E9D5FF]/75">
                  <span>1 · Did not feel heard</span>
                  <span>5 · Deeply comforting</span>
                </p>
              </fieldset>

              <div>
                <div className="flex items-baseline justify-between gap-2">
                  <label
                    htmlFor="feedback-thank-you"
                    className="block text-xs font-medium text-[#FFF8FC]"
                  >
                    Short thank-you message{' '}
                    <span className="font-normal text-[#E9D5FF]/75">(Optional)</span>
                  </label>
                  <span className="text-xs text-[#E9D5FF]/75 tabular-nums">
                    {thankYouNote.length}/500
                  </span>
                </div>
                <input
                  id="feedback-thank-you"
                  type="text"
                  value={thankYouNote}
                  onChange={(e) => {
                    setThankYouNote(e.target.value);
                    clearFeedbackDraft();
                  }}
                  placeholder="Optional kind word or thank-you note..."
                  maxLength={500}
                  className="mt-1.5 min-h-[44px] w-full rounded-lg border border-[#E9D5FF]/20 bg-[#130B26] px-3.5 py-2 text-base text-[#FFF8FC] placeholder:text-[#E9D5FF]/50 focus:border-[#F044A7] sm:text-sm"
                />
              </div>

              <div>
                <div className="flex items-baseline justify-between gap-2">
                  <label
                    htmlFor="feedback-message"
                    className="block text-xs font-medium text-[#FFF8FC]"
                  >
                    Suggestions for improvement{' '}
                    <span className="font-normal text-[#E9D5FF]/75">(Optional)</span>
                  </label>
                  <span className="text-xs text-[#E9D5FF]/75 tabular-nums">
                    {feedbackText.length}/2000
                  </span>
                </div>
                <textarea
                  id="feedback-message"
                  rows={3}
                  value={feedbackText}
                  onChange={(e) => {
                    setFeedbackText(e.target.value);
                    clearFeedbackDraft();
                  }}
                  placeholder="Any honest thought on what could feel gentler or clearer next time..."
                  maxLength={2000}
                  className="mt-1.5 w-full rounded-lg border border-[#E9D5FF]/20 bg-[#130B26] px-3.5 py-2.5 text-base leading-relaxed text-[#FFF8FC] placeholder:text-[#E9D5FF]/50 focus:border-[#F044A7] sm:text-sm"
                />
              </div>

              {errorMessage && (
                <div
                  role="alert"
                  aria-live="polite"
                  className="flex items-start gap-2 rounded-xl border border-[#FF795C]/50 bg-[#130B26]/95 p-3 text-xs text-[#FFE4DF] sm:text-sm"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#FFC66D]" aria-hidden="true" />
                  <span>{errorMessage}</span>
                </div>
              )}

              <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center">
                <button
                  type="submit"
                  className="bg-aurora-cta inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-lg px-5 py-2.5 text-sm font-semibold text-[#130B26] shadow-[0_0_24px_rgba(240,68,167,0.4)] transition-shadow hover:shadow-[0_0_32px_rgba(255,121,92,0.6)] sm:w-auto"
                >
                  <Mail className="h-4 w-4" aria-hidden="true" />
                  Compose Feedback in Gmail
                </button>

                {(rating !== null || thankYouNote.length > 0 || feedbackText.length > 0) && (
                  <button
                    type="button"
                    onClick={handleClearFeedback}
                    className="min-h-[44px] w-full cursor-pointer rounded-lg border border-[#E9D5FF]/18 bg-[#130B26] px-4 py-2 text-xs font-medium text-[#E9D5FF] hover:border-[#F044A7]/55 hover:text-[#FFF8FC] sm:w-auto"
                  >
                    Clear
                  </button>
                )}
              </div>
            </form>

            {draftMailto && (
              <div
                aria-live="polite"
                className="mt-4 rounded-xl border border-[#F044A7]/40 bg-[#130B26]/90 p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-[#FFF8FC] sm:text-sm">
                      Draft ready — press Send in Gmail to deliver to{' '}
                      <span className="break-all text-[#FFC66D]">{siteConfig.contactEmail}</span>
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-[#E9D5FF]">
                      {draftMailto.exceedsGmailLimit
                        ? 'Your note is detailed, so copy the recipient email and draft below into your Gmail compose window.'
                        : 'Nothing was sent or stored by this site. Click Send in Gmail when ready or copy below.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleClearFeedback}
                    className="cursor-pointer text-xs font-medium text-[#FFC66D] underline underline-offset-4 hover:text-[#FFF8FC]"
                  >
                    Clear form
                  </button>
                </div>

                <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
                  <a
                    href={
                      draftMailto.exceedsGmailLimit
                        ? draftMailto.blankGmailHref
                        : draftMailto.gmailHref
                    }
                    target="_blank"
                    rel="noopener noreferrer"
                    className="bg-aurora-cta inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold text-[#130B26]"
                  >
                    <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                    Open Gmail Compose
                  </a>
                  <a
                    href={draftMailto.exceedsMailtoLimit ? draftMailto.blankHref : draftMailto.href}
                    className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border border-[#E9D5FF]/18 bg-[#241044] px-3.5 py-2 text-xs font-medium text-[#FFF8FC] hover:border-[#F044A7]/55"
                  >
                    Other Mail App
                  </a>
                  <button
                    type="button"
                    onClick={() => handleCopy('email', siteConfig.contactEmail)}
                    className="inline-flex min-h-[40px] cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[#E9D5FF]/18 bg-[#241044] px-3.5 py-2 text-xs font-medium text-[#FFF8FC] hover:border-[#F044A7]/55"
                  >
                    {copiedTarget === 'email' ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-[#FFC66D]" aria-hidden="true" />
                        Email Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5 text-[#F044A7]" aria-hidden="true" />
                        Copy Email
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleCopy('draft', `Subject: ${draftMailto.subject}\n\n${draftMailto.body}`)
                    }
                    className="inline-flex min-h-[40px] cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[#E9D5FF]/18 bg-[#241044] px-3.5 py-2 text-xs font-medium text-[#FFF8FC] hover:border-[#F044A7]/55"
                  >
                    {copiedTarget === 'draft' ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-[#FFC66D]" aria-hidden="true" />
                        Draft Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5 text-[#F044A7]" aria-hidden="true" />
                        Copy Draft
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </motion.div>
    </section>
  );
}

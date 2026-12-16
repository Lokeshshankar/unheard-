import { useEffect, useRef } from 'react';
import { Mail, PhoneCall, ShieldCheck, X } from 'lucide-react';
import { siteConfig } from '../config/siteConfig';
import { buildGmailComposeHref, isValidEmailAddress } from '../utils/mailto';

interface VoiceCallModalProps {
  isOpen: boolean;
  onClose: () => void;
  onProceedToVoiceRequest: () => void;
}

export function VoiceCallModal({
  isOpen,
  onClose,
  onProceedToVoiceRequest,
}: VoiceCallModalProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const previousActiveElementRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;

    previousActiveElementRef.current = document.activeElement as HTMLElement | null;
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    closeButtonRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        return;
      }

      if (event.key === 'Tab' && dialogRef.current) {
        const focusable = dialogRef.current.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), textarea, input, select, [tabindex]:not([tabindex="-1"])'
        );
        if (focusable.length === 0) return;

        const first = focusable[0];
        const last = focusable[focusable.length - 1];

        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = originalOverflow;
      previousActiveElementRef.current?.focus?.();
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#130B26]/85 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="voice-call-dialog-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        className="animate-sheet-up pb-safe max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-t-3xl border border-[#E9D5FF]/18 bg-[#241044] px-5 pt-3 shadow-[0_28px_80px_rgba(19,11,38,0.85)] sm:rounded-2xl sm:p-8"
      >
        {/* Mobile sheet handle */}
        <div
          aria-hidden="true"
          className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-[#E9D5FF]/25 sm:hidden"
        />

        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#F044A7]/35 bg-[#130B26] text-[#F044A7]">
              <PhoneCall className="h-5 w-5" aria-hidden="true" />
            </div>
            <h2
              id="voice-call-dialog-title"
              className="font-display text-xl font-medium text-[#FFF8FC] sm:text-2xl"
            >
              How Voice Calls Work at UNHEARD
            </h2>
          </div>

          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label="Close voice call information dialog"
            className="inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-xl border border-[#E9D5FF]/18 bg-[#130B26] text-[#FFF8FC] transition-colors hover:border-[#F044A7]/60 hover:text-[#FFC66D]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-5 space-y-4 text-sm leading-relaxed text-[#E9D5FF] sm:text-base">
          <p>
            UNHEARD follows a thoughtful{' '}
            <strong className="font-semibold text-[#FFF8FC]">request-first callback process</strong>{' '}
            for every voice conversation. We never publish a personal mobile number on the website
            and never place automatic calls—sharing an optional callback number in your request lets
            the owner call you back privately if available.
          </p>

          <div className="space-y-3 rounded-2xl border border-[#E9D5FF]/15 bg-[#130B26]/82 p-4">
            <div className="flex items-start gap-3">
              <Mail className="mt-0.5 h-4 w-4 shrink-0 text-[#F044A7]" aria-hidden="true" />
              <p className="text-sm text-[#E9D5FF]">
                <strong className="font-semibold text-[#FFF8FC]">
                  Step 1 — Submit your voice request:
                </strong>{' '}
                Enter your optional phone number (or reply email) and preferred calm window in the
                Request a Conversation form—or reach out directly at{' '}
                {isValidEmailAddress(siteConfig.contactEmail) ? (
                  <a
                    href={buildGmailComposeHref({
                      to: siteConfig.contactEmail,
                      subject: 'UNHEARD Listening Request — Voice Call Callback',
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
                )}
                .
              </p>
            </div>
            <div className="flex items-start gap-3">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#FF795C]" aria-hidden="true" />
              <p className="text-sm text-[#E9D5FF]">
                <strong className="font-semibold text-[#FFF8FC]">
                  Step 2 — Quiet review &amp; private callback:
                </strong>{' '}
                Preferred times remain requests, not confirmed appointments. After reviewing your
                notification, the owner replies to coordinate or calls you back privately—never
                recorded or archived.
              </p>
            </div>
          </div>

          <p className="text-xs leading-relaxed text-[#E9D5FF]/80 sm:text-sm">
            Please remember: submitting a request shares the contact details you enter (such as
            your reply email or optional callback number) with the owner, and calls are never
            recorded.
          </p>
        </div>

        <div className="mt-6 flex flex-col-reverse gap-2.5 border-t border-[#E9D5FF]/12 pt-5 sm:flex-row sm:items-center sm:justify-end sm:gap-3">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[48px] w-full cursor-pointer rounded-xl border border-[#E9D5FF]/18 bg-[#130B26] px-4 py-2.5 text-sm font-medium text-[#FFF8FC] transition-colors hover:border-[#F044A7]/55 sm:min-h-[44px] sm:w-auto sm:rounded-lg"
          >
            Close
          </button>
          <button
            type="button"
            onClick={onProceedToVoiceRequest}
            className="bg-aurora-cta min-h-[48px] w-full cursor-pointer rounded-xl px-5 py-2.5 text-sm font-semibold text-[#130B26] shadow-[0_0_24px_rgba(240,68,167,0.45)] transition-shadow hover:shadow-[0_0_32px_rgba(255,121,92,0.62)] active:scale-[0.985] sm:min-h-[44px] sm:w-auto sm:rounded-lg"
          >
            Go to Voice Request Form
          </button>
        </div>
      </div>
    </div>
  );
}

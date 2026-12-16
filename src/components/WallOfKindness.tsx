import { FormEvent, useCallback, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  Flag,
  Heart,
  Mail,
  Send,
  ShieldCheck,
} from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import {
  KINDNESS_CATEGORIES,
  KINDNESS_NOTES,
  KindnessNote,
  KindnessTheme,
} from '../data/content';
import { siteConfig } from '../config/siteConfig';
import { useComfort } from '../context/ComfortContext';
import { SceneFactoryContext, ViewportThreeCanvas } from './ViewportThreeCanvas';
import {
  createWallOfKindnessScene,
  WallOfKindnessController,
} from '../three/wallOfKindnessScene';
import {
  KINDNESS_MAX_LENGTH,
  moderateKindnessSubmission,
} from '../services/kindnessModeration';
import {
  buildGmailComposeHref,
  buildMailtoHref,
  copyTextToClipboard,
  triggerGmailComposeLink,
} from '../utils/mailto';

type FilterValue = 'all' | KindnessTheme;

const FILTER_TABS: Array<{ id: FilterValue; label: string }> = [
  { id: 'all', label: 'All notes' },
  ...KINDNESS_CATEGORIES,
];

const THEME_LABELS: Record<KindnessTheme, string> = {
  reminders: 'Gentle Reminders',
  'late-nights': 'For Late Nights',
  'quiet-strength': 'For Quiet Strength',
  'difficult-days': 'For Difficult Days',
  hope: 'Hope and Encouragement',
};

interface WallOfKindnessProps {
  onShareFeedbackClick: () => void;
}

export function WallOfKindness({ onShareFeedbackClick }: WallOfKindnessProps) {
  const osReducedMotion = useReducedMotion();
  const { settings } = useComfort();
  const motionPaused = Boolean(osReducedMotion || settings.reduceMotion || settings.simplifiedMode);

  const [filter, setFilter] = useState<FilterValue>('all');
  const [noteInput, setNoteInput] = useState('');
  const [noteTheme, setNoteTheme] = useState<KindnessTheme>('reminders');
  const [formError, setFormError] = useState<string | null>(null);
  const [preparedModerationDraft, setPreparedModerationDraft] = useState<{
    message: string;
    themeLabel: string;
    gmailHref: string;
    mailtoHref: string;
  } | null>(null);
  const [copiedSubmission, setCopiedSubmission] = useState(false);
  const [reportedNoteIds, setReportedNoteIds] = useState<string[]>([]);
  const [reportingNote, setReportingNote] = useState<KindnessNote | null>(null);
  const [showGuidelines, setShowGuidelines] = useState(false);

  const sceneRef = useRef<WallOfKindnessController | null>(null);

  const handleCreateScene = useCallback(
    (ctx: SceneFactoryContext) => createWallOfKindnessScene(ctx.renderer, ctx),
    []
  );

  const visibleNotes = KINDNESS_NOTES
    .filter((note) => !reportedNoteIds.includes(note.id))
    .filter((note) => filter === 'all' || note.theme === filter);

  const handleKindnessSubmit = (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const check = moderateKindnessSubmission(noteInput);
    if (!check.approvedForDraft) {
      setFormError(check.reason);
      return;
    }

    const themeLabel = THEME_LABELS[noteTheme];
    const subject = 'UNHEARD Wall of Kindness — Moderation Submission';
    const body = [
      'Hello UNHEARD,',
      '',
      'Please review this anonymous kindness note for the Wall of Kindness:',
      '',
      `Category: ${themeLabel}`,
      `Message: "${check.sanitizedText}"`,
      '',
      '---',
      'Submitted via UNHEARD Wall of Kindness moderation draft (not saved or published automatically; awaiting moderator review).',
    ].join('\n');

    const gmailHref = buildGmailComposeHref({
      to: siteConfig.contactEmail,
      subject,
      body,
    });
    const mailtoHref = buildMailtoHref({
      to: siteConfig.contactEmail,
      subject,
      body,
    });

    setPreparedModerationDraft({
      message: check.sanitizedText,
      themeLabel,
      gmailHref,
      mailtoHref,
    });

    setNoteInput('');
    sceneRef.current?.pulseCapsuleBurst();
  };

  const handleReportMessage = (note: KindnessNote) => {
    setReportingNote(note);
  };

  const confirmLocalFlagAndDraftReport = (note: KindnessNote) => {
    setReportedNoteIds((prev) => (prev.includes(note.id) ? prev : [...prev, note.id]));
    const reportGmail = buildGmailComposeHref({
      to: siteConfig.contactEmail,
      subject: `UNHEARD Report — Wall of Kindness (${note.id})`,
      body: [
        'Hello UNHEARD,',
        '',
        `I would like to report Wall of Kindness message ID "${note.id}" for moderator review:`,
        `"${note.message}"`,
        '',
        'Reason (optional):',
      ].join('\n'),
    });
    triggerGmailComposeLink(reportGmail);
    setReportingNote(null);
  };

  const handleCopyDraft = async () => {
    if (!preparedModerationDraft) return;
    const ok = await copyTextToClipboard(
      `Wall of Kindness Submission (${preparedModerationDraft.themeLabel}):\n"${preparedModerationDraft.message}"`
    );
    if (ok) {
      setCopiedSubmission(true);
      window.setTimeout(() => setCopiedSubmission(false), 2400);
    }
  };

  return (
    <section
      id="wall-of-kindness"
      aria-labelledby="kindness-heading"
      className="border-b border-[#E9D5FF]/12 bg-[#130B26]/65 py-12 sm:py-16"
    >
      <motion.div
        initial={motionPaused ? false : { opacity: 0, y: 18 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 'some' }}
        transition={{ duration: 0.48, ease: [0.16, 1, 0.3, 1] }}
        className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8"
      >
        {/* 3D Cosmic Sky & Floating Message Capsules Backdrop Header */}
        <div className="relative overflow-hidden rounded-2xl border border-[#E9D5FF]/15 bg-[#241044]/88 shadow-[0_24px_64px_rgba(19,11,38,0.68)]">
          <div className="relative h-[220px] w-full border-b border-[#E9D5FF]/12 sm:h-[260px]">
            <ViewportThreeCanvas<WallOfKindnessController>
              createScene={handleCreateScene}
              interactive
              ariaLabel="3D cosmic night sky with softly glowing stars, rotating constellations, and translucent floating glass message capsules."
              onControllerReady={(ctrl) => {
                sceneRef.current = ctrl;
              }}
              className="h-full w-full"
            />

            <div className="pointer-events-none absolute inset-0 flex flex-col justify-end bg-gradient-to-t from-[#130B26]/95 via-[#130B26]/45 to-transparent p-5 sm:p-8">
              <p className="text-sm font-medium text-[#FFC66D]">Wall of Kindness</p>
              <h2
                id="kindness-heading"
                className="mt-1 font-display text-2xl font-medium tracking-tight text-[#FFF8FC] sm:text-4xl"
              >
                Leave a little kindness behind.
              </h2>
              <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-[#E9D5FF] sm:text-base">
                Read curated sample messages across five supportive themes, or prepare a screened
                note for manual email review. Nothing submitted here is auto-published.
              </p>
            </div>
          </div>

          <div className="p-5 sm:p-8">
            {/* 5-Category Filter Tabs + Guidelines Toggle */}
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div
                role="group"
                aria-label="Filter Wall of Kindness messages"
                className="flex flex-wrap gap-1.5 self-start rounded-xl border border-[#E9D5FF]/14 bg-[#130B26]/85 p-1.5"
              >
                {FILTER_TABS.map((tab) => {
                  const active = filter === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setFilter(tab.id)}
                      aria-pressed={active}
                      className={`min-h-[38px] cursor-pointer rounded-lg px-3 py-1.5 text-xs font-medium transition-all whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-aurora-cta font-semibold text-[#130B26] shadow-[0_0_16px_rgba(240,68,167,0.35)]'
                          : 'text-[#E9D5FF] hover:text-[#FFF8FC]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => setShowGuidelines((prev) => !prev)}
                aria-expanded={showGuidelines}
                className="inline-flex min-h-[40px] shrink-0 cursor-pointer items-center gap-1.5 self-start rounded-lg border border-[#E9D5FF]/18 bg-[#130B26]/85 px-3.5 py-1.5 text-xs font-medium text-[#FFC66D] transition-colors hover:border-[#F044A7]/60 hover:text-[#FFF8FC]"
              >
                <ShieldCheck className="h-3.5 w-3.5 text-[#F044A7]" aria-hidden="true" />
                {showGuidelines ? 'Hide Community Guidelines' : 'Community Guidelines'}
              </button>
            </div>

            {showGuidelines && (
              <div className="mt-4 rounded-xl border border-[#E9D5FF]/14 bg-[#130B26]/85 p-4 text-xs leading-relaxed text-[#E9D5FF]">
                <p className="font-semibold text-[#FFF8FC]">Wall of Kindness Guidelines</p>
                <ul className="mt-2 list-disc space-y-1 pl-5">
                  <li>Share short, warm encouragement meant for anyone having a difficult day.</li>
                  <li>
                    Never include personal stories, names, phone numbers, email addresses, or links.
                  </li>
                  <li>
                    No medical claims, crisis advice, HTML markup, or harsh criticism. Publicly
                    displayed cards are curated samples approved manually by UNHEARD.
                  </li>
                </ul>
              </div>
            )}

            {/* Moderated Curated Sample Encouragement Cards */}
            <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {visibleNotes.map((note, idx) => (
                <motion.article
                  key={note.id}
                  initial={motionPaused ? false : { opacity: 0, y: 12 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 'some' }}
                  transition={{
                    duration: 0.36,
                    delay: idx * 0.04,
                    ease: [0.16, 1, 0.3, 1],
                  }}
                  className="flex flex-col justify-between rounded-2xl border border-[#E9D5FF]/15 bg-[#130B26]/80 p-5 shadow-[0_18px_46px_rgba(19,11,38,0.58)] transition-colors hover:border-[#F044A7]/45"
                >
                  <div>
                    <p className="text-xs font-medium text-[#F044A7]">{note.themeLabel}</p>
                    <blockquote className="mt-3 font-display text-lg leading-relaxed font-medium text-[#FFF8FC]">
                      &ldquo;{note.message}&rdquo;
                    </blockquote>
                  </div>

                  <div className="mt-5 flex items-center justify-between gap-2 border-t border-[#E9D5FF]/12 pt-3 text-xs text-[#E9D5FF]/78">
                    <span>{note.attribution}</span>
                    <button
                      type="button"
                      onClick={() => handleReportMessage(note)}
                      aria-label={`Report message ${note.id}`}
                      className="inline-flex min-h-[32px] shrink-0 cursor-pointer items-center gap-1 rounded px-2 text-[11px] text-[#E9D5FF]/75 transition-colors hover:text-[#FF795C]"
                    >
                      <Flag className="h-3 w-3" aria-hidden="true" />
                      Report
                    </button>
                  </div>
                </motion.article>
              ))}
            </div>

            {/* Inline Report Confirmation Drawer */}
            {reportingNote && (
              <div
                role="alertdialog"
                aria-labelledby="report-dialog-title"
                className="mt-5 rounded-xl border border-[#FF795C]/50 bg-[#130B26]/95 p-4 text-xs text-[#E9D5FF]"
              >
                <p id="report-dialog-title" className="font-semibold text-[#FFF8FC]">
                  Report message ({reportingNote.id}) for moderation review?
                </p>
                <p className="mt-1">
                  This hides the message in your current tab and opens an email draft to{' '}
                  <span className="text-[#FFC66D]">{siteConfig.contactEmail}</span> for review.
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => confirmLocalFlagAndDraftReport(reportingNote)}
                    className="bg-aurora-cta inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold text-[#130B26]"
                  >
                    <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                    Hide &amp; Draft Report Email
                  </button>
                  <button
                    type="button"
                    onClick={() => setReportingNote(null)}
                    className="inline-flex min-h-[38px] cursor-pointer items-center rounded-lg border border-[#E9D5FF]/20 px-3.5 py-1.5 text-xs text-[#E9D5FF] hover:text-[#FFF8FC]"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}

            {/* Submit Kind Note Form (Automated client screening + honest moderation draft) */}
            <form
              onSubmit={handleKindnessSubmit}
              className="mt-8 rounded-2xl border border-[#E9D5FF]/15 bg-[#130B26]/86 p-5 sm:p-6"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="font-display text-lg font-medium text-[#FFF8FC] sm:text-xl">
                  Submit an anonymous kind note for moderation review
                </h3>
                <span className="text-xs tabular-nums text-[#FFC66D]">
                  {noteInput.length} / {KINDNESS_MAX_LENGTH}
                </span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-[#E9D5FF]/82">
                Notes are screened here for links, contact info, markup, and harsh language—then
                prepared as an email draft to UNHEARD for manual approval. This website never
                auto-publishes or stores user submissions in a database.
              </p>

              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-12">
                <div className="sm:col-span-4">
                  <label
                    htmlFor="kindness-theme-select"
                    className="block text-xs font-medium text-[#E9D5FF]"
                  >
                    Category
                  </label>
                  <select
                    id="kindness-theme-select"
                    value={noteTheme}
                    onChange={(e) => setNoteTheme(e.target.value as KindnessTheme)}
                    className="mt-1.5 min-h-[44px] w-full rounded-lg border border-[#E9D5FF]/20 bg-[#241044] px-3 py-2 text-sm text-[#FFF8FC] focus:border-[#F044A7]"
                  >
                    {KINDNESS_CATEGORIES.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-8">
                  <label
                    htmlFor="kindness-note-input"
                    className="block text-xs font-medium text-[#E9D5FF]"
                  >
                    Encouraging message (no names, phone numbers, links, or HTML)
                  </label>
                  <textarea
                    id="kindness-note-input"
                    rows={2}
                    maxLength={KINDNESS_MAX_LENGTH}
                    value={noteInput}
                    onChange={(e) => {
                      setNoteInput(e.target.value);
                      if (formError) setFormError(null);
                    }}
                    placeholder="e.g., Whatever weight you are carrying today, you deserve gentleness."
                    className="mt-1.5 w-full rounded-lg border border-[#E9D5FF]/20 bg-[#241044]/90 px-3.5 py-2 text-sm text-[#FFF8FC] placeholder:text-[#E9D5FF]/45 focus:border-[#F044A7]"
                  />
                </div>
              </div>

              {formError && (
                <div
                  role="alert"
                  className="mt-3 flex items-start gap-2 rounded-lg border border-[#FF795C]/50 bg-[#241044] p-3 text-xs text-[#FFE4DF]"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#FFC66D]" aria-hidden="true" />
                  <span>{formError}</span>
                </div>
              )}

              <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                <button
                  type="submit"
                  className="bg-aurora-cta inline-flex min-h-[42px] cursor-pointer items-center justify-center gap-2 rounded-lg px-5 py-2 text-xs font-semibold text-[#130B26] shadow-[0_0_20px_rgba(240,68,167,0.38)] whitespace-nowrap sm:text-sm"
                >
                  <Send className="h-3.5 w-3.5" aria-hidden="true" />
                  Preview &amp; Prepare Moderation Draft
                </button>

                <button
                  type="button"
                  onClick={onShareFeedbackClick}
                  className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 text-xs font-medium text-[#FFC66D] underline underline-offset-4 hover:text-[#FFF8FC]"
                >
                  <Heart className="h-3.5 w-3.5 text-[#F044A7]" aria-hidden="true" />
                  Leave post-conversation feedback instead
                </button>
              </div>

              {preparedModerationDraft && (
                <div
                  aria-live="polite"
                  className="mt-5 rounded-xl border border-[#FFC66D]/40 bg-[#241044]/92 p-4 text-xs text-[#E9D5FF]"
                >
                  <p className="font-semibold text-[#FFF8FC]">
                    Moderation draft ready — not saved or published automatically
                  </p>
                  <p className="mt-1 leading-relaxed">
                    This site does not publish submissions live to the wall without a backend
                    moderation queue. Send the draft below to{' '}
                    <span className="text-[#FFC66D]">{siteConfig.contactEmail}</span> for manual
                    review:
                  </p>
                  <blockquote className="mt-2.5 rounded-lg border border-[#E9D5FF]/15 bg-[#130B26]/85 p-3 font-serif text-sm text-[#FFF8FC]">
                    &ldquo;{preparedModerationDraft.message}&rdquo;{' '}
                    <span className="block mt-1 font-sans text-[11px] text-[#FFC66D]">
                      Category: {preparedModerationDraft.themeLabel} · Draft only (awaiting email
                      submission)
                    </span>
                  </blockquote>
                  <div className="mt-3 flex flex-wrap gap-2.5">
                    <a
                      href={preparedModerationDraft.gmailHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="bg-aurora-cta inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold text-[#130B26]"
                    >
                      <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                      Send via Gmail for Review
                    </a>
                    <a
                      href={preparedModerationDraft.mailtoHref}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#E9D5FF]/20 bg-[#130B26] px-3.5 py-2 text-xs font-medium text-[#FFF8FC] hover:border-[#F044A7]"
                    >
                      Other Mail App
                    </a>
                    <button
                      type="button"
                      onClick={() => void handleCopyDraft()}
                      className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-lg border border-[#E9D5FF]/20 bg-[#130B26] px-3.5 py-2 text-xs font-medium text-[#FFF8FC] hover:border-[#F044A7]"
                    >
                      {copiedSubmission ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-[#FFC66D]" aria-hidden="true" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5 text-[#F044A7]" aria-hidden="true" />
                          Copy Note
                        </>
                      )}
                    </button>
                  </div>
                </div>
              )}
            </form>
          </div>
        </div>
      </motion.div>
    </section>
  );
}

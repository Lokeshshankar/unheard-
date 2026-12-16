import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowDown, Check, SkipForward, Sparkles, X } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useComfort } from '../context/ComfortContext';
import { ViewportThreeCanvas, SceneFactoryContext } from './ViewportThreeCanvas';
import {
  createEmotionSelectorScene,
  EmotionId,
  EmotionSelectorController,
} from '../three/emotionSelectorScene';

export interface MoodOption {
  id: EmotionId;
  label: string;
  objectName: string;
  acknowledgment: string;
  draftIntro: string;
}

export const MOOD_OPTIONS: MoodOption[] = [
  {
    id: 'lonely',
    label: 'Lonely',
    objectName: 'Purple Crystal',
    acknowledgment:
      'Loneliness can feel loud even in a crowded world. You do not have to carry today entirely by yourself.',
    draftIntro: 'Lately I have been feeling lonely and would appreciate a quiet human conversation.',
  },
  {
    id: 'stressed',
    label: 'Stressed',
    objectName: 'Coral Glass Sphere',
    acknowledgment:
      'When everything builds up at once, putting thoughts out loud—without pressure to fix them—can bring relief.',
    draftIntro: 'I have been feeling stressed and could use a calm space to talk things out.',
  },
  {
    id: 'sad',
    label: 'Sad',
    objectName: 'Water Droplet',
    acknowledgment:
      'Heavy feelings do not need to be hidden or rushed away. Take all the space you need here.',
    draftIntro: 'I have been feeling sad lately and could use a gentle human listener.',
  },
  {
    id: 'confused',
    label: 'Confused',
    objectName: 'Interconnected Shapes',
    acknowledgment:
      'You never need tidy words before reaching out. It is completely okay when thoughts feel tangled.',
    draftIntro: 'My thoughts feel tangled right now, and I would appreciate talking things through gently.',
  },
  {
    id: 'listen',
    label: 'Need someone to listen',
    objectName: 'Glowing Pink Heart',
    acknowledgment:
      'No lecturing, no rushing, and no unsolicited answers—just someone present to hear what matters to you.',
    draftIntro: 'I am hoping to connect with someone who is simply willing to listen.',
  },
  {
    id: 'talk',
    label: 'Just want to talk',
    objectName: 'Two Connected Spheres',
    acknowledgment:
      'Sometimes words simply need somewhere warm to land. Talk about anything on your mind.',
    draftIntro: 'I just want to talk openly with another human being for a little while.',
  },
];

export const SUPPORTIVE_CHECKIN_PROMPTS = [
  "I'd like someone to simply hear me out",
  'I just want calm human company',
  "Words feel hard, let's take it slow",
  "I don't need advice right now",
] as const;

interface EmotionalEntrySectionProps {
  selectedMoodId: string | null;
  onSelectMood: (moodId: string | null) => void;
  selectedCheckInPrompt: string | null;
  onSelectCheckInPrompt: (prompt: string | null) => void;
  onContinueToRequest: () => void;
  onSkipSection: () => void;
}

export function EmotionalEntrySection({
  selectedMoodId,
  onSelectMood,
  selectedCheckInPrompt,
  onSelectCheckInPrompt,
  onContinueToRequest,
  onSkipSection,
}: EmotionalEntrySectionProps) {
  const osReducedMotion = useReducedMotion();
  const { settings } = useComfort();
  const motionPaused = Boolean(osReducedMotion || settings.reduceMotion || settings.simplifiedMode);

  const [isSkipped, setIsSkipped] = useState(false);
  const [hoveredMoodId, setHoveredMoodId] = useState<EmotionId | null>(null);
  const controllerRef = useRef<EmotionSelectorController | null>(null);

  const selectedMood = MOOD_OPTIONS.find((item) => item.id === selectedMoodId) ?? null;
  const previewMood =
    (hoveredMoodId ? MOOD_OPTIONS.find((item) => item.id === hoveredMoodId) : null) ?? selectedMood;

  useEffect(() => {
    controllerRef.current?.setSelectedMood(selectedMoodId);
  }, [selectedMoodId]);

  const handleChoose = useCallback(
    (mood: MoodOption) => {
      const nextId = selectedMoodId === mood.id ? null : mood.id;
      onSelectMood(nextId);
      if (!nextId) {
        onSelectCheckInPrompt(null);
      }
      setIsSkipped(false);
      controllerRef.current?.setSelectedMood(nextId);
      window.dispatchEvent(
        new CustomEvent('unheard:live-pulse', {
          detail: { x: 0.15, y: 0.12, strength: 0.95 },
        })
      );
    },
    [onSelectMood, onSelectCheckInPrompt, selectedMoodId]
  );

  const handleSkip = () => {
    onSelectMood(null);
    onSelectCheckInPrompt(null);
    controllerRef.current?.setSelectedMood(null);
    setIsSkipped(true);
    onSkipSection();
  };

  const handleCreateScene = useCallback(
    (ctx: SceneFactoryContext) => createEmotionSelectorScene(ctx.renderer, ctx),
    []
  );

  const handlePointerMoveCanvas = useCallback(
    (nx: number, ny: number, controller: EmotionSelectorController) => {
      const hovered = controller.hoverAtNdc(nx, ny);
      setHoveredMoodId(hovered);
    },
    []
  );

  const handleClickCanvas = useCallback(
    (nx: number, ny: number, controller: EmotionSelectorController) => {
      const picked = controller.pickAtNdc(nx, ny);
      if (picked) {
        const mood = MOOD_OPTIONS.find((m) => m.id === picked);
        if (mood) handleChoose(mood);
      }
    },
    [handleChoose]
  );

  return (
    <section
      id="emotional-entry"
      aria-labelledby="emotional-entry-heading"
      className="border-b border-[#E9D5FF]/12 bg-[#130B26]/55 py-12 sm:py-16"
    >
      <motion.div
        initial={motionPaused ? false : { opacity: 0, y: 18 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 'some' }}
        transition={{ duration: 0.48, ease: [0.16, 1, 0.3, 1] }}
        className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8"
      >
        <div className="rounded-2xl border border-[#E9D5FF]/15 bg-[#241044]/88 p-5 shadow-[0_24px_64px_rgba(19,11,38,0.68)] sm:p-8">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="max-w-2xl">
              <p className="text-xs font-medium tracking-wide text-[#FFC66D] sm:text-sm">
                Emotion Selector · Optional Check-In
              </p>
              <h2
                id="emotional-entry-heading"
                className="mt-1.5 font-display text-2xl font-medium tracking-tight text-[#FFF8FC] sm:text-4xl"
              >
                How are you feeling today?
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[#E9D5FF] sm:text-base">
                Whatever you&apos;re feeling, you don&apos;t have to explain it perfectly. Touch or
                click any floating 3D object—or skip anytime. Nothing is saved in browser storage or
                analytics.
              </p>
            </div>

            {!isSkipped && (
              <button
                type="button"
                onClick={handleSkip}
                className="inline-flex min-h-[44px] shrink-0 cursor-pointer items-center justify-center gap-1.5 self-start rounded-lg border border-[#E9D5FF]/20 bg-[#130B26]/80 px-4 py-2 text-xs font-medium text-[#E9D5FF] transition-colors hover:border-[#F044A7]/55 hover:text-[#FFF8FC] whitespace-nowrap"
              >
                <SkipForward className="h-3.5 w-3.5 text-[#FF795C]" aria-hidden="true" />
                Skip
              </button>
            )}
          </div>

          {isSkipped ? (
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E9D5FF]/14 bg-[#130B26]/80 px-4 py-3">
              <p className="text-xs text-[#E9D5FF] sm:text-sm">
                Check-in skipped. You can continue below at your own pace without choosing an
                emotion.
              </p>
              <button
                type="button"
                onClick={() => setIsSkipped(false)}
                className="min-h-[40px] cursor-pointer text-xs font-medium text-[#FFC66D] underline underline-offset-4 hover:text-[#FFF8FC] whitespace-nowrap"
              >
                Show 3D emotions again
              </button>
            </div>
          ) : (
            <>
              <div className="relative mt-6 overflow-hidden rounded-2xl border border-[#E9D5FF]/15 bg-[#130B26]/85">
                <ViewportThreeCanvas<EmotionSelectorController>
                  createScene={handleCreateScene}
                  interactive
                  ariaLabel="Interactive 3D gallery displaying six floating cosmic emotion sculptures: Lonely purple crystal, Stressed coral sphere, Sad water droplet, Confused interconnected shapes, Need someone to listen glowing pink heart, and Just want to talk two connected spheres."
                  onControllerReady={(ctrl) => {
                    controllerRef.current = ctrl;
                    ctrl?.setSelectedMood(selectedMoodId);
                  }}
                  onPointerMoveCanvas={handlePointerMoveCanvas}
                  onClickCanvas={handleClickCanvas}
                  className={`h-[300px] w-full sm:h-[340px] ${
                    hoveredMoodId ? 'cursor-pointer' : 'cursor-grab'
                  }`}
                />

                <div className="pointer-events-none flex flex-wrap items-center justify-between gap-2 border-t border-[#E9D5FF]/12 bg-[#130B26]/92 px-4 py-2.5 text-xs text-[#E9D5FF]">
                  <span>
                    {previewMood ? (
                      <>
                        <strong className="font-semibold text-[#FFC66D]">
                          {previewMood.label}
                        </strong>{' '}
                        <span className="text-[#E9D5FF]/75">· {previewMood.objectName}</span>
                      </>
                    ) : (
                      'Hover or click a 3D sculpture above, or pick a feeling below'
                    )}
                  </span>
                  <span className="text-[11px] text-[#E9D5FF]/75">
                    Not stored · Optional email draft context
                  </span>
                </div>
              </div>

              <div
                role="group"
                aria-label="Select how you are feeling today"
                className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3"
              >
                {MOOD_OPTIONS.map((option) => {
                  const active = selectedMoodId === option.id;
                  const hovered = hoveredMoodId === option.id;
                  return (
                    <motion.button
                      key={option.id}
                      type="button"
                      onClick={() => handleChoose(option)}
                      onMouseEnter={() => setHoveredMoodId(option.id)}
                      onMouseLeave={() => setHoveredMoodId(null)}
                      aria-pressed={active}
                      whileHover={motionPaused ? undefined : { y: -2 }}
                      whileTap={motionPaused ? undefined : { scale: 0.985 }}
                      transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                      className={`flex min-h-[56px] cursor-pointer items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left transition-all ${
                        active
                          ? 'bg-aurora-cta border-transparent text-[#130B26] shadow-[0_0_24px_rgba(240,68,167,0.42)]'
                          : hovered
                            ? 'border-[#FFC66D]/60 bg-[#130B26] text-[#FFF8FC]'
                            : 'border-[#E9D5FF]/18 bg-[#130B26]/82 text-[#FFF8FC] hover:border-[#F044A7]/55'
                      }`}
                    >
                      <span className="min-w-0">
                        <span className="block text-sm font-semibold">{option.label}</span>
                        <span
                          className={`block text-[11px] ${
                            active ? 'text-[#130B26]/80' : 'text-[#E9D5FF]/75'
                          }`}
                        >
                          {option.objectName}
                        </span>
                      </span>
                      {active ? (
                        <Check className="h-4 w-4 shrink-0 text-[#130B26]" aria-hidden="true" />
                      ) : (
                        <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#F044A7]" aria-hidden="true" />
                      )}
                    </motion.button>
                  );
                })}
              </div>

              <AnimatePresence mode="wait">
                {selectedMood && (
                  <motion.div
                    key={selectedMood.id}
                    initial={motionPaused ? false : { opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={motionPaused ? undefined : { opacity: 0, y: -6 }}
                    transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                    aria-live="polite"
                    className="mt-5 rounded-xl border border-[#F044A7]/38 bg-[#130B26]/90 p-4 sm:p-5"
                  >
                    <p className="text-xs font-semibold tracking-wide text-[#FFC66D]">
                      Thank you for sharing how you feel.
                    </p>
                    <p className="mt-1.5 text-sm leading-relaxed text-[#FFF8FC]">
                      {selectedMood.acknowledgment}
                    </p>

                    {/* Optional short supportive check-in prompt */}
                    <div className="mt-4 border-t border-[#E9D5FF]/12 pt-3.5">
                      <p className="text-xs font-medium text-[#E9D5FF]">
                        Optional short note for your check-in (never auto-saved):
                      </p>
                      <div className="mt-2 flex flex-wrap gap-2">
                        {SUPPORTIVE_CHECKIN_PROMPTS.map((prompt) => {
                          const picked = selectedCheckInPrompt === prompt;
                          return (
                            <button
                              key={prompt}
                              type="button"
                              onClick={() => onSelectCheckInPrompt(picked ? null : prompt)}
                              aria-pressed={picked}
                              className={`min-h-[34px] cursor-pointer rounded-lg border px-3 py-1 text-xs transition-colors ${
                                picked
                                  ? 'border-[#FFC66D] bg-[#FFC66D]/18 font-semibold text-[#FFC66D]'
                                  : 'border-[#E9D5FF]/18 bg-[#241044]/80 text-[#E9D5FF] hover:border-[#F044A7]/55 hover:text-[#FFF8FC]'
                              }`}
                            >
                              {prompt}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <p className="mt-3 text-xs text-[#E9D5FF]/78">
                      Session only: clicking Continue passes this check-in into your email draft
                      below without storing it on this website.
                    </p>
                    <div className="mt-4 flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        onClick={onContinueToRequest}
                        className="bg-aurora-cta inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-lg px-5 py-2 text-sm font-semibold text-[#130B26] shadow-[0_0_24px_rgba(240,68,167,0.4)] whitespace-nowrap"
                      >
                        Continue
                        <ArrowDown className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={handleSkip}
                        className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-lg border border-[#E9D5FF]/18 bg-[#241044] px-4 py-2 text-xs font-medium text-[#E9D5FF] hover:border-[#F044A7]/55 hover:text-[#FFF8FC]"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                        Skip
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </>
          )}
        </div>
      </motion.div>
    </section>
  );
}

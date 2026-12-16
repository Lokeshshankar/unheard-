import { useCallback, useRef, useState } from 'react';
import { ArrowDown, Check, Copy, Lock, Sparkles, Trash2 } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { useComfort } from '../context/ComfortContext';
import { SceneFactoryContext, ViewportThreeCanvas } from './ViewportThreeCanvas';
import { createLetItOutScene, LetItOutController } from '../three/letItOutScene';
import { copyTextToClipboard } from '../utils/mailto';

const MAX_WRITING_LENGTH = 3500;

const WRITING_PROMPTS = [
  "Something I've been keeping inside...",
  'Today was difficult because...',
  'I wish someone understood...',
  'What I really want to say is...',
] as const;

interface LetItOutSectionProps {
  onCarryToConversation: (writtenNote: string) => void;
}

export function LetItOutSection({ onCarryToConversation }: LetItOutSectionProps) {
  const osReducedMotion = useReducedMotion();
  const { settings } = useComfort();
  const motionPaused = Boolean(osReducedMotion || settings.reduceMotion || settings.simplifiedMode);

  const [text, setText] = useState('');
  const [copied, setCopied] = useState(false);
  const sceneRef = useRef<LetItOutController | null>(null);

  const handleCreateScene = useCallback(
    (ctx: SceneFactoryContext) => createLetItOutScene(ctx.renderer, ctx),
    []
  );

  const handleTextChange = (nextValue: string) => {
    setText(nextValue.slice(0, MAX_WRITING_LENGTH));
    sceneRef.current?.pulseInk();
  };

  const handleInsertPrompt = (promptText: string) => {
    setText((prev) => {
      const trimmed = prev.trimEnd();
      const combined = trimmed ? `${trimmed}\n\n${promptText} ` : `${promptText} `;
      return combined.slice(0, MAX_WRITING_LENGTH);
    });
    sceneRef.current?.pulseInk();
    document.getElementById('let-it-out-textarea')?.focus();
  };

  const handleClear = () => {
    setText('');
    setCopied(false);
    document.getElementById('let-it-out-textarea')?.focus();
  };

  const handleCopy = async () => {
    if (!text.trim()) return;
    const ok = await copyTextToClipboard(text);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2400);
    }
  };

  const handleContinue = () => {
    onCarryToConversation(text.trim());
  };

  return (
    <section
      id="let-it-out-space"
      aria-labelledby="let-it-out-heading"
      className="border-b border-[#E9D5FF]/12 bg-[#130B26]/60 py-12 sm:py-16"
    >
      <motion.div
        initial={motionPaused ? false : { opacity: 0, y: 18 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 'some' }}
        transition={{ duration: 0.48, ease: [0.16, 1, 0.3, 1] }}
        className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8"
      >
        <div className="rounded-2xl border border-[#E9D5FF]/15 bg-[#241044]/88 p-5 shadow-[0_24px_64px_rgba(19,11,38,0.68)] sm:p-9">
          <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
            {/* Left 3D Visual: Glass Notebook, Floating Pen, & Ink Particles */}
            <div className="lg:col-span-5">
              <div className="overflow-hidden rounded-2xl border border-[#E9D5FF]/15 bg-[#130B26]/85">
                <ViewportThreeCanvas<LetItOutController>
                  createScene={handleCreateScene}
                  interactive
                  ariaLabel="3D translucent glass notebook and floating glowing pen surrounded by shimmering ink particles that react gently as you write."
                  onControllerReady={(ctrl) => {
                    sceneRef.current = ctrl;
                  }}
                  className="h-[270px] w-full sm:h-[340px]"
                />
                <div className="border-t border-[#E9D5FF]/12 bg-[#130B26]/92 px-4 py-3 text-xs text-[#E9D5FF]">
                  <p className="flex items-center gap-1.5 font-medium text-[#FFC66D]">
                    <Lock className="h-3.5 w-3.5 shrink-0 text-[#F044A7]" aria-hidden="true" />
                    Temporary in-tab session only
                  </p>
                  <p className="mt-1 text-[11px] leading-relaxed text-[#E9D5FF]/82">
                    What you write stays strictly in this open page session—never saved to browser
                    storage, cookies, analytics, or console logs, and lost if you refresh or close
                    the tab. It only enters an email draft if you choose Continue and press Send
                    yourself. Note that we cannot control third-party browser extensions or
                    device-level monitoring on your device.
                  </p>
                </div>
              </div>
            </div>

            {/* Right Distraction-Free Writing Editor */}
            <div className="lg:col-span-7">
              <p className="text-xs font-medium tracking-wide text-[#FFC66D] sm:text-sm">
                Let It Out · Private Writing Space
              </p>
              <h2
                id="let-it-out-heading"
                className="mt-1.5 font-display text-2xl font-medium tracking-tight text-[#FFF8FC] sm:text-4xl"
              >
                Let it out. No need to hold everything inside.
              </h2>
              <p className="mt-2.5 text-sm leading-relaxed text-[#E9D5FF] sm:text-base">
                Sometimes writing what you feel is the first step toward expressing it. Write
                freely without saving—clear it anytime, copy it for yourself, or carry it into a
                conversation request.
              </p>

              {/* 4 Optional Prompt Starters */}
              <div className="mt-5">
                <p className="text-xs font-medium text-[#E9D5FF]/85">
                  Need a gentle starting line? (Optional)
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {WRITING_PROMPTS.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => handleInsertPrompt(prompt)}
                      className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-lg border border-[#E9D5FF]/18 bg-[#130B26]/82 px-3 py-1.5 text-left text-xs text-[#E9D5FF] transition-colors hover:border-[#F044A7]/60 hover:text-[#FFF8FC]"
                    >
                      <Sparkles className="h-3 w-3 shrink-0 text-[#F044A7]" aria-hidden="true" />
                      <span>{prompt}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Large Distraction-Free Textarea */}
              <div className="mt-4">
                <div className="flex items-baseline justify-between gap-2">
                  <label
                    htmlFor="let-it-out-textarea"
                    className="text-xs font-medium text-[#E9D5FF]"
                  >
                    Your temporary page (cleared on refresh or Clear)
                  </label>
                  <span
                    aria-live="polite"
                    className="text-xs tabular-nums text-[#FFC66D]"
                  >
                    {text.length} / {MAX_WRITING_LENGTH}
                  </span>
                </div>
                <textarea
                  id="let-it-out-textarea"
                  rows={7}
                  value={text}
                  onChange={(e) => handleTextChange(e.target.value)}
                  maxLength={MAX_WRITING_LENGTH}
                  placeholder="Write whatever is on your mind—messy, unfiltered, or just a few honest words..."
                  className="mt-2 w-full rounded-xl border border-[#E9D5FF]/20 bg-[#130B26]/90 p-4 text-base leading-relaxed text-[#FFF8FC] placeholder:text-[#E9D5FF]/45 focus:border-[#F044A7] sm:text-sm"
                />
              </div>

              {/* Editor Controls: Clear, Copy, Continue */}
              <div className="mt-4 flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={handleCopy}
                    disabled={!text.trim()}
                    className="inline-flex min-h-[42px] cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[#E9D5FF]/20 bg-[#130B26]/85 px-3.5 py-2 text-xs font-medium text-[#FFF8FC] transition-colors hover:border-[#F044A7]/60 disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    {copied ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-[#FFC66D]" aria-hidden="true" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5 text-[#F044A7]" aria-hidden="true" />
                        Copy writing
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={handleClear}
                    disabled={!text.length}
                    className="inline-flex min-h-[42px] cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[#E9D5FF]/20 bg-[#130B26]/85 px-3.5 py-2 text-xs font-medium text-[#E9D5FF] transition-colors hover:border-[#FF795C]/65 hover:text-[#FFF8FC] disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <Trash2 className="h-3.5 w-3.5 text-[#FF795C]" aria-hidden="true" />
                    Clear text
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleContinue}
                  className="bg-aurora-cta inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-lg px-5 py-2.5 text-sm font-semibold text-[#130B26] shadow-[0_0_24px_rgba(240,68,167,0.42)] whitespace-nowrap"
                >
                  Continue to conversation request
                  <ArrowDown className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </motion.div>
    </section>
  );
}

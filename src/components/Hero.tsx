import { KeyboardEvent, useEffect, useRef, useState } from 'react';
import { ArrowDown, Pause, PhoneCall, Play, ShieldAlert, Sparkles, Waves } from 'lucide-react';
import { motion, useReducedMotion, useScroll, useTransform } from 'motion/react';
import { useComfort } from '../context/ComfortContext';
import { ListeningWave } from './ListeningWave';

interface HeroProps {
  onExploreFeelingsClick: () => void;
  onAiCompanionClick: () => void;
  onRequestClick: () => void;
  onHowItWorksClick: () => void;
  onOpenVoiceCallInfo: () => void;
  onEmergencyClick: () => void;
}

const LEAD_WORDS = ['Sometimes,', 'the', 'loudest', 'battles', 'happen'];

export function Hero({
  onExploreFeelingsClick,
  onAiCompanionClick,
  onRequestClick,
  onHowItWorksClick,
  onOpenVoiceCallInfo,
  onEmergencyClick,
}: HeroProps) {
  const sectionRef = useRef<HTMLElement>(null);
  const osReducedMotion = useReducedMotion();
  const { settings, toggleSetting } = useComfort();
  const motionPaused = Boolean(osReducedMotion || settings.reduceMotion || settings.simplifiedMode);
  const [sphereHovered, setSphereHovered] = useState(false);

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start start', 'end start'],
  });

  const copyParallaxY = useTransform(scrollYProgress, [0, 1], [0, -28]);

  useEffect(() => {
    const onHover = (e: Event) => {
      const hovered = Boolean((e as CustomEvent<{ hovered?: boolean }>).detail?.hovered);
      setSphereHovered(hovered);
    };
    window.addEventListener('unheard:hero-sphere-hover', onHover);
    return () => window.removeEventListener('unheard:hero-sphere-hover', onHover);
  }, []);

  const emitWavePulse = (x = 0.25, y = 0.05, burst = true) => {
    window.dispatchEvent(
      new CustomEvent('unheard:live-pulse', {
        detail: { x, y, strength: 1.25, burst },
      })
    );
  };

  const handleStageKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    // Never intercept keys pressed on child interactive controls inside the diorama bar
    if (e.target !== e.currentTarget) return;

    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      e.stopPropagation();
      emitWavePulse(-0.75, 0.1, false);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      e.stopPropagation();
      emitWavePulse(0.75, 0.1, false);
    } else if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      e.stopPropagation();
      emitWavePulse(0.25, 0.08, true);
    }
  };

  return (
    <section
      ref={sectionRef}
      id="top"
      aria-labelledby="hero-heading"
      className="bg-sanctuary-gradient relative flex min-h-[calc(100vh-4.25rem)] items-center border-b border-[#E9D5FF]/12"
    >
      <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-12 lg:px-8 lg:py-16">
        <div className="grid grid-cols-1 items-center gap-6 sm:gap-10 lg:grid-cols-12 lg:gap-10">
          {/* Editorial Copy Column */}
          <motion.div
            style={motionPaused ? undefined : { y: copyParallaxY }}
            initial={motionPaused ? false : { opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.62, ease: [0.16, 1, 0.3, 1] }}
            className="flex flex-col justify-center rounded-2xl border border-[#E9D5FF]/15 bg-[#241044]/84 p-5 shadow-[0_24px_64px_rgba(19,11,38,0.68)] sm:p-8 lg:col-span-6"
          >
            <p className="text-[11px] font-medium tracking-wide text-[#F044A7] sm:text-sm">
              UNHEARD
              <span aria-hidden="true" className="mx-1.5 text-[#E9D5FF]/35 sm:mx-2">
                ·
              </span>
              <span className="text-[#FFC66D]">A Voice That Listens</span>
            </p>

            <h1
              id="hero-heading"
              className="mt-2.5 font-display text-[1.85rem] leading-[1.12] font-medium tracking-tight text-balance text-[#FFF8FC] sm:mt-3.5 sm:text-5xl lg:text-[3.1rem]"
            >
              {LEAD_WORDS.map((word, idx) => (
                <motion.span
                  key={`${word}-${idx}`}
                  initial={motionPaused ? false : { opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    duration: 0.46,
                    delay: 0.04 + idx * 0.035,
                    ease: [0.16, 1, 0.3, 1],
                  }}
                  className="mr-[0.26em] inline-block"
                >
                  {word}
                </motion.span>
              ))}
              <motion.span
                initial={motionPaused ? false : { opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.56, delay: 0.28, ease: [0.16, 1, 0.3, 1] }}
                className="hero-kinetic-accent inline-block"
              >
                in silence.
              </motion.span>
            </h1>

            <motion.p
              initial={motionPaused ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className="mt-3 max-w-xl text-[15px] leading-relaxed text-[#E9D5FF] sm:mt-5 sm:text-lg"
            >
              Somewhere between everything you feel and everything you cannot say, there should be
              someone willing to listen.
            </motion.p>

            {/* Three Concise Trust Highlights */}
            <motion.dl
              initial={motionPaused ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.28, ease: [0.16, 1, 0.3, 1] }}
              className="mt-4 grid grid-cols-1 gap-2.5 rounded-xl border border-[#E9D5FF]/12 bg-[#130B26]/74 p-3.5 sm:mt-6 sm:grid-cols-3 sm:gap-3 sm:p-4"
            >
              <div className="min-w-0">
                <dt className="text-[11px] font-medium text-[#F044A7]">Access</dt>
                <dd className="mt-0.5 font-display text-sm font-semibold text-[#FFF8FC]">
                  No sign-up required
                </dd>
              </div>
              <div className="min-w-0 border-t border-[#E9D5FF]/12 pt-2 sm:border-t-0 sm:border-l sm:pt-0 sm:pl-3">
                <dt className="text-[11px] font-medium text-[#FF795C]">Trust</dt>
                <dd className="mt-0.5 font-display text-sm font-semibold text-[#FFF8FC]">
                  Privacy-conscious experience
                </dd>
              </div>
              <div className="min-w-0 border-t border-[#E9D5FF]/12 pt-2 sm:border-t-0 sm:border-l sm:pt-0 sm:pl-3">
                <dt className="text-[11px] font-medium text-[#FFC66D]">Support</dt>
                <dd className="mt-0.5 font-display text-sm font-semibold text-[#FFF8FC]">
                  Free to use
                </dd>
              </div>
            </motion.dl>

            {/* Primary & Secondary Hero Buttons */}
            <div className="mt-5 flex flex-col gap-2.5 sm:mt-7 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3.5">
              <motion.button
                type="button"
                onClick={onExploreFeelingsClick}
                whileHover={motionPaused ? undefined : { y: -2, scale: 1.012 }}
                whileTap={motionPaused ? undefined : { scale: 0.982 }}
                transition={{ type: 'spring', stiffness: 420, damping: 24 }}
                className="bg-aurora-cta inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl px-6 py-3 text-sm font-semibold text-[#130B26] shadow-[0_0_30px_rgba(240,68,167,0.45)] transition-shadow duration-150 hover:shadow-[0_0_38px_rgba(255,121,92,0.62)] sm:w-auto sm:rounded-lg sm:text-base whitespace-nowrap shrink-0"
              >
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                Explore Your Feelings
              </motion.button>

              <motion.button
                type="button"
                onClick={onRequestClick}
                whileHover={motionPaused ? undefined : { y: -2 }}
                whileTap={motionPaused ? undefined : { scale: 0.985 }}
                transition={{ type: 'spring', stiffness: 420, damping: 24 }}
                className="inline-flex min-h-[46px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#E9D5FF]/25 bg-[#130B26]/78 px-5 py-2.5 text-sm font-medium text-[#FFF8FC] transition-colors duration-150 hover:border-[#F044A7]/65 hover:bg-[#241044] sm:min-h-[48px] sm:w-auto sm:rounded-lg sm:text-base whitespace-nowrap shrink-0"
              >
                Request a Conversation
                <ArrowDown className="h-4 w-4 text-[#FFC66D]" aria-hidden="true" />
              </motion.button>
            </div>

            {/* Quiet Safety, How It Works & Voice Info Footer */}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-[#E9D5FF]/12 pt-3 text-xs text-[#E9D5FF] sm:mt-5 sm:pt-4 sm:text-sm">
              <button
                type="button"
                onClick={onAiCompanionClick}
                className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 font-medium text-[#FFC66D] underline underline-offset-4 transition-colors hover:text-[#FFF8FC]"
              >
                Talk with AI Companion
              </button>

              <button
                type="button"
                onClick={onHowItWorksClick}
                className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 font-medium text-[#FFF8FC] underline underline-offset-4 transition-colors hover:text-[#FFC66D]"
              >
                How UNHEARD Works
              </button>

              <button
                type="button"
                onClick={onOpenVoiceCallInfo}
                className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 font-medium text-[#FFF8FC] underline underline-offset-4 transition-colors hover:text-[#F044A7]"
              >
                <PhoneCall className="h-3.5 w-3.5 text-[#F044A7]" aria-hidden="true" />
                How Voice Calls Work
              </button>

              <button
                type="button"
                onClick={onEmergencyClick}
                className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 font-medium text-[#FFF8FC] underline underline-offset-4 transition-colors hover:text-[#FFC66D]"
              >
                <ShieldAlert className="h-3.5 w-3.5 text-[#FF795C]" aria-hidden="true" />
                Need urgent help?
              </button>
            </div>
          </motion.div>

          {/* Open Interactive 3D Viewport Window Framing the Glowing Cosmic Aurora Planet */}
          <div
            data-diorama-stage="true"
            tabIndex={0}
            onKeyDown={handleStageKeyDown}
            onClick={() => emitWavePulse(0.28, 0.06, true)}
            aria-label="Interactive 3D Listening Universe showing a glowing purple and pink glass planet surrounded by orbiting miniature planets, particles, and sound wave rings. Hover the sphere for light ripples or click to release a particle burst and shift aurora hues."
            className={`relative mb-3 flex min-h-[190px] cursor-pointer flex-col justify-end rounded-2xl border bg-[#130B26]/10 p-3.5 transition-colors focus-visible:outline-2 focus-visible:outline-[#FFC66D] sm:mb-0 sm:min-h-[360px] sm:p-4 lg:col-span-6 lg:min-h-[470px] ${
              sphereHovered
                ? 'border-[#FFC66D]/60 shadow-[0_0_40px_rgba(240,68,167,0.25)]'
                : 'border-[#E9D5FF]/15 hover:border-[#F044A7]/40'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-[#E9D5FF]/15 bg-[#241044]/88 px-3.5 py-2.5">
              <div className="flex min-w-0 items-center gap-2.5">
                <ListeningWave variant="bars" className="h-6 shrink-0" />
                <span className="truncate text-xs text-[#E9D5FF] sm:hidden">
                  {settings.reduceMotion ? 'Animations paused' : 'Tap sphere to pulse aurora'}
                </span>
                <span className="hidden truncate text-xs text-[#E9D5FF] sm:inline">
                  {settings.reduceMotion
                    ? 'Animations paused for comfort'
                    : sphereHovered
                      ? 'Light ripple active · Click sphere to burst'
                      : 'Hover sphere for ripples · Click to burst'}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleSetting('reduceMotion');
                  }}
                  aria-pressed={settings.reduceMotion}
                  className="inline-flex min-h-[38px] shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-[#E9D5FF]/22 bg-[#130B26]/85 px-3 py-1.5 text-xs font-medium text-[#E9D5FF] transition-colors hover:border-[#FFC66D]/55 hover:text-[#FFF8FC] whitespace-nowrap"
                >
                  {settings.reduceMotion ? (
                    <>
                      <Play className="h-3.5 w-3.5 text-[#FFC66D]" aria-hidden="true" />
                      Resume Animations
                    </>
                  ) : (
                    <>
                      <Pause className="h-3.5 w-3.5 text-[#E9D5FF]" aria-hidden="true" />
                      Pause Animations
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    emitWavePulse(0.28, 0.06, true);
                  }}
                  aria-label="Trigger particle burst and cosmic aurora shift on the 3D sphere"
                  className="inline-flex min-h-[38px] shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-[#FF795C]/45 bg-[#130B26]/85 px-3 py-1.5 text-xs font-medium text-[#FFC66D] transition-colors hover:bg-[#F044A7]/20 hover:text-[#FFF8FC] whitespace-nowrap"
                >
                  <Waves className="h-3.5 w-3.5 text-[#FF795C]" aria-hidden="true" />
                  Pulse Aurora
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

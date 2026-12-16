import { useCallback, useEffect, useRef, useState } from 'react';
import { Pause, Play, Square, Volume2, VolumeX, Wind } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import {
  ambientSoundEngine,
  AudioUiSnapshot,
  SOUND_CATEGORIES,
} from '../audio/ambientSoundEngine';
import { useComfort } from '../context/ComfortContext';
import { SceneFactoryContext, ViewportThreeCanvas } from './ViewportThreeCanvas';
import { createQuietMomentScene, QuietMomentController } from '../three/quietMomentScene';

type BreathingStatus = 'idle' | 'running' | 'paused';

interface CadenceOption {
  id: 'gentle' | 'calm' | 'deep';
  label: string;
  inhaleSec: number;
  exhaleSec: number;
}

const CADENCE_OPTIONS: CadenceOption[] = [
  { id: 'gentle', label: 'Gentle · 4s / 4s', inhaleSec: 4, exhaleSec: 4 },
  { id: 'calm', label: 'Calm · 5s / 5s', inhaleSec: 5, exhaleSec: 5 },
  { id: 'deep', label: 'Slow Exhale · 4s / 6s', inhaleSec: 4, exhaleSec: 6 },
];

function computeBreathFrame(elapsedSec: number, cadence: CadenceOption) {
  const totalSec = cadence.inhaleSec + cadence.exhaleSec;
  const cyclesCompleted = Math.floor(elapsedSec / totalSec);
  const cycleTime = elapsedSec % totalSec;

  if (cycleTime < cadence.inhaleSec) {
    const progress = cycleTime / cadence.inhaleSec;
    const eased = 0.5 - 0.5 * Math.cos(progress * Math.PI);
    return {
      key: 'inhale' as const,
      label: 'Slowly breathe in.',
      guidance: 'Follow the gentle movement if it feels comfortable. You can stop whenever you want.',
      remainingSec: Math.max(1, Math.ceil(cadence.inhaleSec - cycleTime)),
      factor: eased,
      progressPct: Math.round(progress * 100),
      cyclesCompleted,
    };
  }

  const afterInhale = cycleTime - cadence.inhaleSec;
  const progress = Math.min(1, afterInhale / cadence.exhaleSec);
  const eased = 0.5 - 0.5 * Math.cos(progress * Math.PI);
  return {
    key: 'exhale' as const,
    label: 'Slowly breathe out.',
    guidance: 'Follow the gentle movement if it feels comfortable. You can stop whenever you want.',
    remainingSec: Math.max(1, Math.ceil(cadence.exhaleSec - afterInhale)),
    factor: 1 - eased,
    progressPct: Math.round((1 - progress) * 100),
    cyclesCompleted,
  };
}

interface QuietMomentSectionProps {
  onExitToNext?: () => void;
}

export function QuietMomentSection({ onExitToNext }: QuietMomentSectionProps) {
  const osReducedMotion = useReducedMotion();
  const { settings } = useComfort();
  const motionPaused = Boolean(osReducedMotion || settings.reduceMotion || settings.simplifiedMode);

  const [status, setStatus] = useState<BreathingStatus>('idle');
  const [cadenceId, setCadenceId] = useState<CadenceOption['id']>('calm');
  const [elapsedSec, setElapsedSec] = useState(0);
  const [audioSnap, setAudioSnap] = useState<AudioUiSnapshot>(() =>
    ambientSoundEngine.getSnapshot()
  );

  const accumulatedMsRef = useRef(0);
  const lastFrameMsRef = useRef<number | null>(null);
  const sceneRef = useRef<QuietMomentController | null>(null);

  const activeCadence =
    CADENCE_OPTIONS.find((item) => item.id === cadenceId) ?? CADENCE_OPTIONS[1];

  useEffect(() => {
    return ambientSoundEngine.subscribe(setAudioSnap);
  }, []);

  useEffect(() => {
    if (status !== 'running') {
      lastFrameMsRef.current = null;
      return;
    }

    let rafId = 0;
    const step = (now: number) => {
      if (lastFrameMsRef.current !== null) {
        const deltaMs = Math.min(now - lastFrameMsRef.current, 100);
        accumulatedMsRef.current += deltaMs;
        setElapsedSec(accumulatedMsRef.current / 1000);
      }
      lastFrameMsRef.current = now;
      rafId = window.requestAnimationFrame(step);
    };

    lastFrameMsRef.current = performance.now();
    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [status]);

  const frame =
    status === 'idle'
      ? {
          key: 'inhale' as const,
          label: 'Take a pause',
          guidance: 'Follow the gentle movement if it feels comfortable. You can stop whenever you want.',
          remainingSec: 0,
          factor: 0.28,
          progressPct: 28,
          cyclesCompleted: 0,
        }
      : computeBreathFrame(elapsedSec, activeCadence);

  useEffect(() => {
    sceneRef.current?.setBreathState(frame.factor, status === 'running' && !motionPaused);
  }, [frame.factor, status, motionPaused]);

  const handleStartOrResume = () => {
    setStatus('running');
  };

  const handlePause = () => {
    setStatus('paused');
  };

  const handleStop = () => {
    setStatus('idle');
    accumulatedMsRef.current = 0;
    lastFrameMsRef.current = null;
    setElapsedSec(0);
  };

  const handleSoundOnOff = async () => {
    if (audioSnap.disabledByComfort) return;
    if (!audioSnap.isOn) {
      await ambientSoundEngine.turnOn();
    } else {
      ambientSoundEngine.turnOff();
    }
  };

  const handleCreateScene = useCallback(
    (ctx: SceneFactoryContext) => createQuietMomentScene(ctx.renderer, ctx),
    []
  );

  const isSoundAudible = audioSnap.isOn && !audioSnap.isMuted && !audioSnap.disabledByComfort;

  return (
    <section
      id="quiet-moment"
      aria-labelledby="quiet-moment-heading"
      className="border-b border-[#E9D5FF]/12 bg-[#130B26]/65 py-12 sm:py-16"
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
            {/* Editorial & Sound Sanctuary Column */}
            <div className="lg:col-span-6">
              <p className="text-xs font-medium tracking-wide text-[#FFC66D] sm:text-sm">
                Quiet Moment · Sound Sanctuary
              </p>
              <h2
                id="quiet-moment-heading"
                className="mt-1.5 font-display text-2xl font-medium tracking-tight text-[#FFF8FC] sm:text-4xl"
              >
                Take a moment. You&apos;re allowed to pause.
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-[#E9D5FF] sm:text-base">
                Follow the gentle movement if it feels comfortable. You can pause or stop whenever
                you want—with no forced breath holds and optional Web Audio nature soundscapes.
              </p>

              {/* Adjustable Gentle Rhythm Selector */}
              <div className="mt-5">
                <p className="text-xs font-medium text-[#E9D5FF]/85">
                  Breathing rhythm (inhale / exhale — no forced hold)
                </p>
                <div
                  role="group"
                  aria-label="Choose calm breathing rhythm"
                  className="mt-2 flex flex-wrap gap-2"
                >
                  {CADENCE_OPTIONS.map((option) => {
                    const active = cadenceId === option.id;
                    return (
                      <button
                        key={option.id}
                        type="button"
                        onClick={() => {
                          setCadenceId(option.id);
                          accumulatedMsRef.current = 0;
                          setElapsedSec(0);
                        }}
                        aria-pressed={active}
                        className={`min-h-[38px] cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-medium transition-all ${
                          active
                            ? 'bg-aurora-cta border-transparent font-semibold text-[#130B26] shadow-[0_0_18px_rgba(240,68,167,0.35)]'
                            : 'border-[#E9D5FF]/18 bg-[#130B26]/80 text-[#E9D5FF] hover:border-[#F044A7]/55 hover:text-[#FFF8FC]'
                        }`}
                      >
                        {option.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Explicit Start / Pause / Stop Controls */}
              <div className="mt-5 flex flex-wrap items-center gap-2.5">
                {status !== 'running' ? (
                  <button
                    type="button"
                    onClick={handleStartOrResume}
                    className="bg-aurora-cta inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-lg px-5 py-2.5 text-sm font-semibold text-[#130B26] shadow-[0_0_24px_rgba(240,68,167,0.42)] whitespace-nowrap"
                  >
                    <Play className="h-4 w-4" aria-hidden="true" />
                    {status === 'paused' ? 'Resume' : 'Start'}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handlePause}
                    className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-lg border border-[#FFC66D]/60 bg-[#130B26]/85 px-5 py-2.5 text-sm font-semibold text-[#FFC66D] transition-colors hover:bg-[#130B26] whitespace-nowrap"
                  >
                    <Pause className="h-4 w-4" aria-hidden="true" />
                    Pause
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleStop}
                  disabled={status === 'idle'}
                  className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-lg border border-[#E9D5FF]/22 bg-[#130B26]/82 px-4 py-2.5 text-sm font-medium text-[#FFF8FC] transition-colors hover:border-[#F044A7]/55 disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap"
                >
                  <Square className="h-3.5 w-3.5 text-[#FF795C]" aria-hidden="true" />
                  Stop
                </button>

                {onExitToNext && (
                  <button
                    type="button"
                    onClick={() => {
                      handleStop();
                      onExitToNext();
                    }}
                    className="min-h-[44px] cursor-pointer px-2 text-xs font-medium text-[#E9D5FF]/85 underline underline-offset-4 hover:text-[#FFC66D]"
                  >
                    Skip to Story
                  </button>
                )}
              </div>

              {/* Sound Sanctuary Mixer: 5 procedural atmospheres, OFF by default */}
              {audioSnap.supported && (
                <div className="mt-5 rounded-xl border border-[#E9D5FF]/14 bg-[#130B26]/78 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2.5">
                    <div>
                      <p className="text-xs font-semibold text-[#FFF8FC]">
                        Sound Sanctuary · Procedural Web Audio
                      </p>
                      <p className="text-[11px] text-[#E9D5FF]/78">
                        Starts OFF by default · No autoplay · No microphone
                      </p>
                    </div>
                    <span className="text-xs tabular-nums text-[#FFC66D]">
                      {audioSnap.disabledByComfort
                        ? 'Disabled in Comfort'
                        : audioSnap.isMuted
                          ? 'Muted'
                          : `${Math.round(audioSnap.volume * 100)}%`}
                    </span>
                  </div>

                  {/* 5 Soundscape Category Pills */}
                  <div
                    role="group"
                    aria-label="Choose Sound Sanctuary atmosphere"
                    className="mt-3 flex flex-wrap gap-1.5"
                  >
                    {SOUND_CATEGORIES.map((cat) => {
                      const selected = audioSnap.category === cat.id;
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          disabled={audioSnap.disabledByComfort}
                          onClick={() => ambientSoundEngine.setCategory(cat.id)}
                          aria-pressed={selected}
                          className={`min-h-[34px] cursor-pointer rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
                            selected
                              ? 'border-[#F044A7]/75 bg-[#F044A7]/20 text-[#FFF8FC]'
                              : 'border-[#E9D5FF]/16 bg-[#241044]/85 text-[#E9D5FF] hover:border-[#E9D5FF]/35'
                          }`}
                        >
                          {cat.label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={audioSnap.disabledByComfort}
                        onClick={() => void handleSoundOnOff()}
                        aria-pressed={audioSnap.isOn}
                        className={`inline-flex min-h-[38px] cursor-pointer items-center justify-center gap-1.5 rounded-lg border px-3.5 py-1.5 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap ${
                          audioSnap.isOn
                            ? 'border-[#F044A7]/65 bg-[#F044A7]/20 text-[#FFF8FC]'
                            : 'border-[#E9D5FF]/20 bg-[#241044] text-[#E9D5FF] hover:border-[#F044A7]/55 hover:text-[#FFF8FC]'
                        }`}
                      >
                        {isSoundAudible ? (
                          <Volume2 className="h-3.5 w-3.5 text-[#FFC66D]" aria-hidden="true" />
                        ) : (
                          <VolumeX className="h-3.5 w-3.5 text-[#F044A7]" aria-hidden="true" />
                        )}
                        {audioSnap.isOn ? 'Stop Sound' : 'Start Sound'}
                      </button>

                      <button
                        type="button"
                        onClick={() => ambientSoundEngine.setMuted(!audioSnap.isMuted)}
                        disabled={!audioSnap.isOn || audioSnap.disabledByComfort}
                        aria-pressed={audioSnap.isMuted}
                        className={`inline-flex min-h-[38px] cursor-pointer items-center justify-center rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap ${
                          audioSnap.isMuted && audioSnap.isOn
                            ? 'border-[#FF795C]/65 bg-[#FF795C]/20 text-[#FFF8FC]'
                            : 'border-[#E9D5FF]/20 bg-[#241044] text-[#E9D5FF] hover:text-[#FFF8FC]'
                        }`}
                      >
                        {audioSnap.isMuted ? 'Unmute' : 'Mute'}
                      </button>
                    </div>

                    <div className="flex min-w-[140px] flex-1 items-center gap-2.5 sm:max-w-[200px]">
                      <label
                        htmlFor="quiet-moment-volume"
                        className="text-xs font-medium text-[#E9D5FF]"
                      >
                        Vol
                      </label>
                      <input
                        id="quiet-moment-volume"
                        type="range"
                        min={0}
                        max={100}
                        step={1}
                        disabled={audioSnap.disabledByComfort}
                        value={Math.round(audioSnap.volume * 100)}
                        onChange={(e) =>
                          ambientSoundEngine.setVolume(Number(e.target.value) / 100)
                        }
                        aria-label="Sound Sanctuary ambient volume"
                        className="h-2 w-full cursor-pointer appearance-none rounded-lg bg-[#241044] accent-[#F044A7] disabled:opacity-45"
                      />
                    </div>
                  </div>
                </div>
              )}

              <p className="mt-4 text-xs leading-relaxed text-[#E9D5FF]/78">
                A gentle visual and audio pacing space for personal rest—not medical treatment,
                therapy, or clinical breathing instruction.
              </p>
            </div>

            {/* Dedicated 3D Translucent Breathing Sphere Canvas (or calm Reduced-Motion bar) */}
            <div className="flex flex-col overflow-hidden rounded-2xl border border-[#E9D5FF]/14 bg-[#130B26]/85 lg:col-span-6">
              <div className="relative h-[280px] w-full sm:h-[330px]">
                <ViewportThreeCanvas<QuietMomentController>
                  createScene={handleCreateScene}
                  ariaLabel="3D translucent breathing sphere softly expanding and contracting with pink, violet, and golden light rings."
                  onControllerReady={(ctrl) => {
                    sceneRef.current = ctrl;
                    ctrl?.setBreathState(frame.factor, status === 'running' && !motionPaused);
                  }}
                  className="h-full w-full"
                />

                {/* Center guidance readout layered cleanly over sphere */}
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-4 text-center">
                  <div className="w-[min(86%,280px)] rounded-2xl border border-[#E9D5FF]/18 bg-[#130B26]/80 px-5 py-4 shadow-[0_12px_36px_rgba(19,11,38,0.8)]">
                    <Wind className="mx-auto h-4 w-4 text-[#FFC66D]" aria-hidden="true" />
                    <p
                      aria-live="polite"
                      className="mt-1 font-display text-lg font-semibold text-[#FFF8FC] sm:text-xl"
                    >
                      {status === 'idle'
                        ? 'Quiet Space'
                        : status === 'paused'
                          ? 'Paused'
                          : frame.label}
                    </p>
                    {status !== 'idle' && (
                      <>
                        <p className="mt-0.5 text-xs font-medium text-[#FFC66D] tabular-nums">
                          {frame.remainingSec}s
                          {frame.cyclesCompleted > 0 && ` · ${frame.cyclesCompleted} calm cycles`}
                        </p>
                        {motionPaused && (
                          <div
                            aria-hidden="true"
                            className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-[#241044]"
                          >
                            <div
                              className="h-full bg-[#F044A7]"
                              style={{ width: `${frame.progressPct}%` }}
                            />
                          </div>
                        )}
                      </>
                    )}
                  </div>
                </div>
              </div>

              <div className="border-t border-[#E9D5FF]/12 bg-[#130B26]/92 px-4 py-3 text-center">
                <p
                  aria-live="polite"
                  className="text-xs leading-relaxed text-[#E9D5FF] sm:text-sm"
                >
                  {status === 'idle'
                    ? 'Press Start whenever you would like a gentle visual breathing pace.'
                    : status === 'paused'
                      ? 'Paused safely. Resume whenever ready, or press Stop.'
                      : frame.guidance}
                </p>
              </div>
            </div>
          </div>
        </div>
      </motion.div>
    </section>
  );
}

import { useEffect, useRef, useState } from 'react';
import { SlidersHorizontal, Volume2, VolumeX, X } from 'lucide-react';
import {
  ambientSoundEngine,
  AudioUiSnapshot,
  SOUND_CATEGORIES,
} from '../audio/ambientSoundEngine';

const BAR_COUNT = 10;

export function FloatingAudioControl() {
  const [snap, setSnap] = useState<AudioUiSnapshot>(() => ambientSoundEngine.getSnapshot());
  const [panelOpen, setPanelOpen] = useState(false);
  const [bars, setBars] = useState<number[]>(() => new Array(BAR_COUNT).fill(0));
  const barsBufferRef = useRef<number[]>(new Array(BAR_COUNT).fill(0));
  const containerRef = useRef<HTMLDivElement>(null);
  const settingsButtonRef = useRef<HTMLButtonElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    return ambientSoundEngine.subscribe(setSnap);
  }, []);

  useEffect(() => {
    if (!snap.isOn || snap.isMuted || snap.disabledByComfort) {
      setBars(new Array(BAR_COUNT).fill(0));
      return;
    }

    let rafId = 0;
    let lastUiUpdate = 0;

    const updateWave = (now: number) => {
      if (now - lastUiUpdate >= 55) {
        lastUiUpdate = now;
        ambientSoundEngine.sampleSpectrumBars(barsBufferRef.current);
        setBars([...barsBufferRef.current]);
      }
      rafId = window.requestAnimationFrame(updateWave);
    };

    rafId = window.requestAnimationFrame(updateWave);
    return () => window.cancelAnimationFrame(rafId);
  }, [snap.isOn, snap.isMuted, snap.disabledByComfort]);

  useEffect(() => {
    if (!panelOpen) return;
    closeButtonRef.current?.focus();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPanelOpen(false);
        settingsButtonRef.current?.focus();
      }
    };
    const onPointerDown = (e: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setPanelOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('pointerdown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('pointerdown', onPointerDown);
    };
  }, [panelOpen]);

  if (!snap.supported) return null;

  const isPlayingAudibly = snap.isOn && !snap.isMuted && !snap.disabledByComfort;
  const activeCat = SOUND_CATEGORIES.find((c) => c.id === snap.category) ?? SOUND_CATEGORIES[0];

  const handlePrimaryToggle = async () => {
    if (snap.disabledByComfort) {
      setPanelOpen(true);
      return;
    }
    if (!snap.isOn) {
      await ambientSoundEngine.turnOn();
    } else if (snap.isMuted) {
      ambientSoundEngine.setMuted(false);
    } else {
      ambientSoundEngine.turnOff();
    }
  };

  return (
    <div
      ref={containerRef}
      role="region"
      aria-label="Sound Sanctuary controls"
      className="pb-safe fixed bottom-2.5 left-2.5 z-40 flex flex-col items-start gap-2 sm:bottom-5 sm:left-5"
    >
      {panelOpen && (
        <div
          id="ambient-audio-settings-panel"
          role="dialog"
          aria-modal="false"
          aria-label="Sound Sanctuary mixer and preferences"
          className="animate-sheet-up max-h-[min(70vh,520px)] w-[calc(100vw-1.25rem)] max-w-[320px] overflow-y-auto rounded-2xl border border-[#E9D5FF]/15 bg-[#241044] p-4 shadow-[0_24px_60px_rgba(19,11,38,0.82)]"
        >
          <div className="flex items-center justify-between gap-2 border-b border-[#E9D5FF]/12 pb-2.5">
            <div>
              <p className="text-xs font-semibold text-[#FFF8FC]">Sound Sanctuary</p>
              <p className="text-[11px] text-[#E9D5FF]/85">
                Procedural Web Audio · Off by default · No mic
              </p>
            </div>
            <button
              ref={closeButtonRef}
              type="button"
              onClick={() => {
                setPanelOpen(false);
                settingsButtonRef.current?.focus();
              }}
              aria-label="Close sound settings"
              className="inline-flex min-h-[36px] min-w-[36px] cursor-pointer items-center justify-center rounded-lg border border-[#E9D5FF]/15 bg-[#130B26] text-[#E9D5FF] hover:border-[#F044A7]/60 hover:text-[#FFF8FC]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="mt-3.5 space-y-3.5">
            {snap.disabledByComfort && (
              <div className="rounded-xl border border-[#FFC66D]/45 bg-[#FFC66D]/10 p-2.5 text-[11px] leading-snug text-[#FFC66D]">
                Ambient sound is currently locked off in your Comfort settings.
              </div>
            )}

            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[#E9D5FF]">Status</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={snap.disabledByComfort}
                  onClick={() => void handlePrimaryToggle()}
                  className={`min-h-[36px] cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold transition-all disabled:cursor-not-allowed disabled:opacity-45 ${
                    snap.isOn
                      ? 'bg-aurora-cta text-[#130B26] shadow-[0_0_18px_rgba(240,68,167,0.45)]'
                      : 'border border-[#E9D5FF]/20 bg-[#130B26] text-[#FFF8FC] hover:border-[#F044A7]/60'
                  }`}
                >
                  {snap.isOn ? 'Stop Sound' : snap.savedOnPreference ? 'Resume Sound' : 'Start Sound'}
                </button>
                {snap.isOn && (
                  <button
                    type="button"
                    onClick={() => ambientSoundEngine.setMuted(!snap.isMuted)}
                    aria-pressed={snap.isMuted}
                    className={`min-h-[36px] cursor-pointer rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                      snap.isMuted
                        ? 'border-[#FF795C]/65 bg-[#FF795C]/20 text-[#FFF8FC]'
                        : 'border-[#E9D5FF]/20 bg-[#130B26] text-[#E9D5FF] hover:text-[#FFF8FC]'
                    }`}
                  >
                    {snap.isMuted ? 'Unmute' : 'Mute'}
                  </button>
                )}
              </div>
            </div>

            {/* 5 Procedural Soundscape Categories */}
            <div>
              <p className="text-xs font-medium text-[#E9D5FF]">Atmosphere</p>
              <div className="mt-1.5 grid grid-cols-1 gap-1.5">
                {SOUND_CATEGORIES.map((cat) => {
                  const selected = snap.category === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      disabled={snap.disabledByComfort}
                      onClick={() => ambientSoundEngine.setCategory(cat.id)}
                      aria-pressed={selected}
                      className={`flex cursor-pointer items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
                        selected
                          ? 'border-[#F044A7]/70 bg-[#130B26] text-[#FFF8FC]'
                          : 'border-[#E9D5FF]/12 bg-[#130B26]/65 text-[#E9D5FF] hover:border-[#E9D5FF]/30'
                      }`}
                    >
                      <span className="min-w-0">
                        <span className="block text-xs font-semibold">{cat.label}</span>
                        <span className="block text-[10px] text-[#E9D5FF]/80">
                          {cat.description}
                        </span>
                      </span>
                      {selected && (
                        <span className="h-2 w-2 shrink-0 rounded-full bg-[#FFC66D]" aria-hidden="true" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Volume slider */}
            <div>
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="ambient-volume-slider" className="font-medium text-[#E9D5FF]">
                  Volume
                </label>
                <span className="tabular-nums text-[#FFC66D]">
                  {snap.isMuted ? 'Muted' : `${Math.round(snap.volume * 100)}%`}
                </span>
              </div>
              <input
                id="ambient-volume-slider"
                type="range"
                min={0}
                max={100}
                step={1}
                disabled={snap.disabledByComfort}
                value={Math.round(snap.volume * 100)}
                onChange={(e) => ambientSoundEngine.setVolume(Number(e.target.value) / 100)}
                aria-label="Ambient sound volume"
                className="mt-2 h-2 w-full cursor-pointer appearance-none rounded-lg bg-[#130B26] accent-[#F044A7] disabled:opacity-45"
              />
            </div>

            {/* Explicit Consent for Browser Storage */}
            <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-[#E9D5FF]/12 bg-[#130B26]/85 p-2.5">
              <input
                type="checkbox"
                checked={snap.storageConsent}
                onChange={(e) => ambientSoundEngine.setStorageConsent(e.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0 rounded border-[#E9D5FF]/35 bg-[#130B26] accent-[#F044A7]"
              />
              <span className="text-[11px] leading-snug text-[#E9D5FF]">
                Remember sound settings in this browser (optional local storage; clears if
                unchecked).
              </span>
            </label>
          </div>
        </div>
      )}

      {/* Compact Floating Sound Bar */}
      <div className="flex items-center gap-1 rounded-xl border border-[#E9D5FF]/18 bg-[#241044]/95 p-1 shadow-[0_12px_36px_rgba(19,11,38,0.72)] sm:gap-1.5 sm:p-1.5">
        <button
          type="button"
          onClick={() => void handlePrimaryToggle()}
          aria-pressed={isPlayingAudibly}
          aria-label={
            snap.disabledByComfort
              ? 'Ambient sound disabled in Comfort settings'
              : isPlayingAudibly
                ? `Sound On: ${activeCat.label}. Click to turn ambient sound off`
                : snap.isOn && snap.isMuted
                  ? 'Sound muted. Click to unmute ambient sound'
                  : 'Sound Off. Click to enable calm ambient sound'
          }
          className={`inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-all whitespace-nowrap sm:min-h-[40px] sm:gap-2 sm:px-3 ${
            isPlayingAudibly
              ? 'bg-aurora-cta text-[#130B26] shadow-[0_0_20px_rgba(240,68,167,0.45)]'
              : 'bg-[#130B26]/88 text-[#FFF8FC] hover:text-[#FFC66D]'
          }`}
        >
          {isPlayingAudibly ? (
            <Volume2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          ) : (
            <VolumeX className="h-4 w-4 shrink-0 text-[#F044A7]" aria-hidden="true" />
          )}

          <span>
            {snap.disabledByComfort
              ? 'Muted'
              : isPlayingAudibly
                ? activeCat.label.split(' ')[0] + ' On'
                : snap.isOn && snap.isMuted
                  ? 'Muted'
                  : 'Sound Off'}
          </span>

          <span aria-hidden="true" className="hidden h-4 items-center gap-[2px] sm:flex">
            {bars.map((level, idx) => {
              const heightPx = isPlayingAudibly ? Math.max(3, Math.round(3 + level * 12)) : 3;
              return (
                <span
                  key={idx}
                  className={`w-[2px] rounded-full transition-[height] duration-75 ${
                    isPlayingAudibly ? 'bg-[#130B26]' : 'bg-[#E9D5FF]/35'
                  }`}
                  style={{ height: `${heightPx}px` }}
                />
              );
            })}
          </span>
        </button>

        {snap.isOn && !snap.disabledByComfort && (
          <button
            type="button"
            onClick={() => ambientSoundEngine.setMuted(!snap.isMuted)}
            aria-label={snap.isMuted ? 'Unmute ambient sound' : 'Mute ambient sound immediately'}
            aria-pressed={snap.isMuted}
            title={snap.isMuted ? 'Unmute' : 'Immediate Mute'}
            className={`hidden min-h-[40px] min-w-[40px] cursor-pointer items-center justify-center rounded-lg border px-2.5 text-xs font-medium transition-colors whitespace-nowrap sm:inline-flex ${
              snap.isMuted
                ? 'border-[#FF795C]/65 bg-[#FF795C]/20 text-[#FFF8FC]'
                : 'border-[#E9D5FF]/15 bg-[#130B26] text-[#E9D5FF] hover:border-[#F044A7]/55 hover:text-[#FFF8FC]'
            }`}
          >
            {snap.isMuted ? 'Unmute' : 'Mute'}
          </button>
        )}

        <button
          ref={settingsButtonRef}
          type="button"
          onClick={() => setPanelOpen((prev) => !prev)}
          aria-expanded={panelOpen}
          aria-controls="ambient-audio-settings-panel"
          aria-label="Open Sound Sanctuary mixer and preferences"
          title="Sound Sanctuary & Volume"
          className={`inline-flex min-h-[38px] min-w-[38px] cursor-pointer items-center justify-center rounded-lg border transition-colors sm:min-h-[40px] sm:min-w-[40px] ${
            panelOpen
              ? 'border-[#F044A7] bg-[#F044A7]/20 text-[#FFC66D]'
              : 'border-[#E9D5FF]/15 bg-[#130B26] text-[#E9D5FF] hover:border-[#F044A7]/55 hover:text-[#FFF8FC]'
          }`}
        >
          <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

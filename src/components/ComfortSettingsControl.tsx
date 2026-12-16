import { useEffect, useRef, useState } from 'react';
import { RotateCcw, Sliders, X } from 'lucide-react';
import { ComfortSettings, useComfort } from '../context/ComfortContext';

interface ComfortToggleOption {
  key: keyof ComfortSettings;
  label: string;
  description: string;
}

const COMFORT_OPTIONS: ComfortToggleOption[] = [
  {
    key: 'reduceMotion',
    label: 'Reduce motion',
    description: 'Pauses 3D loops, transitions, and gentle parallax drift.',
  },
  {
    key: 'largeText',
    label: 'Increase text size',
    description: 'Scales reading typography up across sections and forms.',
  },
  {
    key: 'highContrast',
    label: 'Increase contrast',
    description: 'Deepens card backgrounds and strengthens borders and text.',
  },
  {
    key: 'disableParticles',
    label: 'Disable particles',
    description: 'Hides floating cosmic dust, rings, and click particle bursts.',
  },
  {
    key: 'disable3DBackgrounds',
    label: 'Disable 3D backgrounds',
    description: 'Replaces WebGL scenes with calm static gradient backdrops.',
  },
  {
    key: 'disableAmbientSound',
    label: 'Disable ambient sound',
    description: 'Stops and locks the Sound Sanctuary & background audio.',
  },
  {
    key: 'simplifiedMode',
    label: 'Simplified visual mode',
    description: 'Reduces glow layers, cursor trails, and visual density.',
  },
];

export function ComfortSettingsControl() {
  const { settings, toggleSetting, resetSettings, activeCount } = useComfort();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerButtonRef = useRef<HTMLButtonElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    closeButtonRef.current?.focus();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        triggerButtonRef.current?.focus();
      }
    };
    const onPointerDown = (e: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('pointerdown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('pointerdown', onPointerDown);
    };
  }, [open]);

  return (
    <div
      ref={containerRef}
      role="region"
      aria-label="Comfort and accessibility settings"
      className="pb-safe fixed right-2.5 bottom-2.5 z-40 flex flex-col items-end gap-2 sm:right-5 sm:bottom-5"
    >
      {open && (
        <div
          id="comfort-settings-dialog"
          role="dialog"
          aria-modal="false"
          aria-labelledby="comfort-settings-title"
          className="animate-sheet-up max-h-[min(70vh,540px)] w-[calc(100vw-1.25rem)] max-w-[340px] overflow-y-auto rounded-2xl border border-[#E9D5FF]/18 bg-[#241044] p-4 shadow-[0_24px_60px_rgba(19,11,38,0.88)]"
        >
          <div className="flex items-start justify-between gap-2 border-b border-[#E9D5FF]/14 pb-3">
            <div>
              <h2
                id="comfort-settings-title"
                className="font-serif text-base font-normal text-[#FFF8FC]"
              >
                Comfort &amp; Accessibility
              </h2>
              <p className="mt-0.5 text-[11px] text-[#E9D5FF]/85">
                Adjust motion, sound, contrast, and text size to what feels easiest right now.
              </p>
            </div>
            <button
              ref={closeButtonRef}
              type="button"
              onClick={() => {
                setOpen(false);
                triggerButtonRef.current?.focus();
              }}
              aria-label="Close comfort settings"
              className="inline-flex min-h-[36px] min-w-[36px] shrink-0 cursor-pointer items-center justify-center rounded-lg border border-[#E9D5FF]/18 bg-[#130B26] text-[#E9D5FF] hover:border-[#F044A7]/60 hover:text-[#FFF8FC]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="mt-3 space-y-2">
            {COMFORT_OPTIONS.map((opt) => {
              const checked = settings[opt.key];
              return (
                <button
                  key={opt.key}
                  type="button"
                  role="switch"
                  aria-checked={checked}
                  onClick={() => toggleSetting(opt.key)}
                  className={`flex w-full cursor-pointer items-start justify-between gap-3 rounded-xl border p-2.5 text-left transition-colors ${
                    checked
                      ? 'border-[#F044A7]/70 bg-[#130B26] text-[#FFF8FC]'
                      : 'border-[#E9D5FF]/14 bg-[#130B26]/70 text-[#E9D5FF] hover:border-[#E9D5FF]/32'
                  }`}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs font-semibold text-[#FFF8FC]">{opt.label}</span>
                    <span className="mt-0.5 block text-[11px] leading-snug text-[#E9D5FF]/85">
                      {opt.description}
                    </span>
                  </span>
                  <span
                    aria-hidden="true"
                    className={`mt-0.5 inline-flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors ${
                      checked ? 'bg-[#F044A7]' : 'bg-[#241044] ring-1 ring-[#E9D5FF]/30'
                    }`}
                  >
                    <span
                      className={`h-4 w-4 rounded-full bg-[#FFF8FC] transition-transform ${
                        checked ? 'translate-x-4' : 'translate-x-0'
                      }`}
                    />
                  </span>
                </button>
              );
            })}
          </div>

          <div className="mt-3 flex items-center justify-between gap-2 border-t border-[#E9D5FF]/14 pt-3">
            <span className="text-[11px] text-[#E9D5FF]/85">
              {activeCount > 0 ? `${activeCount} active` : 'Standard comfort'}
            </span>
            <button
              type="button"
              onClick={resetSettings}
              className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-lg border border-[#E9D5FF]/20 bg-[#130B26] px-2.5 py-1 text-xs font-medium text-[#E9D5FF] hover:border-[#FFC66D]/55 hover:text-[#FFF8FC]"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Reset defaults
            </button>
          </div>
        </div>
      )}

      <button
        ref={triggerButtonRef}
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-controls="comfort-settings-dialog"
        aria-label="Comfort and accessibility settings"
        className={`inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-semibold shadow-[0_12px_36px_rgba(19,11,38,0.72)] transition-all whitespace-nowrap sm:min-h-[42px] sm:gap-2 sm:px-3.5 sm:py-2 ${
          open || activeCount > 0
            ? 'border-[#FFC66D]/75 bg-[#241044]/95 text-[#FFC66D]'
            : 'border-[#E9D5FF]/20 bg-[#241044]/95 text-[#FFF8FC] hover:border-[#F044A7]/60'
        }`}
      >
        <Sliders className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>Comfort</span>
        {activeCount > 0 && (
          <span className="inline-flex h-4 min-w-[16px] items-center justify-center rounded-md bg-[#FFC66D] px-1 text-[10px] font-bold text-[#130B26]">
            {activeCount}
          </span>
        )}
      </button>
    </div>
  );
}

import { useReducedMotion } from 'motion/react';
import { useComfort } from '../context/ComfortContext';

interface ListeningWaveProps {
  variant?: 'bars' | 'ribbon';
  className?: string;
}

const WAVE_BAR_HEIGHTS = [
  28, 46, 68, 52, 84, 62, 92, 48, 76, 88, 54, 72, 42, 66, 82, 50, 38, 26,
];

export function ListeningWave({ variant = 'bars', className = '' }: ListeningWaveProps) {
  const osReducedMotion = useReducedMotion();
  const { settings } = useComfort();
  const motionPaused = Boolean(osReducedMotion || settings.reduceMotion || settings.simplifiedMode);

  if (variant === 'ribbon') {
    return (
      <div
        aria-hidden="true"
        className={`pointer-events-none relative w-full overflow-hidden py-3 ${className}`}
      >
        <svg
          viewBox="0 0 1200 64"
          preserveAspectRatio="none"
          className="h-10 w-full sm:h-12"
          fill="none"
        >
          <path
            d="M0 32 C 150 8, 300 56, 450 32 C 600 8, 750 56, 900 32 C 1050 8, 1140 44, 1200 32"
            stroke="#F044A7"
            strokeOpacity="0.52"
            strokeWidth="1.6"
            className={motionPaused ? '' : 'animate-wave-drift'}
          />
          <path
            d="M0 36 C 180 58, 320 12, 500 36 C 680 60, 820 14, 1000 36 C 1100 48, 1160 24, 1200 36"
            stroke="#FFC66D"
            strokeOpacity="0.48"
            strokeWidth="1.35"
            className={motionPaused ? '' : 'animate-wave-drift-slow'}
          />
        </svg>
      </div>
    );
  }

  return (
    <div
      aria-hidden="true"
      className={`inline-flex h-8 items-center gap-[3px] sm:gap-1 ${className}`}
    >
      {WAVE_BAR_HEIGHTS.map((heightPct, idx) => (
        <span
          key={idx}
          style={{
            height: `${heightPct}%`,
            animationDelay: motionPaused ? undefined : `${(idx % 6) * 0.24}s`,
          }}
          className={`${motionPaused ? '' : 'animate-wave-bar '}w-[3px] origin-center rounded-full ${
            idx % 3 === 0
              ? 'bg-[#F044A7]/80'
              : idx % 3 === 1
                ? 'bg-[#FF795C]/80'
                : 'bg-[#FFC66D]/80'
          }`}
        />
      ))}
    </div>
  );
}

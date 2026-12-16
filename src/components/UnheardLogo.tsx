import { useId } from 'react';
import { siteConfig } from '../config/siteConfig';

export type UnheardLogoSize = 'xs' | 'sm' | 'md' | 'lg';

interface UnheardMarkProps {
  className?: string;
  decorative?: boolean;
  label?: string;
}

export function UnheardMark({
  className = 'h-7 w-7',
  decorative = true,
  label = `${siteConfig.brandName} — ${siteConfig.tagline}`,
}: UnheardMarkProps) {
  const uid = useId().replace(/:/g, '');
  const bgGradId = `unheard-bg-${uid}`;
  const orbitGradId = `unheard-orbit-${uid}`;
  const waveGradId = `unheard-wave-${uid}`;
  const orbGlowId = `unheard-orb-${uid}`;

  return (
    <svg
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`shrink-0 ${className}`}
      aria-hidden={decorative ? true : undefined}
      role={decorative ? undefined : 'img'}
      aria-label={decorative ? undefined : label}
    >
      <defs>
        <linearGradient id={bgGradId} x1="2" y1="2" x2="34" y2="34" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#2A1450" />
          <stop offset="100%" stopColor="#130B26" />
        </linearGradient>
        <linearGradient
          id={orbitGradId}
          x1="6.5"
          y1="23.5"
          x2="27.5"
          y2="11.5"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#8B5CF6" stopOpacity="0.45" />
          <stop offset="55%" stopColor="#F044A7" stopOpacity="0.88" />
          <stop offset="100%" stopColor="#FFC66D" stopOpacity="0.95" />
        </linearGradient>
        <linearGradient id={waveGradId} x1="9" y1="19" x2="27" y2="19" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F044A7" />
          <stop offset="55%" stopColor="#FF795C" />
          <stop offset="100%" stopColor="#FFC66D" />
        </linearGradient>
        <radialGradient id={orbGlowId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FFC66D" stopOpacity="0.42" />
          <stop offset="100%" stopColor="#FFC66D" stopOpacity="0" />
        </radialGradient>
      </defs>

      <rect
        x="1.5"
        y="1.5"
        width="33"
        height="33"
        rx="10"
        fill={`url(#${bgGradId})`}
        stroke="#E9D5FF"
        strokeOpacity="0.24"
        strokeWidth="1"
      />

      {/* Sweeping celestial orbital curve */}
      <path
        d="M 6.5 23.5 C 9.5 11.5, 20.5 7.5, 27.5 11.5"
        stroke={`url(#${orbitGradId})`}
        strokeWidth="1.65"
        strokeLinecap="round"
      />

      {/* Subtle lower horizon arc */}
      <path
        d="M 10 26.8 C 16.2 29.5, 24.4 27.8, 28.6 22.4"
        stroke="#E9D5FF"
        strokeOpacity="0.32"
        strokeWidth="1.2"
        strokeLinecap="round"
      />

      {/* Small warm-gold celestial orb */}
      <circle cx="27.2" cy="11.2" r="4.2" fill={`url(#${orbGlowId})`} />
      <circle cx="27.2" cy="11.2" r="2.25" fill="#FFC66D" />

      {/* Calm listening soundwave */}
      <line
        x1="10.2"
        y1="18.6"
        x2="10.2"
        y2="22.4"
        stroke={`url(#${waveGradId})`}
        strokeWidth="2.3"
        strokeLinecap="round"
      />
      <line
        x1="14.1"
        y1="15.4"
        x2="14.1"
        y2="24"
        stroke={`url(#${waveGradId})`}
        strokeWidth="2.3"
        strokeLinecap="round"
      />
      <line
        x1="18"
        y1="12.8"
        x2="18"
        y2="25.2"
        stroke={`url(#${waveGradId})`}
        strokeWidth="2.3"
        strokeLinecap="round"
      />
      <line
        x1="21.9"
        y1="15.8"
        x2="21.9"
        y2="23.6"
        stroke={`url(#${waveGradId})`}
        strokeWidth="2.3"
        strokeLinecap="round"
      />
      <line
        x1="25.8"
        y1="18.2"
        x2="25.8"
        y2="22.2"
        stroke={`url(#${waveGradId})`}
        strokeWidth="2.3"
        strokeLinecap="round"
      />
    </svg>
  );
}

interface UnheardLogoProps {
  size?: UnheardLogoSize;
  showTagline?: boolean;
  showWordmark?: boolean;
  layout?: 'stack' | 'inline';
  suffix?: string;
  className?: string;
}

const SIZE_CLASSES: Record<
  UnheardLogoSize,
  { icon: string; wordmark: string; tagline: string; gap: string }
> = {
  xs: {
    icon: 'h-5 w-5',
    wordmark: 'text-xs sm:text-sm tracking-wide',
    tagline: 'text-[11px] sm:text-sm',
    gap: 'gap-2',
  },
  sm: {
    icon: 'h-7 w-7',
    wordmark: 'text-xl tracking-tight',
    tagline: 'text-[11px]',
    gap: 'gap-2.5',
  },
  md: {
    icon: 'h-9 w-9',
    wordmark: 'text-xl tracking-tight',
    tagline: 'text-xs',
    gap: 'gap-3',
  },
  lg: {
    icon: 'h-11 w-11',
    wordmark: 'text-2xl tracking-tight',
    tagline: 'text-xs sm:text-sm',
    gap: 'gap-3.5',
  },
};

export function UnheardLogo({
  size = 'sm',
  showTagline = false,
  showWordmark = true,
  layout = 'stack',
  suffix,
  className = '',
}: UnheardLogoProps) {
  const styles = SIZE_CLASSES[size];

  if (!showWordmark) {
    return <UnheardMark className={`${styles.icon} ${className}`} decorative={false} />;
  }

  if (layout === 'inline') {
    return (
      <span className={`inline-flex items-center ${styles.gap} ${className}`}>
        <UnheardMark className={styles.icon} decorative />
        <span className="inline-flex flex-wrap items-center">
          <span className={`font-display font-semibold text-[#FFF8FC] whitespace-nowrap ${styles.wordmark}`}>
            {siteConfig.brandName}
          </span>
          {suffix && (
            <span className={`font-display font-semibold text-[#E9D5FF]/85 whitespace-nowrap ${styles.wordmark}`}>
              {' '}— {suffix}
            </span>
          )}
          {showTagline && (
            <>
              <span aria-hidden="true" className="mx-1.5 text-[#E9D5FF]/35 sm:mx-2">
                ·
              </span>
              <span className={`font-medium text-[#FFC66D] whitespace-nowrap ${styles.tagline}`}>
                {siteConfig.tagline}
              </span>
            </>
          )}
        </span>
      </span>
    );
  }

  return (
    <span className={`inline-flex items-center ${styles.gap} ${className}`}>
      <UnheardMark className={styles.icon} decorative />
      <span className="inline-flex flex-col leading-none">
        <span className={`font-display font-semibold text-[#FFF8FC] whitespace-nowrap ${styles.wordmark}`}>
          {siteConfig.brandName}
          {suffix ? ` — ${suffix}` : ''}
        </span>
        {showTagline && (
          <span className={`mt-1 font-medium tracking-wide text-[#FFC66D]/90 ${styles.tagline}`}>
            {siteConfig.tagline}
          </span>
        )}
      </span>
    </span>
  );
}

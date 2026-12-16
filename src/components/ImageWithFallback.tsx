import { useState } from 'react';
import { Feather } from 'lucide-react';

interface ImageWithFallbackProps {
  src: string;
  webpSrcSet?: string;
  sizes?: string;
  alt: string;
  fallbackTitle: string;
  fallbackSubtitle: string;
  className?: string;
  loading?: 'eager' | 'lazy';
  fetchPriority?: 'high' | 'low' | 'auto';
  width?: number;
  height?: number;
}

export function ImageWithFallback({
  src,
  webpSrcSet,
  sizes = '(max-width: 1024px) 100vw, 45vw',
  alt,
  fallbackTitle,
  fallbackSubtitle,
  className = '',
  loading = 'lazy',
  fetchPriority = 'auto',
  width,
  height,
}: ImageWithFallbackProps) {
  const [hasError, setHasError] = useState(false);

  if (hasError) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={`flex flex-col items-center justify-center bg-lavender-mist p-8 text-center text-[#14213D] ${className}`}
      >
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full border border-[#14213D]/15 bg-[#FAF7F2]/80">
          <Feather className="h-5 w-5 text-[#4C6E91]" aria-hidden="true" />
        </div>
        <p className="font-display text-lg font-medium text-[#14213D]">{fallbackTitle}</p>
        <p className="mt-1 max-w-xs text-sm text-[#4A5568]">{fallbackSubtitle}</p>
      </div>
    );
  }

  return (
    <picture className="block h-full w-full">
      {webpSrcSet && <source type="image/webp" srcSet={webpSrcSet} sizes={sizes} />}
      <img
        src={src}
        alt={alt}
        width={width}
        height={height}
        loading={loading}
        decoding="async"
        fetchPriority={fetchPriority}
        referrerPolicy="no-referrer"
        onError={() => setHasError(true)}
        className={className}
      />
    </picture>
  );
}

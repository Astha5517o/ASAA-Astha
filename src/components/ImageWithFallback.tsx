import { useState } from 'react';
import { Sprout } from 'lucide-react';

interface ImageWithFallbackProps {
  src?: string;
  alt: string;
  className?: string;
  fallbackLabel?: string;
  fallbackTone?: 'sage' | 'lavender' | 'academic' | 'peach';
}

const FALLBACK_BG: Record<string, string> = {
  sage: 'bg-surface-sage text-on-surface-sage',
  lavender: 'bg-surface-lavender text-on-surface-lavender',
  academic: 'bg-surface-academic text-on-surface-academic',
  peach: 'bg-surface-peach text-on-surface-peach',
};

export function ImageWithFallback({
  src,
  alt,
  className = '',
  fallbackLabel,
  fallbackTone = 'lavender',
}: ImageWithFallbackProps) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center gap-2 ${FALLBACK_BG[fallbackTone] ?? FALLBACK_BG.lavender} ${className}`}
        role="img"
        aria-label={alt}
      >
        <Sprout className="w-8 h-8 opacity-70" aria-hidden="true" />
        {fallbackLabel && (
          <span className="font-title text-sm font-bold opacity-80">{fallbackLabel}</span>
        )}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

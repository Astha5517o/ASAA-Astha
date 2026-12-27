import { useState } from 'react';

export const ASAA_LOGO_IMG = '/src/assets/images/asaa_logo_1798345352274.jpg';

export function AsaaLogo({ size = 40 }: { size?: number }) {
  const [failed, setFailed] = useState(false);

  return (
    <div
      className="rounded-xl bg-surface-lavender border border-outline-strong flex items-center justify-center clay-card shrink-0 overflow-hidden"
      style={{ width: size, height: size }}
    >
      {failed ? (
        <svg
          width={Math.round(size * 0.55)}
          height={Math.round(size * 0.55)}
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M12 3C9.5 6.5 7 9.5 7 13.5C7 16.5 9.2 19 12 19C14.8 19 17 16.5 17 13.5C17 9.5 14.5 6.5 12 3Z"
            fill="#5C569B"
          />
          <path
            d="M12 10V19"
            stroke="#F7F4FC"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          <circle cx="12" cy="21" r="1.5" fill="#7770B8" />
        </svg>
      ) : (
        <img
          src={ASAA_LOGO_IMG}
          alt="ASAA logo"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="w-full h-full object-cover scale-[1.22]"
        />
      )}
    </div>
  );
}

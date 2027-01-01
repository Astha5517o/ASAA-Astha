import React, { useEffect, useId, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  maxWidthClass?: string;
  tall?: boolean;
}

// Track stacked open sheets so Escape closes only the topmost one,
// each nested sheet sits above the previous one, and body scroll stays locked cleanly.
const openSheetStack: string[] = [];
let savedBodyOverflow = '';

export function BottomSheet({
  open,
  onClose,
  title,
  subtitle,
  children,
  maxWidthClass = 'max-w-lg',
  tall = false,
}: BottomSheetProps) {
  const sheetId = useId();
  const [stackIndex, setStackIndex] = useState(0);

  useEffect(() => {
    if (!open) return;

    if (openSheetStack.length === 0) {
      savedBodyOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
    }

    if (!openSheetStack.includes(sheetId)) {
      openSheetStack.push(sheetId);
    }
    setStackIndex(openSheetStack.indexOf(sheetId));

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && openSheetStack[openSheetStack.length - 1] === sheetId) {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);

    return () => {
      window.removeEventListener('keydown', handleKey);
      const idx = openSheetStack.indexOf(sheetId);
      if (idx >= 0) openSheetStack.splice(idx, 1);
      if (openSheetStack.length === 0) {
        document.body.style.overflow = savedBodyOverflow;
      }
    };
  }, [open, onClose, sheetId]);

  if (!open || typeof document === 'undefined') return null;

  const zIndex = 70 + stackIndex * 6;
  const mobileHeightClass = tall
    ? 'h-[88dvh] md:h-auto max-h-[92dvh] md:max-h-[88dvh]'
    : 'max-h-[92dvh] md:max-h-[88dvh]';

  return createPortal(
    <div
      style={{ zIndex }}
      className="fixed inset-0 bg-[#1F1F38]/46 md:backdrop-blur-[2px] flex items-end md:items-center justify-center fade-enter md:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`w-full ${maxWidthClass} ${mobileHeightClass} bg-surface rounded-t-3xl md:rounded-3xl px-4 pt-3.5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:px-5 md:p-6 border-t md:border border-outline asaa-card-lg flex flex-col gap-3.5 sheet-enter`}
      >
        <div
          className="w-11 h-1 rounded-full bg-outline-strong mx-auto md:hidden shrink-0"
          aria-hidden="true"
        />
        <div className="flex items-center justify-between gap-3 pb-2 border-b border-outline/70 shrink-0">
          <div className="min-w-0">
            <h2 className="font-title text-[18px] leading-[24px] font-bold text-on-surface truncate">
              {title}
            </h2>
            {subtitle && (
              <p className="font-body text-[12px] text-secondary-text truncate mt-0.5">
                {subtitle}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-10 h-10 rounded-full bg-background flex items-center justify-center text-secondary-text hover:text-on-surface hover:bg-surface-lavender transition-colors shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-0.5 -mx-0.5">
          <div className="flex flex-col gap-4 pb-3">{children}</div>
        </div>
      </div>
    </div>,
    document.body
  );
}

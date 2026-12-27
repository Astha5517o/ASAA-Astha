import React, { useEffect } from 'react';
import { X } from 'lucide-react';

interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  maxWidthClass?: string;
}

export function BottomSheet({
  open,
  onClose,
  title,
  children,
  maxWidthClass = 'max-w-lg',
}: BottomSheetProps) {
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-on-surface/30 backdrop-blur-[2px] flex items-end md:items-center justify-center fade-enter"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`w-full ${maxWidthClass} bg-surface rounded-t-2xl md:rounded-2xl p-gutter-xl border-t md:border border-outline clay-card-lg max-h-[88vh] overflow-y-auto flex flex-col gap-gutter-md sheet-enter`}
      >
        <div className="w-10 h-1 rounded-full bg-outline-strong mx-auto -mt-1 md:hidden shrink-0" aria-hidden="true" />
        <div className="flex items-center justify-between gap-gutter-md">
          <h2 className="font-title text-[18px] leading-[24px] font-bold text-on-surface">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-10 h-10 rounded-full bg-background flex items-center justify-center text-secondary-text hover:text-on-surface hover:bg-surface-lavender transition-colors shrink-0"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

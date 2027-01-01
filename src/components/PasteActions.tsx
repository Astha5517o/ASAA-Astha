import { useState } from 'react';
import { Check, ClipboardPaste, X } from 'lucide-react';

interface PasteActionsProps {
  value: string;
  onChange: (next: string) => void;
  pasteLabel?: string;
}

export function PasteActions({ value, onChange, pasteLabel = 'Paste' }: PasteActionsProps) {
  const [status, setStatus] = useState<'idle' | 'pasted' | 'manual'>('idle');

  const handlePaste = async () => {
    try {
      if (navigator.clipboard && typeof navigator.clipboard.readText === 'function') {
        const text = await navigator.clipboard.readText();
        if (text && text.trim()) {
          onChange(value.trim() ? `${value.trim()}\n${text.trim()}` : text.trim());
          setStatus('pasted');
          window.setTimeout(() => setStatus('idle'), 1600);
          return;
        }
      }
      setStatus('manual');
      window.setTimeout(() => setStatus('idle'), 2200);
    } catch {
      setStatus('manual');
      window.setTimeout(() => setStatus('idle'), 2200);
    }
  };

  return (
    <div className="inline-flex items-center gap-1.5 shrink-0">
      <button
        type="button"
        onClick={handlePaste}
        className="min-h-[34px] px-3 rounded-full bg-surface-lavender text-primary font-label text-[12px] font-bold inline-flex items-center gap-1.5 hover:opacity-90 active:scale-[0.98] transition-all cursor-pointer"
      >
        {status === 'pasted' ? (
          <>
            <Check className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Pasted</span>
          </>
        ) : status === 'manual' ? (
          <span>Hold box to paste</span>
        ) : (
          <>
            <ClipboardPaste className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{pasteLabel}</span>
          </>
        )}
      </button>
      {value.trim().length > 0 && (
        <button
          type="button"
          onClick={() => onChange('')}
          aria-label="Clear text"
          className="min-h-[34px] px-2.5 rounded-full bg-background border border-outline text-secondary-text hover:text-on-surface font-label text-[12px] font-bold inline-flex items-center gap-1 transition-colors cursor-pointer"
        >
          <X className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Clear</span>
        </button>
      )}
    </div>
  );
}

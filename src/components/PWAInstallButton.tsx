import { useState } from 'react';
import { Download, Smartphone, Share, MoreVertical } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { BottomSheet } from './BottomSheet';

interface PWAInstallButtonProps {
  variant?: 'card' | 'sidebar';
}

export function PWAInstallButton({ variant = 'card' }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuide(true);
  };

  return (
    <>
      {variant === 'sidebar' ? (
        <button
          type="button"
          onClick={handleClick}
          className="w-full px-gutter-md py-gutter-sm rounded-xl bg-surface-lavender/70 border border-outline text-left flex items-center gap-gutter-sm hover:bg-surface-lavender transition-colors"
        >
          <Smartphone className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
          <span className="font-label text-[12px] font-bold text-primary truncate">
            {isInstallable ? 'Install ASAA app' : 'Add to phone'}
          </span>
        </button>
      ) : (
        <button
          type="button"
          onClick={handleClick}
          className="w-full text-left bg-surface rounded-2xl p-gutter-lg border border-outline clay-card flex items-center justify-between gap-gutter-sm hover:border-outline-strong active:scale-[0.99] transition-transform"
        >
          <div className="flex items-center gap-gutter-md min-w-0">
            <span className="w-10 h-10 rounded-full bg-surface-lavender text-primary flex items-center justify-center shrink-0">
              {isInstallable ? (
                <Download className="w-5 h-5" aria-hidden="true" />
              ) : (
                <Smartphone className="w-5 h-5" aria-hidden="true" />
              )}
            </span>
            <div className="min-w-0">
              <p className="font-title text-[15px] font-bold text-on-surface truncate">
                Install ASAA on your phone
              </p>
              <p className="font-body text-[12px] text-secondary-text truncate">
                {isInstallable
                  ? 'Add to your home screen with offline support'
                  : isIOS
                    ? 'Tap for iPhone / iPad Safari steps'
                    : 'Tap for quick Home Screen install steps'}
              </p>
            </div>
          </div>
          <span className="px-gutter-md py-1.5 rounded-full bg-primary text-on-primary font-label text-[12px] font-bold shrink-0">
            {isInstallable ? 'Install' : 'How'}
          </span>
        </button>
      )}

      <BottomSheet
        open={showGuide}
        onClose={() => setShowGuide(false)}
        title="Install ASAA on your phone"
        maxWidthClass="max-w-md"
      >
        <div className="flex flex-col gap-gutter-md">
          {isIOS ? (
            <div className="bg-surface-lavender rounded-2xl p-gutter-lg border border-outline flex flex-col gap-gutter-sm">
              <div className="flex items-center gap-2 text-primary font-title text-[15px] font-bold">
                <Share className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>iPhone &amp; iPad (Safari)</span>
              </div>
              <ol className="list-decimal list-inside font-body text-[14px] text-on-surface flex flex-col gap-1.5">
                <li>Open your shared ASAA link in Safari.</li>
                <li>Tap the <strong>Share</strong> icon in the toolbar.</li>
                <li>Scroll down and tap <strong>Add to Home Screen</strong>.</li>
                <li>Tap <strong>Add</strong> to launch ASAA like an app.</li>
              </ol>
            </div>
          ) : (
            <div className="bg-surface-lavender rounded-2xl p-gutter-lg border border-outline flex flex-col gap-gutter-sm">
              <div className="flex items-center gap-2 text-primary font-title text-[15px] font-bold">
                <MoreVertical className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Android (Chrome)</span>
              </div>
              <ol className="list-decimal list-inside font-body text-[14px] text-on-surface flex flex-col gap-1.5">
                <li>Open your shared ASAA link in Chrome.</li>
                <li>Tap the <strong>three-dot menu</strong> in the top-right.</li>
                <li>Tap <strong>Install app</strong> or <strong>Add to Home screen</strong>.</li>
                <li>Confirm to place the ASAA logo on your home screen.</li>
              </ol>
            </div>
          )}

          <p className="font-body text-[12px] text-secondary-text">
            Tip: Always install from your standalone app link (outside the preview frame) so your cute ASAA icon opens fullscreen.
          </p>

          <button
            type="button"
            onClick={() => setShowGuide(false)}
            className="w-full py-gutter-md rounded-full bg-primary text-on-primary font-label text-[14px] font-bold clay-btn"
          >
            Got it
          </button>
        </div>
      </BottomSheet>
    </>
  );
}

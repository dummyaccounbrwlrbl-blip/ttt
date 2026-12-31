import React, { useState } from 'react';
import { Download, WifiOff } from 'lucide-react';
import { usePWAInstall, useOnlineStatus } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        data-tv-focusable
        onClick={install}
        className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#18181C] hover:bg-[#27272E] border border-white/10 text-xs font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Download className="w-3.5 h-3.5" />
        Install App
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          data-tv-focusable
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-white/10 bg-[#18181C] text-xs font-medium text-[#E4E4E7] hover:bg-[#27272E] whitespace-nowrap shrink-0 cursor-pointer"
        >
          Install on iOS
        </button>

        {showIOSGuide && (
          <div
            data-tv-scope="modal"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
            onClick={() => setShowIOSGuide(false)}
          >
            <div
              className="w-full max-w-sm rounded-2xl bg-[#111114] border border-white/10 p-6 space-y-4"
              onClick={(e) => e.stopPropagation()}
            >
              <h3 className="font-display text-lg font-semibold text-white">
                Install DeckTV on iPhone or iPad
              </h3>
              <p className="text-sm text-[#A1A1AA] leading-relaxed">
                Tap the <strong className="text-white">Share</strong> button in Safari, then choose{' '}
                <strong className="text-white">Add to Home Screen</strong>.
              </p>
              <button
                type="button"
                data-tv-focusable
                onClick={() => setShowIOSGuide(false)}
                className="w-full py-2.5 rounded-lg bg-[#18181C] hover:bg-[#27272E] text-sm font-medium text-white cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-lg bg-[#78350F] border border-[#F59E0B]/40 px-3.5 py-2 text-xs font-medium text-[#FEF3C7] shadow-lg">
      <WifiOff className="w-3.5 h-3.5" />
      <span>Offline — reconnect to load or post YouTube comments.</span>
    </div>
  );
};

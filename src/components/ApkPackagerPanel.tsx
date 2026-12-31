import React, { useState } from 'react';
import { Download, Copy, Check, Tv, Terminal, X, ExternalLink } from 'lucide-react';
import { generateAndroidTvApkProject } from '../utils/apkPackager';
import { PWAInstallButton } from './PWAInstallButton';
import appBanner from '../assets/images/tv_app_banner_1798744695994.jpg';

interface ApkPackagerPanelProps {
  onClose?: () => void;
  isModal?: boolean;
}

export const ApkPackagerPanel: React.FC<ApkPackagerPanelProps> = ({
  onClose,
  isModal = false,
}) => {
  const defaultUrl =
    typeof window !== 'undefined' ? window.location.origin : 'https://decktv.app';
  const [appName, setAppName] = useState('DeckTV');
  const [packageName, setPackageName] = useState('tv.deck.comment');
  const [versionName, setVersionName] = useState('1.0.0');
  const [startUrl, setStartUrl] = useState(defaultUrl);
  const [preferTvKeyboardIme, setPreferTvKeyboardIme] = useState(true);
  const [isBuilding, setIsBuilding] = useState(false);
  const [copiedCmd, setCopiedCmd] = useState<string | null>(null);
  const [downloadNotice, setDownloadNotice] = useState<string | null>(null);

  const adbCommand = `adb connect <TV_IP>:5555 && adb install -r app-debug.apk`;
  const bubblewrapCommand = `npx @bubblewrap/cli init --manifest ${startUrl.replace(
    /\/$/,
    ''
  )}/manifest.webmanifest && npx @bubblewrap/cli build`;

  const copyCommand = async (key: string, cmd: string) => {
    try {
      await navigator.clipboard.writeText(cmd);
      setCopiedCmd(key);
      setTimeout(() => setCopiedCmd(null), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleDownloadZip = async () => {
    setIsBuilding(true);
    setDownloadNotice(null);
    try {
      const blob = await generateAndroidTvApkProject({
        appName: appName.trim() || 'DeckTV',
        packageName: packageName.trim() || 'tv.deck.comment',
        versionName: versionName.trim() || '1.0.0',
        versionCode: 1,
        startUrl: startUrl.trim() || defaultUrl,
        useCustomTabsForAuth: true,
        preferTvKeyboardIme,
      });

      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${(appName.trim() || 'DeckTV').replace(/\s+/g, '-')}-AndroidTV-APK-Project.zip`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setDownloadNotice(
        'Downloaded Android TV APK Gradle project. Push to GitHub to auto-build the APK, or run gradle assembleDebug locally.'
      );
    } catch {
      setDownloadNotice('Failed to package the Android TV project. Please try again.');
    } finally {
      setIsBuilding(false);
    }
  };

  const body = (
    <div className="space-y-8">
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-1.5">
          <h2 className="font-display text-2xl sm:text-3xl font-semibold text-white">
            Android TV APK Package
          </h2>
          <p className="text-sm sm:text-base text-[#A1A1AA] max-w-2xl leading-relaxed">
            Download a ready-to-compile Kotlin Android TV project configured with a Leanback home
            tile, full D-pad & TV keyboard support, Google sign-in, and direct two-way linking to
            the official YouTube TV app.
          </p>
        </div>

        {onClose && (
          <button
            type="button"
            data-tv-focusable
            onClick={onClose}
            aria-label="Close"
            className="p-2 rounded-lg text-[#A1A1AA] hover:text-white hover:bg-[#18181C] cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Android TV Leanback Tile Preview */}
        <div className="lg:col-span-5 space-y-5">
          <div className="space-y-2.5">
            <p className="text-xs font-medium text-[#A1A1AA]">
              Android TV Home Screen Banner (320×180)
            </p>
            <div className="relative aspect-video w-full max-w-[360px] overflow-hidden rounded-xl border border-white/15 shadow-xl bg-[#111114]">
              <img
                src={appBanner}
                alt="Android TV Leanback banner preview"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent" />
              <div className="absolute bottom-4 left-4 flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-[#E11D2E] flex items-center justify-center shadow-lg">
                  <Tv className="w-5 h-5 text-white" />
                </div>
                <div>
                  <p className="font-display text-lg font-bold text-white leading-tight">
                    {appName || 'DeckTV'}
                  </p>
                  <p className="text-[11px] text-[#D4D4D8] font-mono">
                    {packageName || 'tv.deck.comment'}
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="space-y-2 pt-2 border-t border-white/[0.08] text-sm text-[#A1A1AA] leading-relaxed">
            <p className="font-medium text-[#F4F4F5]">Included in the ZIP</p>
            <ul className="space-y-1.5 list-disc list-inside text-xs sm:text-sm">
              <li>
                <span className="font-mono text-[#E4E4E7]">AndroidManifest.xml</span> with{' '}
                <span className="font-mono">LEANBACK_LAUNCHER</span> & YouTube Share receiver
              </li>
              <li>
                <span className="font-mono text-[#E4E4E7]">MainActivity.kt</span> with{' '}
                <span className="font-mono">AndroidTVBridge.openInYouTube()</span>
              </li>
              <li>
                <span className="font-mono text-[#E4E4E7]">.github/workflows/build-apk.yml</span>{' '}
                for 1-click cloud APK builds
              </li>
              <li>Bundled launcher icons (512px, 192px) and 320×180 TV banner</li>
            </ul>
          </div>

          <div className="pt-1">
            <PWAInstallButton />
          </div>
        </div>

        {/* Builder form */}
        <div className="lg:col-span-7 space-y-5 rounded-2xl bg-[#111114] border border-white/[0.08] p-5 sm:p-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="space-y-1.5">
              <span className="text-xs font-medium text-[#A1A1AA]">App Name</span>
              <input
                type="text"
                data-tv-focusable
                value={appName}
                onChange={(e) => setAppName(e.target.value)}
                className="w-full rounded-lg bg-[#09090B] border border-white/[0.12] px-3.5 py-2.5 text-sm text-white"
              />
            </label>

            <label className="space-y-1.5">
              <span className="text-xs font-medium text-[#A1A1AA]">Package ID</span>
              <input
                type="text"
                data-tv-focusable
                value={packageName}
                onChange={(e) => setPackageName(e.target.value)}
                className="w-full rounded-lg bg-[#09090B] border border-white/[0.12] px-3.5 py-2.5 text-sm font-mono text-white"
              />
            </label>

            <label className="space-y-1.5 sm:col-span-2">
              <span className="text-xs font-medium text-[#A1A1AA]">
                Hosted DeckTV URL loaded by the APK
              </span>
              <input
                type="url"
                data-tv-focusable
                value={startUrl}
                onChange={(e) => setStartUrl(e.target.value)}
                className="w-full rounded-lg bg-[#09090B] border border-white/[0.12] px-3.5 py-2.5 text-sm font-mono text-white"
              />
            </label>

            <label className="space-y-1.5">
              <span className="text-xs font-medium text-[#A1A1AA]">Version</span>
              <input
                type="text"
                data-tv-focusable
                value={versionName}
                onChange={(e) => setVersionName(e.target.value)}
                className="w-full rounded-lg bg-[#09090B] border border-white/[0.12] px-3.5 py-2.5 text-sm font-mono text-white"
              />
            </label>

            <div className="flex items-end pb-1.5">
              <label className="flex items-center gap-2.5 cursor-pointer text-sm text-[#E4E4E7]">
                <input
                  type="checkbox"
                  data-tv-focusable
                  checked={preferTvKeyboardIme}
                  onChange={(e) => setPreferTvKeyboardIme(e.target.checked)}
                  className="w-4 h-4 accent-[#E11D2E]"
                />
                Enable TV Gboard IME default
              </label>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              data-tv-focusable
              disabled={isBuilding}
              onClick={handleDownloadZip}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-[#E11D2E] hover:bg-[#F43F5E] text-sm font-semibold text-white cursor-pointer disabled:opacity-60"
            >
              <Download className="w-4 h-4" />
              {isBuilding
                ? 'Packaging Project...'
                : 'Download Android TV APK Project (.zip)'}
            </button>
          </div>

          {downloadNotice && (
            <p className="text-xs text-[#E4E4E7] bg-[#18181C] border border-white/10 rounded-lg px-4 py-3 leading-relaxed">
              {downloadNotice}
            </p>
          )}

          {/* AFTVnews Downloader (Android TV / Google TV / Fire TV) */}
          <div className="space-y-3 pt-4 border-t border-white/[0.08]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-medium text-[#F4F4F5]">
                <Tv className="w-3.5 h-3.5 text-[#F43F5E]" />
                Get it in AFTVnews Downloader (no PC needed)
              </div>
              <a
                href="https://go.aftvnews.com"
                target="_blank"
                rel="noopener noreferrer"
                data-tv-focusable
                className="inline-flex items-center gap-1 text-xs font-medium text-[#A1A1AA] hover:text-white rounded px-1"
              >
                Make Short Code
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
            <p className="text-xs text-[#A1A1AA] leading-relaxed">
              Type this URL into <strong className="text-[#E4E4E7]">Downloader</strong> on your TV
              to open DeckTV right away, or push the downloaded ZIP to a public GitHub repo so the
              workflow publishes a direct{' '}
              <span className="font-mono text-[#E4E4E7]">DeckTV-AndroidTV.apk</span> install link
              for Downloader.
            </p>
            <div className="flex items-center gap-2 rounded-lg bg-[#09090B] border border-white/[0.08] px-3 py-2.5">
              <code className="flex-1 text-xs font-mono text-[#E4E4E7] overflow-x-auto whitespace-nowrap">
                {startUrl}
              </code>
              <button
                type="button"
                data-tv-focusable
                onClick={() => copyCommand('downloader', startUrl)}
                className="p-1.5 rounded text-[#A1A1AA] hover:text-white cursor-pointer shrink-0"
                aria-label="Copy Downloader URL"
              >
                {copiedCmd === 'downloader' ? (
                  <Check className="w-3.5 h-3.5 text-[#4ADE80]" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>

          {/* Sideload & TWA Commands */}
          <div className="space-y-3 pt-4 border-t border-white/[0.08]">
            <div className="flex items-center gap-2 text-xs font-medium text-[#A1A1AA]">
              <Terminal className="w-3.5 h-3.5" />
              Sideload built APK onto Android TV / Google TV
            </div>
            <div className="flex items-center gap-2 rounded-lg bg-[#09090B] border border-white/[0.08] px-3 py-2.5">
              <code className="flex-1 text-xs font-mono text-[#E4E4E7] overflow-x-auto whitespace-nowrap">
                {adbCommand}
              </code>
              <button
                type="button"
                data-tv-focusable
                onClick={() => copyCommand('adb', adbCommand)}
                className="p-1.5 rounded text-[#A1A1AA] hover:text-white cursor-pointer shrink-0"
                aria-label="Copy ADB command"
              >
                {copiedCmd === 'adb' ? (
                  <Check className="w-3.5 h-3.5 text-[#4ADE80]" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
              </button>
            </div>

            <div className="flex items-center gap-2 text-xs font-medium text-[#A1A1AA] pt-1">
              <Terminal className="w-3.5 h-3.5" />
              Or build a Trusted Web Activity APK directly via Bubblewrap
            </div>
            <div className="flex items-center gap-2 rounded-lg bg-[#09090B] border border-white/[0.08] px-3 py-2.5">
              <code className="flex-1 text-xs font-mono text-[#E4E4E7] overflow-x-auto whitespace-nowrap">
                {bubblewrapCommand}
              </code>
              <button
                type="button"
                data-tv-focusable
                onClick={() => copyCommand('twa', bubblewrapCommand)}
                className="p-1.5 rounded text-[#A1A1AA] hover:text-white cursor-pointer shrink-0"
                aria-label="Copy Bubblewrap command"
              >
                {copiedCmd === 'twa' ? (
                  <Check className="w-3.5 h-3.5 text-[#4ADE80]" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  if (isModal) {
    return (
      <div
        data-tv-scope="modal"
        role="dialog"
        aria-modal="true"
        className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
        onClick={(e) => {
          if (e.target === e.currentTarget && onClose) onClose();
        }}
      >
        <div className="w-full max-w-5xl rounded-2xl bg-[#09090B] border border-white/10 p-6 sm:p-8 max-h-[92vh] overflow-y-auto shadow-2xl">
          {body}
        </div>
      </div>
    );
  }

  return body;
};

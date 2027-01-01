import React from 'react';
import { Keyboard, Tv, Download, ArrowUpRight } from 'lucide-react';
import { GoogleSignInButton } from './GoogleSignInButton';
import heroCinema from '../assets/images/tv_hero_cinema_1798744695189.jpg';

interface SignedOutLandingProps {
  onSignIn: () => void;
  onSignInRedirect: () => void;
  onEnterGuest: () => void;
  isSigningIn: boolean;
  notice?: string | null;
  onOpenApkModal: () => void;
  sharedVideoId?: string | null;
  isTvBrowser?: boolean;
  liteMode?: boolean;
  onToggleLiteMode?: () => void;
}

export const SignedOutLanding: React.FC<SignedOutLandingProps> = ({
  onSignIn,
  onSignInRedirect,
  onEnterGuest,
  isSigningIn,
  notice,
  onOpenApkModal,
  sharedVideoId,
  isTvBrowser = false,
  liteMode = false,
  onToggleLiteMode,
}) => {
  return (
    <div className="min-h-screen bg-[#09090B] text-[#F4F4F5] flex flex-col">
      {/* Top Bar Contract: Brand — minimal links — primary action */}
      <header className="w-full max-w-[1440px] mx-auto px-6 md:px-12 py-6 flex items-center justify-between gap-8">
        <a
          href="/"
          className="font-display text-2xl font-bold tracking-tight text-white whitespace-nowrap shrink-0"
        >
          DeckTV
        </a>

        <nav className="hidden md:flex items-center gap-8 text-sm font-medium text-[#A1A1AA]">
          <a
            href="#features"
            data-tv-focusable
            className="hover:text-white transition-colors whitespace-nowrap shrink-0 rounded px-1 py-0.5"
          >
            TV Keyboard
          </a>
          <a
            href="#youtube-bridge"
            data-tv-focusable
            className="hover:text-white transition-colors whitespace-nowrap shrink-0 rounded px-1 py-0.5"
          >
            YouTube Link
          </a>
          <button
            type="button"
            data-tv-focusable
            onClick={onOpenApkModal}
            className="hover:text-white transition-colors whitespace-nowrap shrink-0 rounded px-1 py-0.5 cursor-pointer"
          >
            Android TV APK
          </button>
        </nav>

        <div className="shrink-0">
          <button
            type="button"
            data-tv-focusable
            onClick={isTvBrowser ? onSignInRedirect : onSignIn}
            disabled={isSigningIn}
            className="px-5 py-2.5 text-sm font-semibold rounded-lg bg-[#E11D2E] hover:bg-[#F43F5E] text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
          >
            {isSigningIn ? 'Signing in...' : 'Connect Google'}
          </button>
        </div>
      </header>

      {/* Main Split Cinema Hero */}
      <main className="flex-1 w-full max-w-[1440px] mx-auto px-6 md:px-12 py-8 md:py-12 flex flex-col justify-center">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          <div className="lg:col-span-5 flex flex-col justify-center space-y-6">
            {sharedVideoId && (
              <p className="text-sm font-medium text-[#F4F4F5] bg-[#18181C] border border-white/10 rounded-lg px-4 py-3">
                Video <span className="font-mono text-[#F43F5E]">{sharedVideoId}</span>{' '}
                is queued from YouTube. Sign in below to load its comments and reply from your TV.
              </p>
            )}

            <h1 className="font-display text-4xl sm:text-5xl lg:text-[3.5rem] font-semibold leading-[1.06] tracking-tight text-white">
              Comment on YouTube straight from your TV.
            </h1>

            <p className="text-base sm:text-lg leading-relaxed text-[#A1A1AA] max-w-xl">
              DeckTV pairs with the official YouTube app on Android TV. Sign in with your Google
              account to browse your videos, read full comment threads, and post replies using your
              TV keyboard or remote.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <GoogleSignInButton
                onClick={isTvBrowser ? onSignInRedirect : onSignIn}
                disabled={isSigningIn}
                label={isSigningIn ? 'Connecting YouTube...' : 'Sign in with Google'}
              />

              <button
                type="button"
                data-tv-focusable
                onClick={onEnterGuest}
                className="inline-flex items-center gap-2 h-12 px-5 rounded-[10px] bg-[#18181C] hover:bg-[#222227] border border-white/10 text-sm font-semibold text-[#F4F4F5] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Watch as Guest
              </button>

              <button
                type="button"
                data-tv-focusable
                onClick={onOpenApkModal}
                className="inline-flex items-center gap-2 h-12 px-5 rounded-[10px] bg-[#111114] hover:bg-[#18181C] border border-white/10 text-sm font-medium text-[#E4E4E7] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                APK
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[#A1A1AA]">
              <button
                type="button"
                data-tv-focusable
                disabled={isSigningIn}
                onClick={isTvBrowser ? onSignIn : onSignInRedirect}
                className="underline underline-offset-4 hover:text-white transition-colors cursor-pointer disabled:opacity-50"
              >
                {isTvBrowser
                  ? 'Try pop-up sign-in instead'
                  : 'Trouble signing in on TV? Use redirect sign-in'}
              </button>

              {onToggleLiteMode && (
                <>
                  <span aria-hidden="true" className="text-[#3F3F46]">
                    ·
                  </span>
                  <button
                    type="button"
                    data-tv-focusable
                    onClick={onToggleLiteMode}
                    className={`underline underline-offset-4 cursor-pointer transition-colors ${
                      liteMode ? 'text-[#F4F4F5] font-medium' : 'hover:text-white'
                    }`}
                  >
                    {liteMode ? 'Lite Mode: On' : 'Old TV Lite Mode'}
                  </button>
                </>
              )}
            </div>

            {notice && (
              <div
                role="alert"
                className="text-sm text-[#FCA5A5] bg-[#450A0A]/50 border border-[#EF4444]/30 rounded-lg px-4 py-3 max-w-xl leading-relaxed break-words"
              >
                {notice}
              </div>
            )}

            <p className="text-xs text-[#71717A] leading-relaxed pt-1">
              Uses Google sign-in with YouTube permission to read your subscriptions, liked videos,
              and comment threads, and to post, edit, or delete comments only when you confirm.
            </p>
          </div>

          <div className="lg:col-span-7 relative rounded-2xl overflow-hidden bg-[#111114] border border-white/[0.08] min-h-[300px] lg:min-h-[460px]">
            <img
              src={heroCinema}
              alt="Minimalist living room with a mounted OLED television and remote control"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#09090B]/90 via-[#09090B]/20 to-transparent" />
            <div className="absolute bottom-6 left-6 right-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div>
                <p className="text-xs font-medium text-[#D4D4D8] tracking-wide">
                  Android TV Leanback · D-pad Ready · Official YouTube Bridge
                </p>
                <p className="font-display text-xl sm:text-2xl font-semibold text-white mt-1">
                  Built for the 10-foot screen and your living room keyboard.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Clean 3-column capability strip below split */}
        <section
          id="features"
          className="mt-14 pt-10 border-t border-white/[0.08] grid grid-cols-1 md:grid-cols-3 gap-10"
        >
          <div className="space-y-2.5">
            <div className="w-10 h-10 rounded-lg bg-[#18181C] border border-white/[0.08] flex items-center justify-center text-[#F4F4F5]">
              <Keyboard className="w-5 h-5" />
            </div>
            <h2 className="font-display text-lg font-semibold text-white">
              TV Keyboard & Remote Input
            </h2>
            <p className="text-sm text-[#A1A1AA] leading-relaxed">
              Type using your Android TV Gboard keyboard, Bluetooth keyboard, voice dictation, or
              the built-in large on-screen D-pad keyboard.
            </p>
          </div>

          <div id="youtube-bridge" className="space-y-2.5">
            <div className="w-10 h-10 rounded-lg bg-[#18181C] border border-white/[0.08] flex items-center justify-center text-[#F4F4F5]">
              <ArrowUpRight className="w-5 h-5" />
            </div>
            <h2 className="font-display text-lg font-semibold text-white">
              Connected to Official YouTube
            </h2>
            <p className="text-sm text-[#A1A1AA] leading-relaxed">
              Share a video from the official YouTube TV app to open its comments here, or jump
              right back to playback in YouTube with one press.
            </p>
          </div>

          <div className="space-y-2.5">
            <div className="w-10 h-10 rounded-lg bg-[#18181C] border border-white/[0.08] flex items-center justify-center text-[#F4F4F5]">
              <Tv className="w-5 h-5" />
            </div>
            <h2 className="font-display text-lg font-semibold text-white">
              Android TV APK Package
            </h2>
            <p className="text-sm text-[#A1A1AA] leading-relaxed">
              Download the complete Kotlin Android TV project with Leanback banner, Share intent
              receiver, and automated APK build workflow.
            </p>
          </div>
        </section>
      </main>
    </div>
  );
};

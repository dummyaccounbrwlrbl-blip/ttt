import React, { useEffect, useState } from 'react';
import {
  Link2,
  ExternalLink,
  Copy,
  Check,
  Bookmark,
  BookmarkCheck,
  Trash2,
  Play,
  Gauge,
  Tv,
  LogIn,
} from 'lucide-react';
import { extractVideoId, openInOfficialYouTubeApp } from '../services/youtube';
import { TVOnScreenKeyboard } from './TVOnScreenKeyboard';

interface SavedGuestVideo {
  id: string;
  label: string;
  addedAt: number;
}

interface GuestWatchModeProps {
  initialVideoId?: string | null;
  liteMode: boolean;
  onToggleLiteMode: () => void;
  onOpenApkModal: () => void;
  onSignIn: () => void;
  isSigningIn: boolean;
  onExitGuest: () => void;
}

const GUEST_SAVED_KEY = 'decktv_guest_saved_v1';

export const GuestWatchMode: React.FC<GuestWatchModeProps> = ({
  initialVideoId,
  liteMode,
  onToggleLiteMode,
  onOpenApkModal,
  onSignIn,
  isSigningIn,
  onExitGuest,
}) => {
  const [urlInput, setUrlInput] = useState('');
  const [activeVideoId, setActiveVideoId] = useState<string | null>(
    initialVideoId || null
  );
  const [inputError, setInputError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [draftComment, setDraftComment] = useState('');
  const [draftCopied, setDraftCopied] = useState(false);

  const [savedVideos, setSavedVideos] = useState<SavedGuestVideo[]>(() => {
    try {
      const raw = localStorage.getItem(GUEST_SAVED_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // Ignore storage errors
    }
    return [];
  });

  useEffect(() => {
    try {
      localStorage.setItem(GUEST_SAVED_KEY, JSON.stringify(savedVideos));
    } catch {
      // Ignore storage errors
    }
  }, [savedVideos]);

  const handleLoadUrl = (e: React.FormEvent) => {
    e.preventDefault();
    const id = extractVideoId(urlInput);
    if (!id) {
      setInputError(
        'Enter a valid YouTube link (youtube.com/watch?v=..., youtu.be/..., Shorts link) or 11-character video ID.'
      );
      return;
    }
    setInputError(null);
    setActiveVideoId(id);
  };

  const isSaved = activeVideoId
    ? savedVideos.some((v) => v.id === activeVideoId)
    : false;

  const handleToggleSave = () => {
    if (!activeVideoId) return;
    if (isSaved) {
      setSavedVideos((prev) => prev.filter((v) => v.id !== activeVideoId));
    } else {
      setSavedVideos((prev) => [
        {
          id: activeVideoId,
          label: `YouTube Video (${activeVideoId})`,
          addedAt: Date.now(),
        },
        ...prev,
      ]);
    }
  };

  const handleRemoveSaved = (id: string) => {
    setSavedVideos((prev) => prev.filter((v) => v.id !== id));
  };

  const handleCopyLink = async (id: string) => {
    try {
      await navigator.clipboard.writeText(
        `https://www.youtube.com/watch?v=${id}`
      );
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Clipboard may be blocked
    }
  };

  const handleCopyDraftAndOpen = async () => {
    if (!draftComment.trim()) return;
    try {
      await navigator.clipboard.writeText(draftComment.trim());
      setDraftCopied(true);
      setTimeout(() => setDraftCopied(false), 2400);
    } catch {
      // Clipboard may be blocked
    }
  };

  return (
    <div className="min-h-screen bg-[#09090B] text-[#F4F4F5] flex flex-col">
      {/* Top Bar Contract: 3 zones */}
      <header className="sticky top-0 z-30 bg-[#09090B]/95 backdrop-blur-md border-b border-white/[0.08]">
        <div className="max-w-[1440px] mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            data-tv-focusable
            onClick={onExitGuest}
            className="font-display text-xl font-bold tracking-tight text-white whitespace-nowrap shrink-0 cursor-pointer rounded px-1"
          >
            DeckTV
          </button>

          <nav className="flex items-center gap-5 sm:gap-7 overflow-x-auto">
            <button
              type="button"
              data-tv-focusable
              onClick={onExitGuest}
              className="text-sm font-medium text-[#A1A1AA] hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sign-in Home
            </button>
            <button
              type="button"
              data-tv-focusable
              onClick={onOpenApkModal}
              className="text-sm font-medium text-[#A1A1AA] hover:text-white whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1.5"
            >
              <Tv className="w-3.5 h-3.5" />
              Android TV
            </button>
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              data-tv-focusable
              disabled={isSigningIn}
              onClick={onSignIn}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#E11D2E] hover:bg-[#F43F5E] text-xs font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              <LogIn className="w-3.5 h-3.5" />
              Sign in with Google
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-[1440px] mx-auto px-5 sm:px-8 py-6 sm:py-8 space-y-6">
        {/* Paste URL Toolbar + Lite Mode */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <form
            onSubmit={handleLoadUrl}
            className="flex-1 flex items-center gap-2 max-w-2xl"
          >
            <div className="relative flex-1">
              <Link2 className="w-4 h-4 text-[#71717A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                data-tv-focusable
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder="Paste any YouTube link, Shorts link, or video ID to watch..."
                className="w-full h-11 rounded-xl bg-[#111114] border border-white/[0.1] pl-10 pr-4 text-sm text-white placeholder-[#71717A] focus:border-white/30"
              />
            </div>
            <button
              type="submit"
              data-tv-focusable
              className="h-11 px-5 rounded-xl bg-[#F4F4F5] hover:bg-white text-sm font-semibold text-[#09090B] whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1.5"
            >
              <Play className="w-3.5 h-3.5" />
              Watch
            </button>
          </form>

          <button
            type="button"
            data-tv-focusable
            onClick={onToggleLiteMode}
            aria-pressed={liteMode}
            className={`h-11 px-3.5 rounded-xl border inline-flex items-center gap-2 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer self-start md:self-auto ${
              liteMode
                ? 'bg-[#F4F4F5] text-[#09090B] border-white'
                : 'bg-[#111114] hover:bg-[#18181C] border-white/[0.08] text-[#A1A1AA] hover:text-white'
            }`}
          >
            <Gauge className="w-3.5 h-3.5" />
            {liteMode ? 'Lite Mode: On' : 'Lite Mode'}
          </button>
        </div>

        {inputError && (
          <p
            role="alert"
            className="text-sm text-[#FCA5A5] bg-[#450A0A]/50 border border-[#EF4444]/30 rounded-xl px-4 py-3 max-w-2xl"
          >
            {inputError}
          </p>
        )}

        {/* Active Video Stage + TV Draft Composer */}
        {activeVideoId ? (
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-8 items-start">
            <div className="xl:col-span-7 space-y-4">
              <div className="aspect-video w-full overflow-hidden rounded-2xl bg-black border border-white/[0.08]">
                <iframe
                  key={activeVideoId}
                  title={`YouTube video ${activeVideoId}`}
                  src={`https://www.youtube.com/embed/${activeVideoId}?autoplay=1&rel=0&modestbranding=1`}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                  allowFullScreen
                  className="w-full h-full border-0"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-[#A1A1AA] font-mono">
                  Guest Watch · ID {activeVideoId}
                </p>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    data-tv-focusable
                    onClick={handleToggleSave}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border text-xs font-medium cursor-pointer ${
                      isSaved
                        ? 'bg-[#F4F4F5] text-[#09090B] border-white'
                        : 'bg-[#18181C] hover:bg-[#27272E] text-[#E4E4E7] border-white/[0.08]'
                    }`}
                  >
                    {isSaved ? (
                      <>
                        <BookmarkCheck className="w-3.5 h-3.5" />
                        Saved on TV
                      </>
                    ) : (
                      <>
                        <Bookmark className="w-3.5 h-3.5" />
                        Save to TV
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    data-tv-focusable
                    onClick={() => handleCopyLink(activeVideoId)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#18181C] hover:bg-[#27272E] border border-white/[0.08] text-xs font-medium text-[#E4E4E7] cursor-pointer"
                  >
                    {copiedId === activeVideoId ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-[#4ADE80]" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        Copy Link
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    data-tv-focusable
                    onClick={() => openInOfficialYouTubeApp(activeVideoId)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#E11D2E] hover:bg-[#F43F5E] text-xs font-semibold text-white cursor-pointer"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Open in YouTube App
                  </button>
                </div>
              </div>
            </div>

            <div className="xl:col-span-5 space-y-3">
              <TVOnScreenKeyboard
                value={draftComment}
                onChange={setDraftComment}
                onSubmit={handleCopyDraftAndOpen}
                contextLabel="TV Keyboard Draft Pad (Copy to YouTube)"
                placeholder="Type a comment with your TV keyboard, then copy it to paste in YouTube..."
                submitLabel={draftCopied ? 'Copied!' : 'Copy Draft'}
              />
              <p className="text-xs text-[#71717A] leading-relaxed px-1">
                Guest Mode lets you watch and draft notes with no login. Direct posting, likes,
                For You, and Shorts feeds require signing in with Google.
              </p>
            </div>
          </div>
        ) : (
          <div className="rounded-2xl bg-[#111114] border border-white/[0.08] p-8 sm:p-10 text-center space-y-3">
            <h1 className="font-display text-2xl sm:text-3xl font-semibold text-white">
              Guest Watch Mode
            </h1>
            <p className="text-sm sm:text-base text-[#A1A1AA] max-w-xl mx-auto leading-relaxed">
              Paste any YouTube video or Shorts link above (or share a video from the official
              YouTube TV app) to watch it right here without signing in.
            </p>
          </div>
        )}

        {/* Saved Videos on this TV (localStorage) */}
        <section className="space-y-4 pt-4 border-t border-white/[0.08]">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="font-display text-lg font-semibold text-white">
              Saved on this TV
            </h2>
            <span className="text-xs text-[#71717A] tabular-nums">
              {savedVideos.length} saved
            </span>
          </div>

          {savedVideos.length === 0 ? (
            <p className="text-sm text-[#71717A]">
              Videos you save while in Guest Mode will appear here for quick replay on your TV.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {savedVideos.map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl bg-[#111114] border border-white/[0.08] overflow-hidden flex flex-col"
                >
                  <button
                    type="button"
                    data-tv-focusable
                    onClick={() => setActiveVideoId(item.id)}
                    className="w-full text-left cursor-pointer group"
                  >
                    <div className="aspect-video w-full bg-black overflow-hidden">
                      <img
                        src={`https://i.ytimg.com/vi/${item.id}/hqdefault.jpg`}
                        alt={item.label}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <p className="px-3 pt-2.5 text-sm font-medium text-[#F4F4F5] font-mono truncate">
                      {item.id}
                    </p>
                  </button>
                  <div className="flex items-center justify-between px-3 py-2 text-xs text-[#A1A1AA]">
                    <button
                      type="button"
                      data-tv-focusable
                      onClick={() => openInOfficialYouTubeApp(item.id)}
                      className="inline-flex items-center gap-1 hover:text-white cursor-pointer"
                    >
                      <ExternalLink className="w-3 h-3" />
                      YouTube
                    </button>
                    <button
                      type="button"
                      data-tv-focusable
                      onClick={() => handleRemoveSaved(item.id)}
                      aria-label={`Remove saved video ${item.id}`}
                      className="inline-flex items-center gap-1 hover:text-[#FCA5A5] cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      Remove
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
};

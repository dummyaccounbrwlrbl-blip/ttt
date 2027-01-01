import React, { useCallback, useEffect, useState } from 'react';
import {
  Search,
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
  ArrowLeft,
  RefreshCw,
  ThumbsUp,
  MessageSquare,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import {
  extractVideoId,
  formatCount,
  openInOfficialYouTubeApp,
} from '../services/youtube';
import {
  type GuestComment,
  type GuestVideo,
  fetchGuestComments,
  fetchGuestTrending,
  formatGuestDuration,
  searchGuestNextPage,
  searchGuestVideos,
} from '../services/guestYouTube';
import { TVOnScreenKeyboard } from './TVOnScreenKeyboard';

interface SavedGuestVideo {
  id: string;
  title: string;
  channelTitle: string;
  thumbnailUrl: string;
}

type GuestTab = 'fyp' | 'saved';

interface GuestWatchModeProps {
  initialVideoId?: string | null;
  liteMode: boolean;
  onToggleLiteMode: () => void;
  onOpenApkModal: () => void;
  onSignIn: () => void;
  isSigningIn: boolean;
  onExitGuest: () => void;
}

const GUEST_SAVED_KEY = 'decktv_guest_saved_v2';
const GUEST_TOPICS = [
  { id: 'all', label: 'For You', query: '' },
  { id: 'gaming', label: 'Gaming', query: 'gaming' },
  { id: 'music', label: 'Music', query: 'music' },
  { id: 'comedy', label: 'Comedy', query: 'comedy' },
  { id: 'tech', label: 'Tech', query: 'tech review' },
  { id: 'sports', label: 'Sports', query: 'sports highlights' },
];

export const GuestWatchMode: React.FC<GuestWatchModeProps> = ({
  initialVideoId,
  liteMode,
  onToggleLiteMode,
  onOpenApkModal,
  onSignIn,
  isSigningIn,
  onExitGuest,
}) => {
  const [tab, setTab] = useState<GuestTab>('fyp');
  const [topicId, setTopicId] = useState('all');
  const [searchInput, setSearchInput] = useState('');
  const [activeSearchQuery, setActiveSearchQuery] = useState<string | null>(null);
  const [searchNextPage, setSearchNextPage] = useState<string | undefined>();
  const [isLoadingMore, setIsLoadingMore] = useState(false);

  const [videos, setVideos] = useState<GuestVideo[]>([]);
  const [isLoadingFeed, setIsLoadingFeed] = useState(true);
  const [feedError, setFeedError] = useState<string | null>(null);

  const [activeVideo, setActiveVideo] = useState<GuestVideo | null>(
    initialVideoId
      ? {
          id: initialVideoId,
          title: `YouTube Video (${initialVideoId})`,
          channelTitle: 'YouTube',
          thumbnailUrl: `https://i.ytimg.com/vi/${initialVideoId}/hqdefault.jpg`,
          views: -1,
          durationSec: 0,
          uploadedDate: '',
          isShort: false,
        }
      : null
  );

  const [comments, setComments] = useState<GuestComment[]>([]);
  const [isLoadingComments, setIsLoadingComments] = useState(false);
  const [commentError, setCommentError] = useState<string | null>(null);
  const [showPlayer, setShowPlayer] = useState(true);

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

  const loadFeed = useCallback(async (selectedTopicId: string) => {
    setIsLoadingFeed(true);
    setFeedError(null);
    setActiveSearchQuery(null);
    setSearchNextPage(undefined);
    try {
      const topicObj =
        GUEST_TOPICS.find((t) => t.id === selectedTopicId) || GUEST_TOPICS[0];
      if (!topicObj.query) {
        const list = await fetchGuestTrending('US');
        setVideos(list);
      } else {
        const res = await searchGuestVideos(topicObj.query, 'videos');
        setVideos(res.videos);
        setSearchNextPage(res.nextpage);
        setActiveSearchQuery(topicObj.query);
      }
    } catch (err) {
      setFeedError(
        err instanceof Error
          ? err.message
          : 'Could not load YouTube feed right now.'
      );
      setVideos([]);
    } finally {
      setIsLoadingFeed(false);
    }
  }, []);

  useEffect(() => {
    if (tab === 'fyp' && !activeVideo) {
      loadFeed(topicId);
    }
  }, [tab, topicId, activeVideo, loadFeed]);

  // Fetch real read-only comments when opening a video
  useEffect(() => {
    if (!activeVideo) return;
    let mounted = true;
    setIsLoadingComments(true);
    setCommentError(null);
    fetchGuestComments(activeVideo.id)
      .then((list) => {
        if (mounted) setComments(list);
      })
      .catch(() => {
        if (mounted) {
          setComments([]);
          setCommentError('Comments could not be loaded for this video.');
        }
      })
      .finally(() => {
        if (mounted) setIsLoadingComments(false);
      });
    return () => {
      mounted = false;
    };
  }, [activeVideo]);

  const handleSearchOrUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = searchInput.trim();
    if (!raw) return;

    const extracted = extractVideoId(raw);
    if (extracted) {
      setActiveVideo({
        id: extracted,
        title: `YouTube Video (${extracted})`,
        channelTitle: 'YouTube',
        thumbnailUrl: `https://i.ytimg.com/vi/${extracted}/hqdefault.jpg`,
        views: -1,
        durationSec: 0,
        uploadedDate: '',
        isShort: false,
      });
      return;
    }

    setActiveVideo(null);
    setTab('fyp');
    setIsLoadingFeed(true);
    setFeedError(null);
    setSearchNextPage(undefined);
    try {
      const res = await searchGuestVideos(raw, 'videos');
      setVideos(res.videos);
      setSearchNextPage(res.nextpage);
      setActiveSearchQuery(raw);
    } catch (err) {
      setFeedError(
        err instanceof Error ? err.message : 'Search failed. Please try again.'
      );
      setVideos([]);
    } finally {
      setIsLoadingFeed(false);
    }
  };

  const handleLoadMore = async () => {
    if (!activeSearchQuery || !searchNextPage || isLoadingMore) return;
    setIsLoadingMore(true);
    try {
      const res = await searchGuestNextPage(
        activeSearchQuery,
        searchNextPage,
        'videos'
      );
      setVideos((prev) => {
        const seen = new Set(prev.map((v) => v.id));
        return [...prev, ...res.videos.filter((v) => !seen.has(v.id))];
      });
      setSearchNextPage(res.nextpage);
    } catch {
      // Keep existing items on pagination error
    } finally {
      setIsLoadingMore(false);
    }
  };

  const isSaved = activeVideo
    ? savedVideos.some((v) => v.id === activeVideo.id)
    : false;

  const handleToggleSave = (v: GuestVideo) => {
    if (savedVideos.some((s) => s.id === v.id)) {
      setSavedVideos((prev) => prev.filter((s) => s.id !== v.id));
    } else {
      setSavedVideos((prev) => [
        {
          id: v.id,
          title: v.title,
          channelTitle: v.channelTitle,
          thumbnailUrl: v.thumbnailUrl,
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

  const handleCopyDraft = async () => {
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
            onClick={() => {
              setActiveVideo(null);
              setTab('fyp');
            }}
            className="font-display text-xl font-bold tracking-tight text-white whitespace-nowrap shrink-0 cursor-pointer rounded px-1"
          >
            DeckTV
          </button>

          <nav className="flex items-center gap-5 sm:gap-7 overflow-x-auto">
            <button
              type="button"
              data-tv-focusable
              onClick={() => {
                setActiveVideo(null);
                setTab('fyp');
              }}
              className={`text-sm font-medium whitespace-nowrap shrink-0 py-1 border-b-2 cursor-pointer transition-colors ${
                !activeVideo && tab === 'fyp'
                  ? 'text-white border-[#E11D2E]'
                  : 'text-[#A1A1AA] border-transparent hover:text-white'
              }`}
            >
              For You
            </button>
            <button
              type="button"
              data-tv-focusable
              onClick={() => {
                setActiveVideo(null);
                setTab('saved');
              }}
              className={`text-sm font-medium whitespace-nowrap shrink-0 py-1 border-b-2 cursor-pointer transition-colors ${
                !activeVideo && tab === 'saved'
                  ? 'text-white border-[#E11D2E]'
                  : 'text-[#A1A1AA] border-transparent hover:text-white'
              }`}
            >
              Saved ({savedVideos.length})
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
            <button
              type="button"
              data-tv-focusable
              onClick={onExitGuest}
              className="text-sm font-medium text-[#A1A1AA] hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
            >
              Exit Guest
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
              Sign in
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-[1440px] mx-auto px-5 sm:px-8 py-6 sm:py-8 space-y-6">
        {/* Search / Paste Link Toolbar */}
        {!activeVideo && (
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <form
              onSubmit={handleSearchOrUrl}
              className="flex-1 flex items-center gap-2 max-w-2xl"
            >
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-[#71717A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  data-tv-focusable
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Search YouTube or paste a video link / ID..."
                  className="w-full h-11 rounded-xl bg-[#111114] border border-white/[0.1] pl-10 pr-4 text-sm text-white placeholder-[#71717A] focus:border-white/30"
                />
              </div>
              <button
                type="submit"
                data-tv-focusable
                className="h-11 px-5 rounded-xl bg-[#F4F4F5] hover:bg-white text-sm font-semibold text-[#09090B] whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1.5"
              >
                <Play className="w-3.5 h-3.5" />
                Go
              </button>
            </form>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                data-tv-focusable
                onClick={onToggleLiteMode}
                aria-pressed={liteMode}
                className={`h-11 px-3.5 rounded-xl border inline-flex items-center gap-2 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                  liteMode
                    ? 'bg-[#F4F4F5] text-[#09090B] border-white'
                    : 'bg-[#111114] hover:bg-[#18181C] border-white/[0.08] text-[#A1A1AA] hover:text-white'
                }`}
              >
                <Gauge className="w-3.5 h-3.5" />
                {liteMode ? 'Lite Mode: On' : 'Lite Mode'}
              </button>
              <button
                type="button"
                data-tv-focusable
                onClick={() => loadFeed(topicId)}
                aria-label="Refresh feed"
                className="h-11 px-3.5 rounded-xl bg-[#111114] hover:bg-[#18181C] border border-white/[0.08] text-[#A1A1AA] hover:text-white inline-flex items-center gap-2 text-xs font-medium cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Refresh
              </button>
            </div>
          </div>
        )}

        {/* Active Video Watch View */}
        {activeVideo ? (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                data-tv-focusable
                onClick={() => setActiveVideo(null)}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#18181C] hover:bg-[#27272E] border border-white/[0.08] text-sm font-medium text-white cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                Back to Videos
              </button>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  data-tv-focusable
                  onClick={() => setShowPlayer((s) => !s)}
                  className="px-3.5 py-2 rounded-lg bg-[#18181C] hover:bg-[#27272E] border border-white/[0.08] text-xs font-medium text-[#E4E4E7] cursor-pointer"
                >
                  {showPlayer ? 'Focus Comments' : 'Show Video'}
                </button>

                <button
                  type="button"
                  data-tv-focusable
                  onClick={() => handleToggleSave(activeVideo)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border text-xs font-medium cursor-pointer ${
                    isSaved
                      ? 'bg-[#F4F4F5] text-[#09090B] border-white'
                      : 'bg-[#18181C] hover:bg-[#27272E] text-[#E4E4E7] border-white/[0.08]'
                  }`}
                >
                  {isSaved ? (
                    <>
                      <BookmarkCheck className="w-3.5 h-3.5" />
                      Saved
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
                  onClick={() => handleCopyLink(activeVideo.id)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#18181C] hover:bg-[#27272E] border border-white/[0.08] text-xs font-medium text-[#E4E4E7] cursor-pointer"
                >
                  {copiedId === activeVideo.id ? (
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
                  onClick={() => openInOfficialYouTubeApp(activeVideo.id)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#E11D2E] hover:bg-[#F43F5E] text-xs font-semibold text-white cursor-pointer"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Open in YouTube App
                </button>
              </div>
            </div>

            <div
              className={`grid grid-cols-1 gap-8 items-start ${
                showPlayer ? 'xl:grid-cols-12' : 'max-w-4xl mx-auto'
              }`}
            >
              {showPlayer && (
                <div className="xl:col-span-6 xl:sticky xl:top-20 space-y-3">
                  <div className="aspect-video w-full overflow-hidden rounded-2xl bg-black border border-white/[0.08]">
                    <iframe
                      key={activeVideo.id}
                      title={activeVideo.title}
                      src={`https://www.youtube.com/embed/${activeVideo.id}?autoplay=1&rel=0&modestbranding=1`}
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                      allowFullScreen
                      className="w-full h-full border-0"
                    />
                  </div>
                  <div className="space-y-1 px-1">
                    <h1 className="font-display text-xl sm:text-2xl font-semibold text-white leading-snug">
                      {activeVideo.title}
                    </h1>
                    <p className="text-sm text-[#A1A1AA]">
                      {activeVideo.channelTitle}
                      {activeVideo.views >= 0
                        ? ` · ${formatCount(activeVideo.views)} views`
                        : ''}
                      {activeVideo.uploadedDate
                        ? ` · ${activeVideo.uploadedDate}`
                        : ''}
                    </p>
                  </div>
                </div>
              )}

              <div className={showPlayer ? 'xl:col-span-6 space-y-6' : 'space-y-6'}>
                <TVOnScreenKeyboard
                  value={draftComment}
                  onChange={setDraftComment}
                  onSubmit={handleCopyDraft}
                  contextLabel="TV Keyboard Draft Pad (Copy to paste in YouTube)"
                  placeholder="Type your comment with your TV keyboard, then copy and open in YouTube..."
                  submitLabel={draftCopied ? 'Copied!' : 'Copy Draft'}
                />

                <section className="space-y-3 pt-2 border-t border-white/[0.08]">
                  <div className="flex items-center gap-2">
                    <MessageSquare className="w-4 h-4 text-[#A1A1AA]" />
                    <h2 className="font-display text-lg font-semibold text-white">
                      Comments (Read-Only in Guest Mode)
                    </h2>
                  </div>

                  {isLoadingComments ? (
                    <div className="py-8 flex justify-center">
                      <Loader2 className="w-5 h-5 animate-spin text-[#E11D2E]" />
                    </div>
                  ) : commentError ? (
                    <p className="text-sm text-[#A1A1AA]">{commentError}</p>
                  ) : comments.length === 0 ? (
                    <p className="text-sm text-[#A1A1AA]">No comments found.</p>
                  ) : (
                    <div className="divide-y divide-white/[0.06]">
                      {comments.map((c) => (
                        <article key={c.id} className="py-4 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-x-2 text-xs text-[#A1A1AA]">
                            <span className="font-semibold text-[#F4F4F5]">
                              {c.author}
                            </span>
                            {c.time && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>{c.time}</span>
                              </>
                            )}
                          </div>
                          <p className="text-sm text-[#E4E4E7] whitespace-pre-wrap break-words leading-relaxed">
                            {c.text}
                          </p>
                          <div className="flex items-center gap-3 text-xs text-[#A1A1AA] pt-0.5 tabular-nums">
                            <span className="inline-flex items-center gap-1">
                              <ThumbsUp className="w-3 h-3" />
                              {formatCount(c.likeCount)}
                            </span>
                            {c.replyCount > 0 && (
                              <span>{formatCount(c.replyCount)} replies</span>
                            )}
                          </div>
                        </article>
                      ))}
                    </div>
                  )}
                </section>
              </div>
            </div>
          </div>
        ) : tab === 'saved' ? (
          <section className="space-y-6">
            <div className="flex items-baseline justify-between gap-2">
              <h1 className="font-display text-2xl sm:text-3xl font-semibold text-white">
                Saved on this TV
              </h1>
              <span className="text-xs text-[#A1A1AA] tabular-nums">
                {savedVideos.length} saved
              </span>
            </div>

            {savedVideos.length === 0 ? (
              <div className="rounded-2xl bg-[#111114] border border-white/[0.08] p-10 text-center space-y-2">
                <p className="font-display text-lg font-medium text-white">
                  No saved videos yet
                </p>
                <p className="text-sm text-[#A1A1AA]">
                  Tap Save to TV while watching any video in Guest Mode to keep it here.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                {savedVideos.map((item) => (
                  <article key={item.id} className="space-y-2.5">
                    <button
                      type="button"
                      data-tv-focusable
                      onClick={() =>
                        setActiveVideo({
                          id: item.id,
                          title: item.title,
                          channelTitle: item.channelTitle,
                          thumbnailUrl: item.thumbnailUrl,
                          views: -1,
                          durationSec: 0,
                          uploadedDate: '',
                          isShort: false,
                        })
                      }
                      className="w-full text-left space-y-2 rounded-xl p-1 -m-1 cursor-pointer"
                    >
                      <div className="aspect-video w-full overflow-hidden rounded-xl bg-[#18181C] border border-white/[0.06]">
                        <img
                          src={`https://i.ytimg.com/vi/${item.id}/hqdefault.jpg`}
                          alt={item.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <h3 className="font-display text-[15px] font-semibold text-[#F4F4F5] line-clamp-2">
                        {item.title}
                      </h3>
                      <p className="text-xs text-[#A1A1AA] truncate">
                        {item.channelTitle}
                      </p>
                    </button>
                    <div className="flex items-center justify-between text-xs text-[#A1A1AA]">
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
                        className="inline-flex items-center gap-1 hover:text-[#FCA5A5] cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                        Remove
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        ) : (
          <section className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-0.5">
                <h1 className="font-display text-2xl sm:text-3xl font-semibold text-white">
                  {activeSearchQuery
                    ? `Results for "${activeSearchQuery}"`
                    : 'For You'}
                </h1>
                <p className="text-xs text-[#A1A1AA]">
                  Guest Mode · Browsing live YouTube videos without signing in
                </p>
              </div>

              <div className="flex items-center gap-1 p-1 rounded-xl bg-[#111114] border border-white/[0.08] overflow-x-auto">
                {GUEST_TOPICS.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    data-tv-focusable
                    onClick={() => {
                      setTopicId(t.id);
                      setSearchInput('');
                      setActiveSearchQuery(null);
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                      topicId === t.id && !activeSearchQuery
                        ? 'bg-[#F4F4F5] text-[#09090B]'
                        : 'text-[#A1A1AA] hover:text-white'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            {feedError ? (
              <div className="rounded-2xl bg-[#111114] border border-white/[0.08] p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <AlertCircle className="w-5 h-5 text-[#FCA5A5] shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <p className="font-display text-base font-semibold text-white">
                      Could not load Guest feed
                    </p>
                    <p className="text-sm text-[#A1A1AA] leading-relaxed">
                      {feedError} You can still paste any YouTube URL or video ID into the search
                      bar above.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  data-tv-focusable
                  onClick={() => loadFeed(topicId)}
                  className="px-5 py-2.5 rounded-lg bg-[#E11D2E] hover:bg-[#F43F5E] text-sm font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Retry
                </button>
              </div>
            ) : isLoadingFeed ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-x-6 gap-y-8">
                {Array.from({ length: 8 }).map((_, i) => (
                  <div key={i} className="space-y-3 animate-pulse">
                    <div className="aspect-video w-full rounded-xl bg-[#18181C]" />
                    <div className="h-4 w-11/12 rounded bg-[#18181C]" />
                    <div className="h-3 w-1/2 rounded bg-[#141417]" />
                  </div>
                ))}
              </div>
            ) : videos.length === 0 ? (
              <div className="rounded-2xl bg-[#111114] border border-white/[0.08] p-10 text-center space-y-2">
                <p className="font-display text-lg font-medium text-white">
                  No videos found
                </p>
                <p className="text-sm text-[#A1A1AA]">
                  Try a different search term or paste a YouTube video link above.
                </p>
              </div>
            ) : (
              <div className="space-y-8">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-x-6 gap-y-8">
                  {videos.map((v) => {
                    const dur = formatGuestDuration(v.durationSec);
                    return (
                      <article key={v.id} className="flex flex-col gap-2.5">
                        <button
                          type="button"
                          data-tv-focusable
                          onClick={() => setActiveVideo(v)}
                          className="w-full text-left flex flex-col gap-2.5 rounded-xl p-1 -m-1 cursor-pointer group"
                        >
                          <div className="relative aspect-video w-full overflow-hidden rounded-xl bg-[#18181C] border border-white/[0.06]">
                            <img
                              src={`https://i.ytimg.com/vi/${v.id}/hqdefault.jpg`}
                              alt={v.title}
                              referrerPolicy="no-referrer"
                              loading="lazy"
                              className="w-full h-full object-cover"
                            />
                            {dur && (
                              <span className="absolute bottom-2 right-2 font-mono text-[11px] font-medium text-white bg-black/80 px-2 py-0.5 rounded tabular-nums">
                                {dur}
                              </span>
                            )}
                          </div>
                          <div className="space-y-1 px-0.5">
                            <h3 className="font-display text-[15px] font-semibold leading-snug text-[#F4F4F5] line-clamp-2 group-hover:text-white">
                              {v.title}
                            </h3>
                            <div className="flex flex-wrap items-center gap-x-1.5 text-xs text-[#A1A1AA]">
                              <span className="truncate max-w-[180px]">
                                {v.channelTitle}
                              </span>
                              {v.views >= 0 && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="tabular-nums">
                                    {formatCount(v.views)} views
                                  </span>
                                </>
                              )}
                              {v.uploadedDate && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span>{v.uploadedDate}</span>
                                </>
                              )}
                            </div>
                          </div>
                        </button>
                      </article>
                    );
                  })}
                </div>

                {activeSearchQuery && searchNextPage && (
                  <div className="flex justify-center pt-2">
                    <button
                      type="button"
                      data-tv-focusable
                      disabled={isLoadingMore}
                      onClick={handleLoadMore}
                      className="px-6 py-2.5 rounded-xl bg-[#18181C] hover:bg-[#27272E] border border-white/[0.08] text-sm font-medium text-white cursor-pointer disabled:opacity-50"
                    >
                      {isLoadingMore ? 'Loading...' : 'Load More Videos'}
                    </button>
                  </div>
                )}
              </div>
            )}
          </section>
        )}
      </main>
    </div>
  );
};

import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Search,
  Link2,
  LogOut,
  RefreshCw,
  AlertCircle,
  Loader2,
  ArrowRight,
  Gauge,
} from 'lucide-react';
import {
  completeRedirectSignIn,
  formatAuthError,
  googleSignIn,
  googleSignInRedirect,
  initAuth,
  isLikelyTvOrEmbeddedBrowser,
  logout,
} from './services/auth';
import {
  YouTubeApiError,
  deleteComment,
  extractVideoId,
  fetchForYouVideos,
  fetchLikedVideos,
  fetchMyChannel,
  fetchPopularVideosPage,
  fetchSubscriptions,
  fetchVideosByIds,
  postTopLevelComment,
  replyToComment,
  searchVideos,
  updateComment,
} from './services/youtube';
import type {
  AppView,
  ConfirmationAction,
  YouTubeChannelProfile,
  YouTubeSubscription,
  YouTubeVideo,
} from './types/youtube';
import { useTVNavigation } from './hooks/useTVNavigation';
import { SignedOutLanding } from './components/SignedOutLanding';
import { VideoCard, VideoCardSkeleton } from './components/VideoCard';
import { VideoWatchComments } from './components/VideoWatchComments';
import { ShortsFeed } from './components/ShortsFeed';
import { GuestWatchMode } from './components/GuestWatchMode';
import { ConfirmActionModal } from './components/ConfirmActionModal';
import { ApkPackagerPanel } from './components/ApkPackagerPanel';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';

export default function App() {
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [needsAuth, setNeedsAuth] = useState(true);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [myChannel, setMyChannel] = useState<YouTubeChannelProfile | null>(null);

  const [view, setView] = useState<AppView>('home');
  const [showApkModal, setShowApkModal] = useState(false);
  const [guestMode, setGuestMode] = useState(false);
  const [liteMode, setLiteMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem('decktv_lite_mode_v1') === '1';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    document.documentElement.classList.toggle('lite-mode', liteMode);
    try {
      localStorage.setItem('decktv_lite_mode_v1', liteMode ? '1' : '0');
    } catch {
      // Ignore storage errors
    }
  }, [liteMode]);

  const toggleLiteMode = useCallback(() => {
    setLiteMode((prev) => !prev);
  }, []);

  const [videos, setVideos] = useState<YouTubeVideo[]>([]);
  const [homeFeedMode, setHomeFeedMode] = useState<'fyp' | 'popular'>('fyp');
  const [isPersonalizedFyp, setIsPersonalizedFyp] = useState(false);
  const [homeNextPageToken, setHomeNextPageToken] = useState<string | undefined>();
  const [isLoadingMoreHome, setIsLoadingMoreHome] = useState(false);
  const [subscriptions, setSubscriptions] = useState<YouTubeSubscription[]>([]);
  const [selectedSubChannel, setSelectedSubChannel] =
    useState<YouTubeSubscription | null>(null);
  const [isLoadingFeed, setIsLoadingFeed] = useState(false);
  const [feedError, setFeedError] = useState<string | null>(null);

  const [searchInput, setSearchInput] = useState('');
  const [activeSearchLabel, setActiveSearchLabel] = useState<string | null>(null);
  const [selectedVideo, setSelectedVideo] = useState<YouTubeVideo | null>(null);
  const [sharedVideoId, setSharedVideoId] = useState<string | null>(null);
  const [autoFocusCompose, setAutoFocusCompose] = useState(false);

  // Explicit confirmation modal state for all YouTube mutations
  const [pendingConfirm, setPendingConfirm] = useState<{
    action: ConfirmationAction;
    onSuccess: (result?: any) => void;
  } | null>(null);
  const [isConfirmSubmitting, setIsConfirmSubmitting] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? null : prev));
    }, 3200);
  }, []);

  // Read video ID shared from official YouTube TV app (?v=..., ?url=..., ?text=...)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const raw =
      params.get('v') || params.get('url') || params.get('text') || '';
    if (raw) {
      const id = extractVideoId(raw);
      if (id) {
        setSharedVideoId(id);
        setAutoFocusCompose(params.get('compose') === '1' || true);
      }
    }
  }, []);

  // Initialize Firebase Auth session listener and finish any redirect sign-in
  useEffect(() => {
    let active = true;

    completeRedirectSignIn()
      .then((res) => {
        if (!active || !res) return;
        setUser(res.user);
        setToken(res.accessToken);
        setNeedsAuth(false);
        setIsCheckingAuth(false);
      })
      .catch((err) => {
        if (!active) return;
        setAuthNotice(formatAuthError(err));
        setIsCheckingAuth(false);
      });

    const unsubscribe = initAuth(
      (signedInUser, accessToken) => {
        setUser(signedInUser);
        setToken(accessToken);
        setNeedsAuth(false);
        setIsCheckingAuth(false);
      },
      () => {
        setUser(null);
        setToken(null);
        setMyChannel(null);
        setNeedsAuth(true);
        setIsCheckingAuth(false);
      }
    );
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const handleUnauthorized = useCallback(() => {
    setToken(null);
    setNeedsAuth(true);
    setAuthNotice(
      'Your Google YouTube session expired. Please sign in again to continue.'
    );
  }, []);

  const handleLogin = async () => {
    setIsLoggingIn(true);
    setAuthNotice(null);
    try {
      const result = await googleSignIn();
      setToken(result.accessToken);
      setUser(result.user);
      setNeedsAuth(false);
    } catch (err: any) {
      setAuthNotice(formatAuthError(err));
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLoginRedirect = async () => {
    setIsLoggingIn(true);
    setAuthNotice(null);
    try {
      await googleSignInRedirect();
    } catch (err: any) {
      setAuthNotice(formatAuthError(err));
      setIsLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    setToken(null);
    setUser(null);
    setMyChannel(null);
    setSelectedVideo(null);
    setVideos([]);
    setSubscriptions([]);
    setNeedsAuth(true);
  };

  // Load user's YouTube channel profile after sign-in
  useEffect(() => {
    if (!token || needsAuth) return;
    let active = true;
    fetchMyChannel(token)
      .then((ch) => {
        if (active) setMyChannel(ch);
      })
      .catch((err) => {
        if (err instanceof YouTubeApiError && err.status === 401) {
          handleUnauthorized();
        }
      });
    return () => {
      active = false;
    };
  }, [token, needsAuth, handleUnauthorized]);

  // If the user opened DeckTV via Share from official YouTube TV app, auto-load that video
  useEffect(() => {
    if (!token || needsAuth || !sharedVideoId) return;
    let active = true;
    fetchVideosByIds(token, [sharedVideoId])
      .then((items) => {
        if (!active) return;
        if (items.length > 0) {
          setSelectedVideo(items[0]);
          setSharedVideoId(null);
        }
      })
      .catch(() => {
        // User can still retry via paste bar
      });
    return () => {
      active = false;
    };
  }, [token, needsAuth, sharedVideoId]);

  const loadFeed = useCallback(
    async (
      targetView: AppView,
      subChannelId?: string,
      feedModeOverride?: 'fyp' | 'popular'
    ) => {
      if (
        !token ||
        targetView === 'apk' ||
        targetView === 'comments' ||
        targetView === 'shorts'
      ) {
        return;
      }
      setIsLoadingFeed(true);
      setFeedError(null);
      setActiveSearchLabel(null);
      setHomeNextPageToken(undefined);

      const mode = feedModeOverride || homeFeedMode;

      try {
        if (targetView === 'home') {
          if (mode === 'fyp') {
            const res = await fetchForYouVideos(token, 20);
            setVideos(res.videos);
            setIsPersonalizedFyp(res.isPersonalized);
            setHomeNextPageToken(res.nextPageToken);
          } else {
            const res = await fetchPopularVideosPage(token, 16);
            setVideos(res.videos);
            setIsPersonalizedFyp(false);
            setHomeNextPageToken(res.nextPageToken);
          }
        } else if (targetView === 'liked') {
          const items = await fetchLikedVideos(token, 20);
          setVideos(items);
        } else if (targetView === 'subscriptions') {
          const subs = await fetchSubscriptions(token, 24);
          setSubscriptions(subs);
          const channelIdToLoad = subChannelId || subs[0]?.channelId;
          if (channelIdToLoad) {
            const match = subs.find((s) => s.channelId === channelIdToLoad) || null;
            setSelectedSubChannel(match);
            const items = await searchVideos(token, '', channelIdToLoad, 12);
            setVideos(items);
          } else {
            setSelectedSubChannel(null);
            setVideos([]);
          }
        }
      } catch (err) {
        if (err instanceof YouTubeApiError) {
          if (err.status === 401) {
            handleUnauthorized();
            return;
          }
          if (
            err.reason === 'accessNotConfigured' ||
            err.message.toLowerCase().includes('youtube data api')
          ) {
            setFeedError(
              'YouTube Data API v3 is not enabled on this Google Cloud project yet. Enable it in Google Cloud Console and click Retry.'
            );
          } else {
            setFeedError(err.message);
          }
        } else {
          setFeedError('Unable to reach YouTube right now. Check your connection.');
        }
      } finally {
        setIsLoadingFeed(false);
      }
    },
    [token, handleUnauthorized, homeFeedMode]
  );

  const handleLoadMoreHome = useCallback(async () => {
    if (!token || !homeNextPageToken || isLoadingMoreHome) return;
    setIsLoadingMoreHome(true);
    try {
      const res = await fetchPopularVideosPage(token, 16, homeNextPageToken);
      setVideos((prev) => {
        const seen = new Set(prev.map((v) => v.id));
        return [...prev, ...res.videos.filter((v) => !seen.has(v.id))];
      });
      setHomeNextPageToken(res.nextPageToken);
    } catch (err) {
      if (err instanceof YouTubeApiError && err.status === 401) {
        handleUnauthorized();
      }
    } finally {
      setIsLoadingMoreHome(false);
    }
  }, [token, homeNextPageToken, isLoadingMoreHome, handleUnauthorized]);

  useEffect(() => {
    if (!token || needsAuth || selectedVideo) return;
    if (view === 'home' || view === 'liked' || view === 'subscriptions') {
      loadFeed(view);
    }
  }, [token, needsAuth, view, selectedVideo, loadFeed]);

  const handleSearchOrPasteUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    const query = searchInput.trim();
    if (!query) return;

    const extractedId = extractVideoId(query);
    if (extractedId) {
      setIsLoadingFeed(true);
      setFeedError(null);
      try {
        const items = await fetchVideosByIds(token, [extractedId]);
        if (items.length > 0) {
          setSelectedVideo(items[0]);
          setAutoFocusCompose(true);
          return;
        }
        setFeedError(`No public YouTube video found for ID "${extractedId}".`);
      } catch (err) {
        if (err instanceof YouTubeApiError && err.status === 401) {
          handleUnauthorized();
          return;
        }
        setFeedError(
          err instanceof Error ? err.message : 'Could not load that YouTube video.'
        );
      } finally {
        setIsLoadingFeed(false);
      }
      return;
    }

    setSelectedVideo(null);
    setView('home');
    setIsLoadingFeed(true);
    setFeedError(null);
    try {
      const items = await searchVideos(token, query, undefined, 16);
      setVideos(items);
      setActiveSearchLabel(`Results for "${query}"`);
    } catch (err) {
      if (err instanceof YouTubeApiError && err.status === 401) {
        handleUnauthorized();
        return;
      }
      setFeedError(
        err instanceof Error ? err.message : 'Search failed. Please try again.'
      );
    } finally {
      setIsLoadingFeed(false);
    }
  };

  const handleSelectSubscription = async (sub: YouTubeSubscription) => {
    if (!token) return;
    setSelectedSubChannel(sub);
    setIsLoadingFeed(true);
    setFeedError(null);
    try {
      const items = await searchVideos(token, '', sub.channelId, 12);
      setVideos(items);
    } catch (err) {
      if (err instanceof YouTubeApiError && err.status === 401) {
        handleUnauthorized();
        return;
      }
      setFeedError(
        err instanceof Error ? err.message : 'Could not load channel videos.'
      );
    } finally {
      setIsLoadingFeed(false);
    }
  };

  const handleExecuteConfirmedAction = async () => {
    if (!pendingConfirm || !token) return;
    const { action, onSuccess } = pendingConfirm;
    setIsConfirmSubmitting(true);
    try {
      let result: any;
      if (action.type === 'post_comment') {
        result = await postTopLevelComment(token, action.videoId, action.text);
        showToast('Comment posted to YouTube.');
      } else if (action.type === 'reply_comment') {
        result = await replyToComment(token, action.parentId, action.text);
        showToast('Reply posted to YouTube.');
      } else if (action.type === 'edit_comment') {
        result = await updateComment(token, action.commentId, action.text);
        showToast('Comment updated on YouTube.');
      } else if (action.type === 'delete_comment') {
        await deleteComment(token, action.commentId);
        showToast('Comment deleted from YouTube.');
      }
      onSuccess(result);
      setPendingConfirm(null);
    } catch (err) {
      if (err instanceof YouTubeApiError && err.status === 401) {
        setPendingConfirm(null);
        handleUnauthorized();
        return;
      }
      showToast(
        err instanceof Error ? err.message : 'YouTube rejected this action.'
      );
    } finally {
      setIsConfirmSubmitting(false);
    }
  };

  // Spatial D-pad navigation for Android TV remotes
  useTVNavigation({
    enabled: true,
    onBack: () => {
      if (pendingConfirm) {
        if (!isConfirmSubmitting) setPendingConfirm(null);
      } else if (showApkModal) {
        setShowApkModal(false);
      } else if (selectedVideo) {
        setSelectedVideo(null);
        setAutoFocusCompose(false);
      } else if (view !== 'home') {
        setView('home');
      }
    },
  });

  if (isCheckingAuth) {
    return (
      <div className="min-h-screen bg-[#09090B] flex items-center justify-center">
        <Loader2 className="w-7 h-7 animate-spin text-[#E11D2E]" />
      </div>
    );
  }

  if (needsAuth) {
    return (
      <>
        {guestMode ? (
          <GuestWatchMode
            initialVideoId={sharedVideoId}
            liteMode={liteMode}
            onToggleLiteMode={toggleLiteMode}
            onOpenApkModal={() => setShowApkModal(true)}
            onSignIn={isLikelyTvOrEmbeddedBrowser() ? handleLoginRedirect : handleLogin}
            isSigningIn={isLoggingIn}
            onExitGuest={() => setGuestMode(false)}
          />
        ) : (
          <SignedOutLanding
            onSignIn={handleLogin}
            onSignInRedirect={handleLoginRedirect}
            onEnterGuest={() => setGuestMode(true)}
            isSigningIn={isLoggingIn}
            notice={authNotice}
            sharedVideoId={sharedVideoId}
            isTvBrowser={isLikelyTvOrEmbeddedBrowser()}
            liteMode={liteMode}
            onToggleLiteMode={toggleLiteMode}
            onOpenApkModal={() => setShowApkModal(true)}
          />
        )}
        {showApkModal && (
          <ApkPackagerPanel
            isModal
            onClose={() => setShowApkModal(false)}
          />
        )}
        <OfflineIndicator />
      </>
    );
  }

  const navItems: { id: AppView; label: string }[] = [
    { id: 'home', label: 'For You' },
    { id: 'shorts', label: 'Shorts' },
    { id: 'subscriptions', label: 'Subscriptions' },
    { id: 'liked', label: 'Liked' },
    { id: 'apk', label: 'Android TV' },
  ];

  return (
    <div className="min-h-screen bg-[#09090B] text-[#F4F4F5] flex flex-col">
      {/* Top Bar Contract: Single row, 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-30 bg-[#09090B]/95 backdrop-blur-md border-b border-white/[0.08]">
        <div className="max-w-[1440px] mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Brand wordmark only */}
          <button
            type="button"
            data-tv-focusable
            onClick={() => {
              setSelectedVideo(null);
              setView('home');
              setActiveSearchLabel(null);
            }}
            className="font-display text-xl font-bold tracking-tight text-white whitespace-nowrap shrink-0 cursor-pointer rounded px-1"
          >
            DeckTV
          </button>

          {/* Zone 2: Clean single-line text nav links */}
          <nav className="flex items-center gap-5 sm:gap-7 overflow-x-auto">
            {navItems.map((item) => {
              const isActive = !selectedVideo && view === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  data-tv-focusable
                  onClick={() => {
                    setSelectedVideo(null);
                    setView(item.id);
                  }}
                  className={`text-sm font-medium whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                    isActive
                      ? 'text-white border-[#E11D2E]'
                      : 'text-[#A1A1AA] border-transparent hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Single account action */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              data-tv-focusable
              onClick={handleLogout}
              title={`Sign out (${myChannel?.title || user?.email || 'Account'})`}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#18181C] hover:bg-[#27272E] border border-white/[0.08] text-xs font-medium text-[#F4F4F5] whitespace-nowrap shrink-0 cursor-pointer"
            >
              {(myChannel?.thumbnailUrl || user?.photoURL) && (
                <img
                  src={myChannel?.thumbnailUrl || user?.photoURL || ''}
                  alt=""
                  referrerPolicy="no-referrer"
                  className="w-5 h-5 rounded-full object-cover"
                />
              )}
              <span className="hidden sm:inline max-w-[120px] truncate">
                Sign out
              </span>
              <LogOut className="w-3.5 h-3.5 text-[#A1A1AA]" />
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-[1440px] mx-auto px-5 sm:px-8 py-6 sm:py-8 space-y-6">
        {/* Search / Paste YouTube URL toolbar (outside header to honor Top Bar Contract) */}
        {!selectedVideo && view !== 'apk' && view !== 'shorts' && (
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <form
              onSubmit={handleSearchOrPasteUrl}
              className="flex-1 flex items-center gap-2 max-w-2xl"
            >
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-[#71717A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  ref={searchInputRef}
                  type="text"
                  data-tv-focusable
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Search YouTube or paste a video link / ID from your TV app..."
                  className="w-full h-11 rounded-xl bg-[#111114] border border-white/[0.1] pl-10 pr-4 text-sm text-white placeholder-[#71717A] focus:border-white/30"
                />
              </div>
              <button
                type="submit"
                data-tv-focusable
                className="h-11 px-5 rounded-xl bg-[#18181C] hover:bg-[#27272E] border border-white/[0.1] text-sm font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1.5"
              >
                {extractVideoId(searchInput) ? (
                  <>
                    <Link2 className="w-4 h-4 text-[#F43F5E]" />
                    Open Video
                  </>
                ) : (
                  <>
                    Go
                    <ArrowRight className="w-3.5 h-3.5" />
                  </>
                )}
              </button>
            </form>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                data-tv-focusable
                onClick={toggleLiteMode}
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
              <PWAInstallButton />
              <button
                type="button"
                data-tv-focusable
                onClick={() => loadFeed(view, selectedSubChannel?.channelId)}
                aria-label="Refresh feed"
                className="h-11 px-3.5 rounded-xl bg-[#111114] hover:bg-[#18181C] border border-white/[0.08] text-[#A1A1AA] hover:text-white inline-flex items-center gap-2 text-xs font-medium cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Refresh
              </button>
            </div>
          </div>
        )}

        {/* Active View Routing */}
        {selectedVideo && token ? (
          <VideoWatchComments
            video={selectedVideo}
            accessToken={token}
            myChannel={myChannel}
            autoFocusCompose={autoFocusCompose}
            onBack={() => {
              setSelectedVideo(null);
              setAutoFocusCompose(false);
            }}
            onUnauthorized={handleUnauthorized}
            onRequestConfirm={(action, onSuccess) =>
              setPendingConfirm({ action, onSuccess })
            }
          />
        ) : view === 'shorts' && token ? (
          <ShortsFeed
            accessToken={token}
            myChannel={myChannel}
            onUnauthorized={handleUnauthorized}
            onRequestConfirm={(action, onSuccess) =>
              setPendingConfirm({ action, onSuccess })
            }
          />
        ) : view === 'apk' ? (
          <ApkPackagerPanel />
        ) : (
          <div className="space-y-6">
            {/* Section heading + For You / Popular switcher */}
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-0.5">
                <h1 className="font-display text-2xl sm:text-3xl font-semibold text-white">
                  {activeSearchLabel
                    ? activeSearchLabel
                    : view === 'home'
                    ? homeFeedMode === 'fyp'
                      ? 'For You'
                      : 'Popular on YouTube'
                    : view === 'subscriptions'
                    ? 'Your Subscriptions'
                    : 'Your Liked Videos'}
                </h1>
                {view === 'home' && homeFeedMode === 'fyp' && !activeSearchLabel && (
                  <p className="text-xs text-[#A1A1AA]">
                    {isPersonalizedFyp
                      ? 'Personalized from your YouTube subscriptions and liked categories'
                      : 'Trending picks — like or subscribe to channels on YouTube to tailor your For You feed'}
                  </p>
                )}
              </div>

              {view === 'home' && !activeSearchLabel && (
                <div className="flex items-center p-1 rounded-xl bg-[#111114] border border-white/[0.08]">
                  <button
                    type="button"
                    data-tv-focusable
                    onClick={() => setHomeFeedMode('fyp')}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                      homeFeedMode === 'fyp'
                        ? 'bg-[#F4F4F5] text-[#09090B]'
                        : 'text-[#A1A1AA] hover:text-white'
                    }`}
                  >
                    For You
                  </button>
                  <button
                    type="button"
                    data-tv-focusable
                    onClick={() => setHomeFeedMode('popular')}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                      homeFeedMode === 'popular'
                        ? 'bg-[#F4F4F5] text-[#09090B]'
                        : 'text-[#A1A1AA] hover:text-white'
                    }`}
                  >
                    Popular
                  </button>
                </div>
              )}

              {activeSearchLabel && (
                <button
                  type="button"
                  data-tv-focusable
                  onClick={() => {
                    setSearchInput('');
                    setActiveSearchLabel(null);
                    loadFeed('home');
                  }}
                  className="text-xs font-medium text-[#A1A1AA] hover:text-white cursor-pointer"
                >
                  Clear search
                </button>
              )}
            </div>

            {/* Subscriptions horizontal channel picker */}
            {view === 'subscriptions' && subscriptions.length > 0 && (
              <div className="flex items-center gap-2.5 overflow-x-auto pb-2">
                {subscriptions.map((sub) => {
                  const active = selectedSubChannel?.channelId === sub.channelId;
                  return (
                    <button
                      key={sub.id}
                      type="button"
                      data-tv-focusable
                      onClick={() => handleSelectSubscription(sub)}
                      className={`inline-flex items-center gap-2.5 px-3.5 py-2 rounded-xl border text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                        active
                          ? 'bg-[#F4F4F5] text-[#09090B] border-white'
                          : 'bg-[#111114] hover:bg-[#18181C] text-[#E4E4E7] border-white/[0.08]'
                      }`}
                    >
                      {sub.thumbnailUrl && (
                        <img
                          src={sub.thumbnailUrl}
                          alt=""
                          referrerPolicy="no-referrer"
                          className="w-6 h-6 rounded-full object-cover"
                        />
                      )}
                      <span>{sub.title}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Feed Error / Empty / Grid */}
            {feedError ? (
              <div className="rounded-2xl bg-[#111114] border border-white/[0.08] p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <AlertCircle className="w-5 h-5 text-[#FCA5A5] shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <p className="font-display text-base font-semibold text-white">
                      Could not load YouTube data
                    </p>
                    <p className="text-sm text-[#A1A1AA] max-w-2xl leading-relaxed">
                      {feedError}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  data-tv-focusable
                  onClick={() => loadFeed(view, selectedSubChannel?.channelId)}
                  className="px-5 py-2.5 rounded-lg bg-[#E11D2E] hover:bg-[#F43F5E] text-sm font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Retry
                </button>
              </div>
            ) : isLoadingFeed ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-x-6 gap-y-8">
                {Array.from({ length: 8 }).map((_, i) => (
                  <VideoCardSkeleton key={i} />
                ))}
              </div>
            ) : videos.length === 0 ? (
              <div className="rounded-2xl bg-[#111114] border border-white/[0.08] p-10 text-center space-y-2">
                <p className="font-display text-xl font-semibold text-white">
                  No videos found
                </p>
                <p className="text-sm text-[#A1A1AA] max-w-md mx-auto">
                  {view === 'liked'
                    ? 'Like a video in the official YouTube app and it will show up here for easy TV commenting.'
                    : view === 'subscriptions'
                    ? 'Subscribe to channels on YouTube or search directly above to comment on any video.'
                    : 'Try searching for a video or pasting a YouTube link from your TV app above.'}
                </p>
              </div>
            ) : (
              <div className="space-y-8">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-x-6 gap-y-8">
                  {videos.map((video) => (
                    <VideoCard
                      key={video.id}
                      video={video}
                      onSelect={(v) => {
                        setAutoFocusCompose(false);
                        setSelectedVideo(v);
                      }}
                    />
                  ))}
                </div>

                {view === 'home' && !activeSearchLabel && homeNextPageToken && (
                  <div className="flex justify-center pt-2">
                    <button
                      type="button"
                      data-tv-focusable
                      disabled={isLoadingMoreHome}
                      onClick={handleLoadMoreHome}
                      className="px-6 py-2.5 rounded-xl bg-[#18181C] hover:bg-[#27272E] border border-white/[0.08] text-sm font-medium text-white cursor-pointer disabled:opacity-50"
                    >
                      {isLoadingMoreHome ? 'Loading more...' : 'Load More Videos'}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </main>

      <ConfirmActionModal
        action={pendingConfirm?.action || null}
        isSubmitting={isConfirmSubmitting}
        onConfirm={handleExecuteConfirmedAction}
        onCancel={() => {
          if (!isConfirmSubmitting) setPendingConfirm(null);
        }}
      />

      {toastMsg && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 rounded-xl bg-[#18181C] border border-white/15 px-4 py-3 text-sm font-medium text-white shadow-2xl"
        >
          {toastMsg}
        </div>
      )}

      <OfflineIndicator />
    </div>
  );
}

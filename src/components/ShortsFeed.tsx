import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronUp,
  ChevronDown,
  ThumbsUp,
  MessageSquare,
  ExternalLink,
  X,
  RefreshCw,
  MessageSquareReply,
  Pencil,
  Trash2,
  Loader2,
  Play,
} from 'lucide-react';
import type {
  ConfirmationAction,
  VideoRating,
  YouTubeChannelProfile,
  YouTubeComment,
  YouTubeCommentThread,
  YouTubeVideo,
} from '../types/youtube';
import {
  YouTubeApiError,
  fetchCommentThreads,
  fetchVideoRating,
  fetchYouTubeShorts,
  formatCount,
  formatRelativeTime,
  openInOfficialYouTubeApp,
  rateVideo,
} from '../services/youtube';
import { TVOnScreenKeyboard } from './TVOnScreenKeyboard';

interface ShortsFeedProps {
  accessToken: string;
  myChannel: YouTubeChannelProfile | null;
  onUnauthorized: () => void;
  onRequestConfirm: (
    action: ConfirmationAction,
    onSuccess: (result?: any) => void
  ) => void;
}

const SHORTS_TOPICS = [
  { id: 'for you', label: 'For You' },
  { id: 'gaming', label: 'Gaming' },
  { id: 'music', label: 'Music' },
  { id: 'comedy', label: 'Comedy' },
  { id: 'tech', label: 'Tech' },
];

export const ShortsFeed: React.FC<ShortsFeedProps> = ({
  accessToken,
  myChannel,
  onUnauthorized,
  onRequestConfirm,
}) => {
  const [topic, setTopic] = useState('for you');
  const [shorts, setShorts] = useState<YouTubeVideo[]>([]);
  const [nextPageToken, setNextPageToken] = useState<string | undefined>();
  const [activeIndex, setActiveIndex] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [ratings, setRatings] = useState<Record<string, VideoRating>>({});
  const [ratingBusyId, setRatingBusyId] = useState<string | null>(null);

  // Slide-in comment drawer state
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [threads, setThreads] = useState<YouTubeCommentThread[]>([]);
  const [isLoadingComments, setIsLoadingComments] = useState(false);
  const [commentError, setCommentError] = useState<string | null>(null);
  const [newCommentText, setNewCommentText] = useState('');
  const [replyTarget, setReplyTarget] = useState<{
    threadId: string;
    parentId: string;
    authorName: string;
  } | null>(null);
  const [replyText, setReplyText] = useState('');
  const [editTarget, setEditTarget] = useState<{
    comment: YouTubeComment;
    threadId: string;
    isTopLevel: boolean;
  } | null>(null);
  const [editText, setEditText] = useState('');

  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const cardRefs = useRef<(HTMLDivElement | null)[]>([]);

  const loadShorts = useCallback(
    async (selectedTopic: string, pageToken?: string) => {
      if (pageToken) setIsLoadingMore(true);
      else {
        setIsLoading(true);
        setActiveIndex(0);
      }
      setErrorMsg(null);
      try {
        const res = await fetchYouTubeShorts(
          accessToken,
          selectedTopic,
          pageToken,
          12
        );
        if (pageToken) {
          setShorts((prev) => {
            const seen = new Set(prev.map((v) => v.id));
            return [...prev, ...res.shorts.filter((v) => !seen.has(v.id))];
          });
        } else {
          setShorts(res.shorts);
          scrollerRef.current?.scrollTo({ top: 0 });
        }
        setNextPageToken(res.nextPageToken);
      } catch (err) {
        if (err instanceof YouTubeApiError && err.status === 401) {
          onUnauthorized();
          return;
        }
        setErrorMsg(
          err instanceof Error ? err.message : 'Unable to load YouTube Shorts.'
        );
      } finally {
        setIsLoading(false);
        setIsLoadingMore(false);
      }
    },
    [accessToken, onUnauthorized]
  );

  useEffect(() => {
    loadShorts(topic);
  }, [topic, loadShorts]);

  // Track which Short is snapped into view while scrolling
  useEffect(() => {
    const root = scrollerRef.current;
    if (!root || shorts.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        let bestIdx = -1;
        let bestRatio = 0;
        for (const entry of entries) {
          if (entry.isIntersecting && entry.intersectionRatio > bestRatio) {
            bestRatio = entry.intersectionRatio;
            bestIdx = Number((entry.target as HTMLElement).dataset.index);
          }
        }
        if (bestIdx >= 0 && bestRatio >= 0.55) {
          setActiveIndex(bestIdx);
        }
      },
      {
        root,
        threshold: [0.55, 0.75, 0.9],
      }
    );

    cardRefs.current.forEach((el) => {
      if (el) observer.observe(el);
    });

    return () => observer.disconnect();
  }, [shorts]);

  // Prefetch next page when user nears the bottom of the Shorts feed
  useEffect(() => {
    if (
      nextPageToken &&
      !isLoadingMore &&
      shorts.length > 0 &&
      activeIndex >= shorts.length - 3
    ) {
      loadShorts(topic, nextPageToken);
    }
  }, [activeIndex, shorts.length, nextPageToken, isLoadingMore, topic, loadShorts]);

  const activeShort = shorts[activeIndex] || null;

  // Fetch rating for active Short
  useEffect(() => {
    if (!activeShort || ratings[activeShort.id] !== undefined) return;
    let active = true;
    fetchVideoRating(accessToken, activeShort.id)
      .then((r) => {
        if (active) {
          setRatings((prev) => ({ ...prev, [activeShort.id]: r }));
        }
      })
      .catch(() => {
        // Ignore silent rating check failures
      });
    return () => {
      active = false;
    };
  }, [activeShort, accessToken, ratings]);

  // Load comments whenever drawer is open and active Short changes
  const loadActiveComments = useCallback(async () => {
    if (!activeShort) return;
    setIsLoadingComments(true);
    setCommentError(null);
    setReplyTarget(null);
    setEditTarget(null);
    try {
      const res = await fetchCommentThreads(
        accessToken,
        activeShort.id,
        'relevance',
        25
      );
      setThreads(res.threads);
    } catch (err) {
      if (err instanceof YouTubeApiError) {
        if (err.status === 401) {
          onUnauthorized();
          return;
        }
        if (err.reason === 'commentsDisabled') {
          setCommentError('Comments are turned off for this Short.');
        } else {
          setCommentError(err.message);
        }
      } else {
        setCommentError('Could not load comments for this Short.');
      }
    } finally {
      setIsLoadingComments(false);
    }
  }, [activeShort, accessToken, onUnauthorized]);

  useEffect(() => {
    if (commentsOpen && activeShort) {
      loadActiveComments();
    }
  }, [commentsOpen, activeShort, loadActiveComments]);

  const scrollToShort = useCallback(
    (index: number) => {
      const clamped = Math.max(0, Math.min(shorts.length - 1, index));
      const el = cardRefs.current[clamped];
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        setActiveIndex(clamped);
      }
    },
    [shorts.length]
  );

  // PageUp / PageDown & ArrowUp / ArrowDown step Shorts when not typing or inside comments drawer
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (commentsOpen) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.key === 'PageDown' || (e.key === 'ArrowDown' && e.altKey)) {
        e.preventDefault();
        scrollToShort(activeIndex + 1);
      } else if (e.key === 'PageUp' || (e.key === 'ArrowUp' && e.altKey)) {
        e.preventDefault();
        scrollToShort(activeIndex - 1);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [commentsOpen, activeIndex, scrollToShort]);

  const handleToggleLike = async (video: YouTubeVideo) => {
    if (ratingBusyId === video.id) return;
    const current = ratings[video.id] || 'none';
    const next: VideoRating = current === 'like' ? 'none' : 'like';
    setRatingBusyId(video.id);
    try {
      await rateVideo(accessToken, video.id, next);
      setRatings((prev) => ({ ...prev, [video.id]: next }));
    } catch (err) {
      if (err instanceof YouTubeApiError && err.status === 401) {
        onUnauthorized();
      }
    } finally {
      setRatingBusyId(null);
    }
  };

  const isOwnComment = (c: YouTubeComment) =>
    Boolean(myChannel?.id && c.authorChannelId === myChannel.id);

  const handleSubmitComment = () => {
    if (!activeShort) return;
    const text = newCommentText.trim();
    if (!text) return;
    onRequestConfirm(
      {
        type: 'post_comment',
        videoId: activeShort.id,
        videoTitle: activeShort.title,
        text,
      },
      (createdThread: YouTubeCommentThread) => {
        setThreads((prev) => [createdThread, ...prev]);
        setNewCommentText('');
      }
    );
  };

  const handleSubmitReply = () => {
    if (!activeShort || !replyTarget) return;
    const text = replyText.trim();
    if (!text) return;
    onRequestConfirm(
      {
        type: 'reply_comment',
        videoId: activeShort.id,
        videoTitle: activeShort.title,
        parentId: replyTarget.parentId,
        parentAuthor: replyTarget.authorName,
        text,
      },
      (createdReply: YouTubeComment) => {
        setThreads((prev) =>
          prev.map((t) =>
            t.id === replyTarget.threadId
              ? {
                  ...t,
                  totalReplyCount: t.totalReplyCount + 1,
                  replies: [...t.replies, createdReply],
                }
              : t
          )
        );
        setReplyTarget(null);
        setReplyText('');
      }
    );
  };

  const handleSubmitEdit = () => {
    if (!activeShort || !editTarget) return;
    const text = editText.trim();
    if (!text) return;
    onRequestConfirm(
      {
        type: 'edit_comment',
        commentId: editTarget.comment.id,
        videoTitle: activeShort.title,
        originalText: editTarget.comment.textOriginal,
        text,
      },
      (updated: YouTubeComment) => {
        setThreads((prev) =>
          prev.map((t) => {
            if (t.id !== editTarget.threadId) return t;
            if (editTarget.isTopLevel) return { ...t, topLevelComment: updated };
            return {
              ...t,
              replies: t.replies.map((r) =>
                r.id === updated.id ? updated : r
              ),
            };
          })
        );
        setEditTarget(null);
        setEditText('');
      }
    );
  };

  const handleDelete = (
    comment: YouTubeComment,
    threadId: string,
    isTopLevel: boolean
  ) => {
    if (!activeShort) return;
    onRequestConfirm(
      {
        type: 'delete_comment',
        commentId: comment.id,
        videoTitle: activeShort.title,
        text: comment.textOriginal,
      },
      () => {
        setThreads((prev) =>
          isTopLevel
            ? prev.filter((t) => t.id !== threadId)
            : prev.map((t) =>
                t.id === threadId
                  ? {
                      ...t,
                      totalReplyCount: Math.max(0, t.totalReplyCount - 1),
                      replies: t.replies.filter((r) => r.id !== comment.id),
                    }
                  : t
              )
        );
      }
    );
  };

  return (
    <div className="space-y-4">
      {/* Topic filter bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 rounded-xl bg-[#111114] border border-white/[0.08] overflow-x-auto">
          {SHORTS_TOPICS.map((t) => (
            <button
              key={t.id}
              type="button"
              data-tv-focusable
              onClick={() => setTopic(t.id)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                topic === t.id
                  ? 'bg-[#F4F4F5] text-[#09090B]'
                  : 'text-[#A1A1AA] hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 text-xs text-[#A1A1AA]">
          <span className="hidden sm:inline">Scroll or use arrows to browse Shorts</span>
          <button
            type="button"
            data-tv-focusable
            onClick={() => loadShorts(topic)}
            aria-label="Refresh Shorts"
            className="p-2 rounded-lg bg-[#111114] hover:bg-[#18181C] border border-white/[0.08] text-[#A1A1AA] hover:text-white cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {errorMsg ? (
        <div className="rounded-2xl bg-[#111114] border border-white/[0.08] p-8 text-center space-y-3">
          <p className="text-sm text-[#FCA5A5]">{errorMsg}</p>
          <button
            type="button"
            data-tv-focusable
            onClick={() => loadShorts(topic)}
            className="px-5 py-2.5 rounded-lg bg-[#E11D2E] hover:bg-[#F43F5E] text-sm font-semibold text-white cursor-pointer"
          >
            Retry
          </button>
        </div>
      ) : isLoading ? (
        <div className="h-[calc(100vh-220px)] min-h-[520px] flex items-center justify-center">
          <div className="aspect-[9/16] h-full max-h-[720px] rounded-2xl bg-[#111114] border border-white/[0.08] animate-pulse flex items-center justify-center">
            <Loader2 className="w-7 h-7 animate-spin text-[#E11D2E]" />
          </div>
        </div>
      ) : shorts.length === 0 ? (
        <div className="rounded-2xl bg-[#111114] border border-white/[0.08] p-10 text-center space-y-2">
          <p className="font-display text-xl font-semibold text-white">
            No Shorts returned
          </p>
          <p className="text-sm text-[#A1A1AA]">
            Try another topic above or refresh the feed.
          </p>
        </div>
      ) : (
        <div
          className={`grid gap-6 items-start ${
            commentsOpen ? 'grid-cols-1 lg:grid-cols-12' : 'grid-cols-1'
          }`}
        >
          {/* Vertical Scroll-Snap Shorts Viewport */}
          <div
            ref={scrollerRef}
            className={`h-[calc(100vh-215px)] min-h-[540px] max-h-[820px] overflow-y-auto snap-y snap-mandatory space-y-6 pr-1 ${
              commentsOpen ? 'lg:col-span-5' : ''
            }`}
          >
            {shorts.map((short, idx) => {
              const isActive = idx === activeIndex;
              const isLiked = ratings[short.id] === 'like';

              return (
                <div
                  key={short.id}
                  data-index={idx}
                  ref={(el) => {
                    cardRefs.current[idx] = el;
                  }}
                  className="snap-center h-full flex items-center justify-center gap-4 sm:gap-5"
                >
                  {/* 9:16 Short frame */}
                  <div className="relative aspect-[9/16] h-full max-w-full rounded-2xl overflow-hidden bg-black border border-white/10 shadow-2xl flex-shrink-0">
                    {isActive ? (
                      <iframe
                        key={short.id}
                        title={short.title}
                        src={`https://www.youtube.com/embed/${short.id}?autoplay=1&loop=1&playlist=${short.id}&rel=0&modestbranding=1&playsinline=1`}
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                        allowFullScreen
                        className="w-full h-full border-0"
                      />
                    ) : (
                      <button
                        type="button"
                        data-tv-focusable
                        onClick={() => scrollToShort(idx)}
                        className="w-full h-full relative cursor-pointer group"
                      >
                        {short.thumbnailUrl && (
                          <img
                            src={short.thumbnailUrl}
                            alt={short.title}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        )}
                        <div className="absolute inset-0 bg-black/35 flex items-center justify-center group-hover:bg-black/20 transition-colors">
                          <div className="w-14 h-14 rounded-full bg-black/65 flex items-center justify-center text-white">
                            <Play className="w-6 h-6 ml-0.5" />
                          </div>
                        </div>
                      </button>
                    )}

                    {/* Bottom metadata overlay */}
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/45 to-transparent p-4 pt-12 space-y-1">
                      <p className="text-xs font-semibold text-[#F4F4F5] truncate">
                        {short.channelTitle}
                      </p>
                      <p className="font-display text-sm font-medium text-white line-clamp-2 leading-snug">
                        {short.title}
                      </p>
                      <p className="text-[11px] text-[#D4D4D8] tabular-nums">
                        {short.viewCount !== undefined
                          ? `${formatCount(short.viewCount)} views`
                          : ''}
                        {short.publishedAt
                          ? ` · ${formatRelativeTime(short.publishedAt)}`
                          : ''}
                      </p>
                    </div>
                  </div>

                  {/* Right TV Action Rail */}
                  <div className="flex flex-col items-center gap-3 shrink-0">
                    <button
                      type="button"
                      data-tv-focusable
                      disabled={idx === 0}
                      onClick={() => scrollToShort(idx - 1)}
                      aria-label="Previous Short"
                      className="w-11 h-11 rounded-full bg-[#18181C] hover:bg-[#27272E] border border-white/10 text-white flex items-center justify-center cursor-pointer disabled:opacity-30"
                    >
                      <ChevronUp className="w-5 h-5" />
                    </button>

                    <button
                      type="button"
                      data-tv-focusable
                      onClick={() => handleToggleLike(short)}
                      disabled={ratingBusyId === short.id}
                      aria-label="Like Short"
                      className="flex flex-col items-center gap-1 cursor-pointer group"
                    >
                      <span
                        className={`w-12 h-12 rounded-full border flex items-center justify-center transition-colors ${
                          isLiked
                            ? 'bg-[#F4F4F5] text-[#09090B] border-white'
                            : 'bg-[#18181C] group-hover:bg-[#27272E] text-white border-white/10'
                        }`}
                      >
                        <ThumbsUp className="w-5 h-5" />
                      </span>
                      <span className="text-[11px] text-[#D4D4D8] tabular-nums">
                        {short.likeCount !== undefined
                          ? formatCount(short.likeCount)
                          : 'Like'}
                      </span>
                    </button>

                    <button
                      type="button"
                      data-tv-focusable
                      onClick={() => {
                        setActiveIndex(idx);
                        setCommentsOpen(true);
                      }}
                      aria-label="Open Comments and TV Keyboard"
                      className="flex flex-col items-center gap-1 cursor-pointer group"
                    >
                      <span
                        className={`w-12 h-12 rounded-full border flex items-center justify-center transition-colors ${
                          commentsOpen && isActive
                            ? 'bg-[#E11D2E] text-white border-[#E11D2E]'
                            : 'bg-[#18181C] group-hover:bg-[#27272E] text-white border-white/10'
                        }`}
                      >
                        <MessageSquare className="w-5 h-5" />
                      </span>
                      <span className="text-[11px] text-[#D4D4D8] tabular-nums">
                        {short.commentCount !== undefined
                          ? formatCount(short.commentCount)
                          : 'Comment'}
                      </span>
                    </button>

                    <button
                      type="button"
                      data-tv-focusable
                      onClick={() => openInOfficialYouTubeApp(short.id)}
                      aria-label="Open in official YouTube app"
                      className="flex flex-col items-center gap-1 cursor-pointer group"
                    >
                      <span className="w-12 h-12 rounded-full bg-[#18181C] group-hover:bg-[#27272E] border border-white/10 text-white flex items-center justify-center">
                        <ExternalLink className="w-4 h-4" />
                      </span>
                      <span className="text-[11px] text-[#D4D4D8]">YouTube</span>
                    </button>

                    <button
                      type="button"
                      data-tv-focusable
                      disabled={idx === shorts.length - 1 && !nextPageToken}
                      onClick={() => scrollToShort(idx + 1)}
                      aria-label="Next Short"
                      className="w-11 h-11 rounded-full bg-[#18181C] hover:bg-[#27272E] border border-white/10 text-white flex items-center justify-center cursor-pointer disabled:opacity-30"
                    >
                      <ChevronDown className="w-5 h-5" />
                    </button>
                  </div>
                </div>
              );
            })}

            {isLoadingMore && (
              <div className="py-6 flex items-center justify-center gap-2 text-xs text-[#A1A1AA]">
                <Loader2 className="w-4 h-4 animate-spin text-[#E11D2E]" />
                Loading more Shorts...
              </div>
            )}
          </div>

          {/* Slide-In Live Comments + TV Keyboard Drawer */}
          {commentsOpen && activeShort && (
            <div className="lg:col-span-7 h-[calc(100vh-215px)] min-h-[540px] max-h-[820px] overflow-y-auto rounded-2xl bg-[#111114] border border-white/[0.08] p-5 space-y-5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="font-display text-lg font-semibold text-white truncate">
                    {activeShort.title}
                  </h2>
                  <p className="text-xs text-[#A1A1AA]">
                    {activeShort.channelTitle}
                    {activeShort.commentCount !== undefined
                      ? ` · ${formatCount(activeShort.commentCount)} comments`
                      : ''}
                  </p>
                </div>
                <button
                  type="button"
                  data-tv-focusable
                  onClick={() => setCommentsOpen(false)}
                  aria-label="Close comments"
                  className="p-2 rounded-lg text-[#A1A1AA] hover:text-white hover:bg-[#18181C] cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {!replyTarget && !editTarget && (
                <TVOnScreenKeyboard
                  value={newCommentText}
                  onChange={setNewCommentText}
                  onSubmit={handleSubmitComment}
                  contextLabel={
                    myChannel
                      ? `Comment as ${myChannel.title}`
                      : 'Comment on this Short'
                  }
                  submitLabel="Review & Post"
                />
              )}

              {replyTarget && (
                <TVOnScreenKeyboard
                  value={replyText}
                  onChange={setReplyText}
                  onSubmit={handleSubmitReply}
                  onCancel={() => {
                    setReplyTarget(null);
                    setReplyText('');
                  }}
                  autoFocusInput
                  contextLabel={`Replying to ${replyTarget.authorName}`}
                  submitLabel="Review & Reply"
                />
              )}

              {editTarget && (
                <TVOnScreenKeyboard
                  value={editText}
                  onChange={setEditText}
                  onSubmit={handleSubmitEdit}
                  onCancel={() => {
                    setEditTarget(null);
                    setEditText('');
                  }}
                  autoFocusInput
                  contextLabel="Editing your comment"
                  submitLabel="Review & Save"
                />
              )}

              <div className="pt-2 border-t border-white/[0.08]">
                {isLoadingComments ? (
                  <div className="py-8 flex justify-center">
                    <Loader2 className="w-5 h-5 animate-spin text-[#E11D2E]" />
                  </div>
                ) : commentError ? (
                  <p className="text-sm text-[#FCA5A5] py-4">{commentError}</p>
                ) : threads.length === 0 ? (
                  <p className="text-sm text-[#A1A1AA] py-4 text-center">
                    No comments on this Short yet. Be the first!
                  </p>
                ) : (
                  <div className="divide-y divide-white/[0.06]">
                    {threads.map((thread) => {
                      const top = thread.topLevelComment;
                      const ownTop = isOwnComment(top);
                      return (
                        <article key={thread.id} className="py-4 space-y-2.5">
                          <div className="flex items-start gap-3">
                            {top.authorProfileImageUrl ? (
                              <img
                                src={top.authorProfileImageUrl}
                                alt={top.authorDisplayName}
                                referrerPolicy="no-referrer"
                                className="w-8 h-8 rounded-full object-cover bg-[#18181C] shrink-0"
                              />
                            ) : (
                              <div className="w-8 h-8 rounded-full bg-[#18181C] flex items-center justify-center text-xs font-semibold text-[#D4D4D8] shrink-0">
                                {top.authorDisplayName.slice(0, 1).toUpperCase()}
                              </div>
                            )}
                            <div className="flex-1 min-w-0 space-y-1">
                              <div className="flex flex-wrap items-center gap-x-2 text-xs text-[#A1A1AA]">
                                <span className="font-semibold text-white">
                                  {top.authorDisplayName}
                                </span>
                                {ownTop && (
                                  <span className="text-[#F43F5E]">You</span>
                                )}
                                <span aria-hidden="true">·</span>
                                <span>{formatRelativeTime(top.publishedAt)}</span>
                              </div>
                              <p className="text-sm text-[#E4E4E7] whitespace-pre-wrap break-words leading-relaxed">
                                {top.textOriginal}
                              </p>
                              <div className="flex flex-wrap items-center gap-3 text-xs text-[#A1A1AA] pt-0.5">
                                <span className="inline-flex items-center gap-1 tabular-nums">
                                  <ThumbsUp className="w-3 h-3" />
                                  {formatCount(top.likeCount)}
                                </span>
                                {thread.canReply && (
                                  <button
                                    type="button"
                                    data-tv-focusable
                                    onClick={() => {
                                      setEditTarget(null);
                                      setReplyTarget({
                                        threadId: thread.id,
                                        parentId: thread.id,
                                        authorName: top.authorDisplayName,
                                      });
                                      setReplyText('');
                                    }}
                                    className="inline-flex items-center gap-1 hover:text-white cursor-pointer"
                                  >
                                    <MessageSquareReply className="w-3 h-3" />
                                    Reply
                                  </button>
                                )}
                                {ownTop && (
                                  <>
                                    <button
                                      type="button"
                                      data-tv-focusable
                                      onClick={() => {
                                        setReplyTarget(null);
                                        setEditTarget({
                                          comment: top,
                                          threadId: thread.id,
                                          isTopLevel: true,
                                        });
                                        setEditText(top.textOriginal);
                                      }}
                                      className="inline-flex items-center gap-1 hover:text-white cursor-pointer"
                                    >
                                      <Pencil className="w-3 h-3" />
                                      Edit
                                    </button>
                                    <button
                                      type="button"
                                      data-tv-focusable
                                      onClick={() =>
                                        handleDelete(top, thread.id, true)
                                      }
                                      className="inline-flex items-center gap-1 text-[#FCA5A5] hover:text-[#EF4444] cursor-pointer"
                                    >
                                      <Trash2 className="w-3 h-3" />
                                      Delete
                                    </button>
                                  </>
                                )}
                              </div>
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

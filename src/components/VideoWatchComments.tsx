import React, { useEffect, useState, useCallback } from 'react';
import {
  ArrowLeft,
  ExternalLink,
  ThumbsUp,
  MessageSquare,
  MessageSquareReply,
  Pencil,
  Trash2,
  Eye,
  EyeOff,
  Check,
  Copy,
  RefreshCw,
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
  formatCount,
  formatRelativeTime,
  openInOfficialYouTubeApp,
  rateVideo,
} from '../services/youtube';
import { TVOnScreenKeyboard } from './TVOnScreenKeyboard';

interface VideoWatchCommentsProps {
  video: YouTubeVideo;
  accessToken: string;
  myChannel: YouTubeChannelProfile | null;
  onBack: () => void;
  onRequestConfirm: (
    action: ConfirmationAction,
    onSuccess: (result?: any) => void
  ) => void;
  onUnauthorized: () => void;
  autoFocusCompose?: boolean;
}

export const VideoWatchComments: React.FC<VideoWatchCommentsProps> = ({
  video,
  accessToken,
  myChannel,
  onBack,
  onRequestConfirm,
  onUnauthorized,
  autoFocusCompose = false,
}) => {
  const [threads, setThreads] = useState<YouTubeCommentThread[]>([]);
  const [nextPageToken, setNextPageToken] = useState<string | undefined>();
  const [sortOrder, setSortOrder] = useState<'relevance' | 'time'>('relevance');
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [rating, setRating] = useState<VideoRating>('none');
  const [isRatingBusy, setIsRatingBusy] = useState(false);
  const [showPlayer, setShowPlayer] = useState(true);
  const [copiedLink, setCopiedLink] = useState(false);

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

  const loadComments = useCallback(
    async (order: 'relevance' | 'time', pageToken?: string) => {
      if (pageToken) setIsLoadingMore(true);
      else setIsLoading(true);
      setErrorMsg(null);

      try {
        const res = await fetchCommentThreads(
          accessToken,
          video.id,
          order,
          30,
          pageToken
        );
        if (pageToken) {
          setThreads((prev) => [...prev, ...res.threads]);
        } else {
          setThreads(res.threads);
        }
        setNextPageToken(res.nextPageToken);
      } catch (err) {
        if (err instanceof YouTubeApiError) {
          if (err.status === 401) {
            onUnauthorized();
            return;
          }
          if (err.reason === 'commentsDisabled') {
            setErrorMsg('Comments are turned off for this video on YouTube.');
          } else {
            setErrorMsg(err.message);
          }
        } else {
          setErrorMsg('Could not load YouTube comments. Please try again.');
        }
      } finally {
        setIsLoading(false);
        setIsLoadingMore(false);
      }
    },
    [accessToken, video.id, onUnauthorized]
  );

  useEffect(() => {
    loadComments(sortOrder);
  }, [sortOrder, loadComments]);

  useEffect(() => {
    let active = true;
    fetchVideoRating(accessToken, video.id)
      .then((r) => {
        if (active) setRating(r);
      })
      .catch(() => {
        // Ignore rating read errors silently
      });
    return () => {
      active = false;
    };
  }, [accessToken, video.id]);

  const handleToggleLike = async () => {
    if (isRatingBusy) return;
    const next: VideoRating = rating === 'like' ? 'none' : 'like';
    setIsRatingBusy(true);
    try {
      await rateVideo(accessToken, video.id, next);
      setRating(next);
    } catch (err) {
      if (err instanceof YouTubeApiError && err.status === 401) {
        onUnauthorized();
      }
    } finally {
      setIsRatingBusy(false);
    }
  };

  const handleCopyLink = async () => {
    const url = `https://www.youtube.com/watch?v=${video.id}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // Clipboard may be blocked inside iframe
    }
  };

  const submitTopLevelComment = () => {
    const cleaned = newCommentText.trim();
    if (!cleaned) return;
    onRequestConfirm(
      {
        type: 'post_comment',
        videoId: video.id,
        videoTitle: video.title,
        text: cleaned,
      },
      (createdThread: YouTubeCommentThread) => {
        setThreads((prev) => [createdThread, ...prev]);
        setNewCommentText('');
      }
    );
  };

  const submitReply = () => {
    if (!replyTarget) return;
    const cleaned = replyText.trim();
    if (!cleaned) return;
    onRequestConfirm(
      {
        type: 'reply_comment',
        videoId: video.id,
        videoTitle: video.title,
        parentId: replyTarget.parentId,
        parentAuthor: replyTarget.authorName,
        text: cleaned,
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

  const submitEdit = () => {
    if (!editTarget) return;
    const cleaned = editText.trim();
    if (!cleaned) return;
    onRequestConfirm(
      {
        type: 'edit_comment',
        commentId: editTarget.comment.id,
        videoTitle: video.title,
        originalText: editTarget.comment.textOriginal,
        text: cleaned,
      },
      (updatedComment: YouTubeComment) => {
        setThreads((prev) =>
          prev.map((t) => {
            if (t.id !== editTarget.threadId) return t;
            if (editTarget.isTopLevel) {
              return { ...t, topLevelComment: updatedComment };
            }
            return {
              ...t,
              replies: t.replies.map((r) =>
                r.id === updatedComment.id ? updatedComment : r
              ),
            };
          })
        );
        setEditTarget(null);
        setEditText('');
      }
    );
  };

  const requestDelete = (
    comment: YouTubeComment,
    threadId: string,
    isTopLevel: boolean
  ) => {
    onRequestConfirm(
      {
        type: 'delete_comment',
        commentId: comment.id,
        videoTitle: video.title,
        text: comment.textOriginal,
      },
      () => {
        setThreads((prev) => {
          if (isTopLevel) {
            return prev.filter((t) => t.id !== threadId);
          }
          return prev.map((t) =>
            t.id === threadId
              ? {
                  ...t,
                  totalReplyCount: Math.max(0, t.totalReplyCount - 1),
                  replies: t.replies.filter((r) => r.id !== comment.id),
                }
              : t
          );
        });
      }
    );
  };

  const isOwnComment = (c: YouTubeComment) =>
    Boolean(myChannel?.id && c.authorChannelId === myChannel.id);

  return (
    <div className="space-y-6">
      {/* Navigation strip */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <button
          type="button"
          data-tv-focusable
          onClick={onBack}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#18181C] hover:bg-[#27272E] border border-white/[0.08] text-sm font-medium text-white cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Videos
        </button>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            data-tv-focusable
            onClick={() => setShowPlayer((s) => !s)}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#18181C] hover:bg-[#27272E] border border-white/[0.08] text-xs font-medium text-[#E4E4E7] cursor-pointer"
          >
            {showPlayer ? (
              <>
                <EyeOff className="w-3.5 h-3.5" />
                Focus Comments
              </>
            ) : (
              <>
                <Eye className="w-3.5 h-3.5" />
                Show Video
              </>
            )}
          </button>

          <button
            type="button"
            data-tv-focusable
            onClick={handleToggleLike}
            disabled={isRatingBusy}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
              rating === 'like'
                ? 'bg-[#F4F4F5] text-[#09090B] border-white'
                : 'bg-[#18181C] hover:bg-[#27272E] text-[#E4E4E7] border-white/[0.08]'
            }`}
          >
            <ThumbsUp className="w-3.5 h-3.5" />
            {rating === 'like' ? 'Liked' : 'Like Video'}
          </button>

          <button
            type="button"
            data-tv-focusable
            onClick={handleCopyLink}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#18181C] hover:bg-[#27272E] border border-white/[0.08] text-xs font-medium text-[#E4E4E7] cursor-pointer"
          >
            {copiedLink ? (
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
            onClick={() => openInOfficialYouTubeApp(video.id)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#E11D2E] hover:bg-[#F43F5E] text-xs font-semibold text-white cursor-pointer"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            Open in YouTube App
          </button>
        </div>
      </div>

      {/* Main Split TV Watch + Keyboard Comment Deck */}
      <div
        className={`grid grid-cols-1 gap-8 items-start ${
          showPlayer ? 'xl:grid-cols-12' : 'max-w-4xl mx-auto'
        }`}
      >
        {showPlayer && (
          <div className="xl:col-span-5 xl:sticky xl:top-6 space-y-4">
            <div className="aspect-video w-full overflow-hidden rounded-2xl bg-black border border-white/[0.08]">
              <iframe
                title={video.title}
                src={`https://www.youtube.com/embed/${video.id}?rel=0&modestbranding=1`}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                allowFullScreen
                className="w-full h-full border-0"
              />
            </div>

            <div className="space-y-2 px-1">
              <h1 className="font-display text-2xl font-semibold leading-tight text-white">
                {video.title}
              </h1>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-[#A1A1AA]">
                <span className="font-medium text-[#E4E4E7]">
                  {video.channelTitle}
                </span>
                {video.viewCount !== undefined && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">
                      {formatCount(video.viewCount)} views
                    </span>
                  </>
                )}
                {video.likeCount !== undefined && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">
                      {formatCount(video.likeCount)} likes
                    </span>
                  </>
                )}
                {video.publishedAt && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{formatRelativeTime(video.publishedAt)}</span>
                  </>
                )}
              </div>
              {video.description && (
                <p className="text-sm text-[#A1A1AA] line-clamp-4 leading-relaxed pt-2 border-t border-white/[0.08]">
                  {video.description}
                </p>
              )}
            </div>
          </div>
        )}

        <div className={showPlayer ? 'xl:col-span-7 space-y-6' : 'space-y-6'}>
          {!showPlayer && (
            <div className="space-y-1">
              <h1 className="font-display text-2xl sm:text-3xl font-semibold text-white">
                {video.title}
              </h1>
              <p className="text-sm text-[#A1A1AA]">
                {video.channelTitle}
                {video.commentCount !== undefined
                  ? ` · ${formatCount(video.commentCount)} comments`
                  : ''}
              </p>
            </div>
          )}

          {/* TV Keyboard Composer */}
          {!replyTarget && !editTarget && (
            <TVOnScreenKeyboard
              value={newCommentText}
              onChange={setNewCommentText}
              onSubmit={submitTopLevelComment}
              autoFocusInput={autoFocusCompose}
              contextLabel={
                myChannel
                  ? `Comment as ${myChannel.title}`
                  : 'Write a YouTube comment'
              }
              submitLabel="Review & Post"
            />
          )}

          {replyTarget && (
            <TVOnScreenKeyboard
              value={replyText}
              onChange={setReplyText}
              onSubmit={submitReply}
              onCancel={() => {
                setReplyTarget(null);
                setReplyText('');
              }}
              autoFocusInput
              contextLabel={`Replying to ${replyTarget.authorName}`}
              placeholder={`Write your reply to ${replyTarget.authorName}...`}
              submitLabel="Review & Reply"
            />
          )}

          {editTarget && (
            <TVOnScreenKeyboard
              value={editText}
              onChange={setEditText}
              onSubmit={submitEdit}
              onCancel={() => {
                setEditTarget(null);
                setEditText('');
              }}
              autoFocusInput
              contextLabel="Editing your comment"
              submitLabel="Review & Save"
            />
          )}

          {/* Comment Threads Header */}
          <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-white/[0.08]">
            <div className="flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-[#A1A1AA]" />
              <h2 className="font-display text-lg font-semibold text-white tabular-nums">
                {video.commentCount !== undefined
                  ? `${formatCount(video.commentCount)} Comments`
                  : 'Comments'}
              </h2>
            </div>

            <div className="flex items-center gap-2">
              <div className="flex items-center p-1 rounded-lg bg-[#111114] border border-white/[0.08]">
                <button
                  type="button"
                  data-tv-focusable
                  onClick={() => setSortOrder('relevance')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer transition-colors ${
                    sortOrder === 'relevance'
                      ? 'bg-[#222227] text-white'
                      : 'text-[#A1A1AA] hover:text-white'
                  }`}
                >
                  Top
                </button>
                <button
                  type="button"
                  data-tv-focusable
                  onClick={() => setSortOrder('time')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer transition-colors ${
                    sortOrder === 'time'
                      ? 'bg-[#222227] text-white'
                      : 'text-[#A1A1AA] hover:text-white'
                  }`}
                >
                  Newest
                </button>
              </div>

              <button
                type="button"
                data-tv-focusable
                onClick={() => loadComments(sortOrder)}
                aria-label="Refresh comments"
                className="p-2 rounded-lg bg-[#111114] hover:bg-[#18181C] border border-white/[0.08] text-[#A1A1AA] hover:text-white cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Comment List States */}
          {isLoading ? (
            <div className="space-y-4">
              {Array.from({ length: 5 }).map((_, i) => (
                <div
                  key={i}
                  className="p-4 rounded-xl bg-[#111114] border border-white/[0.06] animate-pulse flex gap-3"
                >
                  <div className="w-9 h-9 rounded-full bg-[#18181C] shrink-0" />
                  <div className="flex-1 space-y-2">
                    <div className="h-3.5 w-36 rounded bg-[#18181C]" />
                    <div className="h-4 w-full rounded bg-[#18181C]" />
                    <div className="h-4 w-3/4 rounded bg-[#141417]" />
                  </div>
                </div>
              ))}
            </div>
          ) : errorMsg ? (
            <div className="rounded-xl bg-[#111114] border border-white/[0.08] p-6 space-y-3">
              <p className="text-sm text-[#FCA5A5]">{errorMsg}</p>
              <button
                type="button"
                data-tv-focusable
                onClick={() => loadComments(sortOrder)}
                className="px-4 py-2 rounded-lg bg-[#18181C] hover:bg-[#27272E] text-xs font-semibold text-white cursor-pointer"
              >
                Retry
              </button>
            </div>
          ) : threads.length === 0 ? (
            <div className="rounded-xl bg-[#111114] border border-white/[0.08] p-8 text-center space-y-2">
              <p className="font-display text-lg font-medium text-white">
                No comments yet
              </p>
              <p className="text-sm text-[#A1A1AA]">
                Be the first to leave a comment using the TV keyboard above.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {threads.map((thread) => {
                const top = thread.topLevelComment;
                const ownTop = isOwnComment(top);
                return (
                  <article key={thread.id} className="py-5 space-y-3">
                    <div className="flex items-start gap-3.5">
                      {top.authorProfileImageUrl ? (
                        <img
                          src={top.authorProfileImageUrl}
                          alt={top.authorDisplayName}
                          referrerPolicy="no-referrer"
                          className="w-9 h-9 rounded-full object-cover bg-[#18181C] shrink-0 mt-0.5"
                        />
                      ) : (
                        <div className="w-9 h-9 rounded-full bg-[#18181C] flex items-center justify-center text-xs font-semibold text-[#D4D4D8] shrink-0 mt-0.5">
                          {top.authorDisplayName.slice(0, 1).toUpperCase()}
                        </div>
                      )}

                      <div className="flex-1 min-w-0 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-x-2 text-xs text-[#A1A1AA]">
                          <span className="font-semibold text-[#F4F4F5]">
                            {top.authorDisplayName}
                          </span>
                          {ownTop && (
                            <span className="text-[#F43F5E] font-medium">
                              You
                            </span>
                          )}
                          <span aria-hidden="true">·</span>
                          <span>{formatRelativeTime(top.publishedAt)}</span>
                        </div>

                        <p className="text-[15px] leading-relaxed text-[#E4E4E7] whitespace-pre-wrap break-words">
                          {top.textOriginal}
                        </p>

                        <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-[#A1A1AA]">
                          <span className="inline-flex items-center gap-1 tabular-nums">
                            <ThumbsUp className="w-3.5 h-3.5" />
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
                              className="inline-flex items-center gap-1 hover:text-white cursor-pointer rounded px-1 py-0.5"
                            >
                              <MessageSquareReply className="w-3.5 h-3.5" />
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
                                className="inline-flex items-center gap-1 hover:text-white cursor-pointer rounded px-1 py-0.5"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                                Edit
                              </button>

                              <button
                                type="button"
                                data-tv-focusable
                                onClick={() =>
                                  requestDelete(top, thread.id, true)
                                }
                                className="inline-flex items-center gap-1 text-[#FCA5A5] hover:text-[#EF4444] cursor-pointer rounded px-1 py-0.5"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                Delete
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Replies */}
                    {thread.replies.length > 0 && (
                      <div className="ml-12 pl-4 border-l border-white/[0.08] space-y-3 pt-1">
                        {thread.replies.map((reply) => {
                          const ownReply = isOwnComment(reply);
                          return (
                            <div key={reply.id} className="flex items-start gap-3">
                              {reply.authorProfileImageUrl ? (
                                <img
                                  src={reply.authorProfileImageUrl}
                                  alt={reply.authorDisplayName}
                                  referrerPolicy="no-referrer"
                                  className="w-7 h-7 rounded-full object-cover bg-[#18181C] shrink-0 mt-0.5"
                                />
                              ) : (
                                <div className="w-7 h-7 rounded-full bg-[#18181C] flex items-center justify-center text-[11px] font-semibold text-[#D4D4D8] shrink-0 mt-0.5">
                                  {reply.authorDisplayName
                                    .slice(0, 1)
                                    .toUpperCase()}
                                </div>
                              )}
                              <div className="flex-1 min-w-0 space-y-1">
                                <div className="flex flex-wrap items-center gap-x-2 text-xs text-[#A1A1AA]">
                                  <span className="font-semibold text-[#F4F4F5]">
                                    {reply.authorDisplayName}
                                  </span>
                                  {ownReply && (
                                    <span className="text-[#F43F5E] font-medium">
                                      You
                                    </span>
                                  )}
                                  <span aria-hidden="true">·</span>
                                  <span>
                                    {formatRelativeTime(reply.publishedAt)}
                                  </span>
                                </div>
                                <p className="text-sm leading-relaxed text-[#E4E4E7] whitespace-pre-wrap break-words">
                                  {reply.textOriginal}
                                </p>
                                {ownReply && (
                                  <div className="flex items-center gap-3 text-xs text-[#A1A1AA] pt-0.5">
                                    <button
                                      type="button"
                                      data-tv-focusable
                                      onClick={() => {
                                        setReplyTarget(null);
                                        setEditTarget({
                                          comment: reply,
                                          threadId: thread.id,
                                          isTopLevel: false,
                                        });
                                        setEditText(reply.textOriginal);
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
                                        requestDelete(reply, thread.id, false)
                                      }
                                      className="inline-flex items-center gap-1 text-[#FCA5A5] hover:text-[#EF4444] cursor-pointer"
                                    >
                                      <Trash2 className="w-3 h-3" />
                                      Delete
                                    </button>
                                  </div>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </article>
                );
              })}

              {nextPageToken && (
                <div className="pt-5 flex justify-center">
                  <button
                    type="button"
                    data-tv-focusable
                    disabled={isLoadingMore}
                    onClick={() => loadComments(sortOrder, nextPageToken)}
                    className="px-6 py-2.5 rounded-lg bg-[#18181C] hover:bg-[#27272E] border border-white/[0.08] text-sm font-medium text-white cursor-pointer disabled:opacity-50"
                  >
                    {isLoadingMore ? 'Loading...' : 'Load More Comments'}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

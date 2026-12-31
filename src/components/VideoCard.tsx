import React, { useState } from 'react';
import { Play, MessageSquare, ExternalLink } from 'lucide-react';
import type { YouTubeVideo } from '../types/youtube';
import {
  formatCount,
  formatDuration,
  formatRelativeTime,
  openInOfficialYouTubeApp,
} from '../services/youtube';

interface VideoCardProps {
  video: YouTubeVideo;
  onSelect: (video: YouTubeVideo) => void;
}

export const VideoCard: React.FC<VideoCardProps> = ({ video, onSelect }) => {
  const [imgError, setImgError] = useState(false);
  const durationLabel = formatDuration(video.duration);

  return (
    <article className="group flex flex-col gap-3 rounded-xl">
      <button
        type="button"
        data-tv-focusable
        onClick={() => onSelect(video)}
        className="w-full text-left flex flex-col gap-3 rounded-xl p-1 -m-1 transition-transform duration-150 hover:scale-[1.015] focus-visible:scale-[1.02] cursor-pointer"
      >
        <div className="relative aspect-video w-full overflow-hidden rounded-xl bg-[#18181C] border border-white/[0.06]">
          {video.thumbnailUrl && !imgError ? (
            <img
              src={video.thumbnailUrl}
              alt={video.title}
              referrerPolicy="no-referrer"
              loading="lazy"
              onError={() => setImgError(true)}
              className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-[#18181C] to-[#09090B] text-[#71717A] gap-2 p-4 text-center">
              <Play className="w-8 h-8" />
              <span className="text-xs line-clamp-2">{video.title}</span>
            </div>
          )}

          <div className="absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-black/80 to-transparent pointer-events-none" />

          {durationLabel && (
            <span className="absolute bottom-2.5 right-2.5 font-mono text-[11px] font-medium text-white bg-black/80 px-2 py-0.5 rounded tabular-nums">
              {durationLabel}
            </span>
          )}
        </div>

        <div className="px-0.5 space-y-1.5 min-w-0">
          <h3 className="font-display text-[15px] font-semibold leading-snug text-[#F4F4F5] line-clamp-2 group-hover:text-white">
            {video.title}
          </h3>
          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-[#A1A1AA]">
            <span className="truncate max-w-[180px]">{video.channelTitle}</span>
            {video.viewCount !== undefined && (
              <>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{formatCount(video.viewCount)} views</span>
              </>
            )}
            {video.publishedAt && (
              <>
                <span aria-hidden="true">·</span>
                <span>{formatRelativeTime(video.publishedAt)}</span>
              </>
            )}
          </div>
        </div>
      </button>

      <div className="flex items-center gap-3 px-0.5 pt-0.5">
        <button
          type="button"
          data-tv-focusable
          onClick={() => onSelect(video)}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#E4E4E7] hover:text-white rounded px-1.5 py-1 -ml-1.5 cursor-pointer"
        >
          <MessageSquare className="w-3.5 h-3.5 text-[#A1A1AA]" />
          <span className="tabular-nums">
            {video.commentCount !== undefined
              ? `${formatCount(video.commentCount)} comments`
              : 'Comments'}
          </span>
        </button>

        <span aria-hidden="true" className="text-[#3F3F46] text-xs">
          /
        </span>

        <button
          type="button"
          data-tv-focusable
          onClick={() => openInOfficialYouTubeApp(video.id)}
          className="inline-flex items-center gap-1 text-xs font-medium text-[#A1A1AA] hover:text-white rounded px-1.5 py-1 cursor-pointer"
        >
          <ExternalLink className="w-3 h-3" />
          Open in YouTube
        </button>
      </div>
    </article>
  );
};

export const VideoCardSkeleton: React.FC = () => (
  <div className="flex flex-col gap-3 animate-pulse">
    <div className="aspect-video w-full rounded-xl bg-[#18181C]" />
    <div className="space-y-2 px-0.5">
      <div className="h-4 w-11/12 rounded bg-[#18181C]" />
      <div className="h-4 w-2/3 rounded bg-[#18181C]" />
      <div className="h-3 w-1/2 rounded bg-[#141417]" />
    </div>
  </div>
);

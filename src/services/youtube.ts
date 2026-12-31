import type {
  VideoRating,
  YouTubeChannelProfile,
  YouTubeComment,
  YouTubeCommentThread,
  YouTubeSubscription,
  YouTubeVideo,
} from '../types/youtube';

const YT_API_BASE = 'https://www.googleapis.com/youtube/v3';

export class YouTubeApiError extends Error {
  status: number;
  reason?: string;

  constructor(message: string, status: number, reason?: string) {
    super(message);
    this.name = 'YouTubeApiError';
    this.status = status;
    this.reason = reason;
  }
}

async function ytFetch<T>(
  path: string,
  accessToken: string,
  options: RequestInit = {}
): Promise<T> {
  const response = await fetch(`${YT_API_BASE}${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });

  if (response.status === 204) {
    return undefined as T;
  }

  let data: any = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok) {
    const apiErr = data?.error;
    const reason = apiErr?.errors?.[0]?.reason;
    const rawMsg =
      apiErr?.message || `YouTube request failed with status ${response.status}.`;
    throw new YouTubeApiError(rawMsg, response.status, reason);
  }

  return data as T;
}

export function extractVideoId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  // Bare 11-character YouTube video ID
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) {
    return trimmed;
  }

  // Try parsing any YouTube URL inside shared text
  const urlMatch = trimmed.match(/https?:\/\/[^\s]+/i);
  const candidate = urlMatch ? urlMatch[0] : trimmed;

  try {
    const url = new URL(candidate);
    if (url.hostname === 'youtu.be') {
      const id = url.pathname.replace('/', '').split('/')[0];
      return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
    }
    if (url.hostname.includes('youtube.com')) {
      const vParam = url.searchParams.get('v');
      if (vParam && /^[a-zA-Z0-9_-]{11}$/.test(vParam)) return vParam;
      const parts = url.pathname.split('/').filter(Boolean);
      const markerIdx = parts.findIndex((p) =>
        ['shorts', 'live', 'embed', 'v'].includes(p)
      );
      if (markerIdx !== -1 && parts[markerIdx + 1]) {
        const id = parts[markerIdx + 1];
        if (/^[a-zA-Z0-9_-]{11}$/.test(id)) return id;
      }
    }
  } catch {
    // Fall through to regex extraction
  }

  const fallback = trimmed.match(
    /(?:v=|youtu\.be\/|shorts\/|embed\/|live\/)([a-zA-Z0-9_-]{11})/
  );
  return fallback ? fallback[1] : null;
}

function mapVideoItem(item: any): YouTubeVideo {
  const id = typeof item.id === 'string' ? item.id : item.id?.videoId || '';
  const thumbs = item.snippet?.thumbnails || {};
  return {
    id,
    title: item.snippet?.title || 'Untitled video',
    description: item.snippet?.description || '',
    channelId: item.snippet?.channelId || '',
    channelTitle: item.snippet?.channelTitle || 'YouTube Channel',
    publishedAt: item.snippet?.publishedAt || '',
    thumbnailUrl:
      thumbs.maxres?.url ||
      thumbs.standard?.url ||
      thumbs.high?.url ||
      thumbs.medium?.url ||
      thumbs.default?.url ||
      '',
    viewCount: item.statistics?.viewCount,
    likeCount: item.statistics?.likeCount,
    commentCount: item.statistics?.commentCount,
    duration: item.contentDetails?.duration,
  };
}

function mapComment(item: any): YouTubeComment {
  const s = item.snippet || {};
  return {
    id: item.id,
    authorDisplayName: s.authorDisplayName || 'YouTube user',
    authorProfileImageUrl: s.authorProfileImageUrl || '',
    authorChannelId: s.authorChannelId?.value,
    textDisplay: s.textDisplay || s.textOriginal || '',
    textOriginal: s.textOriginal || s.textDisplay || '',
    likeCount: Number(s.likeCount || 0),
    publishedAt: s.publishedAt || '',
    updatedAt: s.updatedAt || s.publishedAt || '',
    parentId: s.parentId,
  };
}

export async function fetchMyChannel(
  accessToken: string
): Promise<YouTubeChannelProfile | null> {
  const res = await ytFetch<any>(
    '/channels?part=snippet,statistics&mine=true',
    accessToken
  );
  const item = res.items?.[0];
  if (!item) return null;
  const thumbs = item.snippet?.thumbnails || {};
  return {
    id: item.id,
    title: item.snippet?.title || 'My Channel',
    customUrl: item.snippet?.customUrl,
    thumbnailUrl: thumbs.high?.url || thumbs.medium?.url || thumbs.default?.url || '',
    subscriberCount: item.statistics?.subscriberCount,
    videoCount: item.statistics?.videoCount,
  };
}

export async function fetchPopularVideos(
  accessToken: string,
  maxResults = 16
): Promise<YouTubeVideo[]> {
  const res = await ytFetch<any>(
    `/videos?part=snippet,statistics,contentDetails&chart=mostPopular&maxResults=${maxResults}&regionCode=US`,
    accessToken
  );
  return (res.items || []).map(mapVideoItem);
}

export async function fetchPopularVideosPage(
  accessToken: string,
  maxResults = 16,
  pageToken?: string
): Promise<{ videos: YouTubeVideo[]; nextPageToken?: string }> {
  const params = new URLSearchParams({
    part: 'snippet,statistics,contentDetails',
    chart: 'mostPopular',
    maxResults: String(maxResults),
    regionCode: 'US',
  });
  if (pageToken) params.set('pageToken', pageToken);
  const res = await ytFetch<any>(`/videos?${params.toString()}`, accessToken);
  return {
    videos: (res.items || []).map(mapVideoItem),
    nextPageToken: res.nextPageToken,
  };
}

export function parseDurationSeconds(iso?: string): number {
  if (!iso) return 0;
  const match = iso.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  if (!match) return 0;
  return (
    Number(match[1] || 0) * 3600 +
    Number(match[2] || 0) * 60 +
    Number(match[3] || 0)
  );
}

export async function fetchForYouVideos(
  accessToken: string,
  maxResults = 20
): Promise<{ videos: YouTubeVideo[]; isPersonalized: boolean; nextPageToken?: string }> {
  const collected: YouTubeVideo[] = [];
  const seen = new Set<string>();
  const pushUnique = (list: YouTubeVideo[]) => {
    for (const v of list) {
      if (v.id && !seen.has(v.id)) {
        seen.add(v.id);
        collected.push(v);
      }
    }
  };

  let isPersonalized = false;
  let preferredCategory: string | undefined;

  // 1) Inspect user's liked videos to derive preferred category
  try {
    const likedRes = await ytFetch<any>(
      '/videos?part=snippet&myRating=like&maxResults=12',
      accessToken
    );
    const catCounts = new Map<string, number>();
    for (const item of likedRes.items || []) {
      const cat = item.snippet?.categoryId;
      if (cat) catCounts.set(cat, (catCounts.get(cat) || 0) + 1);
    }
    let bestCount = 0;
    for (const [cat, count] of catCounts.entries()) {
      if (count > bestCount) {
        bestCount = count;
        preferredCategory = cat;
      }
    }
  } catch {
    // Non-fatal; continue building feed
  }

  // 2) Pull recent uploads from up to 3 subscribed channels
  try {
    const subs = await fetchSubscriptions(accessToken, 6);
    const sampleSubs = subs.slice(0, 3);
    if (sampleSubs.length > 0) {
      const subResults = await Promise.allSettled(
        sampleSubs.map((s) => searchVideos(accessToken, '', s.channelId, 4))
      );
      for (const r of subResults) {
        if (r.status === 'fulfilled' && r.value.length > 0) {
          pushUnique(r.value);
          isPersonalized = true;
        }
      }
    }
  } catch {
    // Non-fatal; continue building feed
  }

  // 3) Pull popular videos matching the user's liked category (or overall popular)
  let nextPageToken: string | undefined;
  try {
    const params = new URLSearchParams({
      part: 'snippet,statistics,contentDetails',
      chart: 'mostPopular',
      maxResults: String(maxResults),
      regionCode: 'US',
    });
    if (preferredCategory) {
      params.set('videoCategoryId', preferredCategory);
      isPersonalized = true;
    }
    const popRes = await ytFetch<any>(`/videos?${params.toString()}`, accessToken);
    pushUnique((popRes.items || []).map(mapVideoItem));
    nextPageToken = popRes.nextPageToken;
  } catch {
    // Fallback to general popular feed if category chart isn't supported in region
    const fallback = await fetchPopularVideosPage(accessToken, maxResults);
    pushUnique(fallback.videos);
    nextPageToken = fallback.nextPageToken;
  }

  // Shuffle gently between subscription videos and discovery picks for an FYP feel
  if (collected.length > 4) {
    const head = collected.slice(0, 2);
    const rest = collected.slice(2);
    rest.sort((a, b) => {
      const da = a.publishedAt ? new Date(a.publishedAt).getTime() : 0;
      const db = b.publishedAt ? new Date(b.publishedAt).getTime() : 0;
      return db - da;
    });
    return {
      videos: [...head, ...rest],
      isPersonalized,
      nextPageToken,
    };
  }

  return { videos: collected, isPersonalized, nextPageToken };
}

export async function fetchYouTubeShorts(
  accessToken: string,
  topic = 'for you',
  pageToken?: string,
  maxResults = 15
): Promise<{ shorts: YouTubeVideo[]; nextPageToken?: string }> {
  const topicQuery =
    topic === 'for you' ? '#shorts' : `${topic} #shorts`;
  const params = new URLSearchParams({
    part: 'snippet',
    type: 'video',
    videoDuration: 'short',
    maxResults: String(maxResults),
    q: topicQuery,
    order: topic === 'for you' ? 'relevance' : 'viewCount',
  });
  if (pageToken) params.set('pageToken', pageToken);

  const searchRes = await ytFetch<any>(
    `/search?${params.toString()}`,
    accessToken
  );
  const videoIds: string[] = (searchRes.items || [])
    .map((item: any) => item.id?.videoId)
    .filter(Boolean);

  if (videoIds.length === 0) {
    return { shorts: [], nextPageToken: searchRes.nextPageToken };
  }

  const hydrated = await fetchVideosByIds(accessToken, videoIds);
  // Keep authentic Shorts / short-form vertical-friendly videos (<= 180s)
  const shorts = hydrated.filter((v) => {
    const secs = parseDurationSeconds(v.duration);
    return secs === 0 || secs <= 180;
  });

  return {
    shorts: shorts.length > 0 ? shorts : hydrated,
    nextPageToken: searchRes.nextPageToken,
  };
}

export async function fetchLikedVideos(
  accessToken: string,
  maxResults = 16
): Promise<YouTubeVideo[]> {
  const res = await ytFetch<any>(
    `/videos?part=snippet,statistics,contentDetails&myRating=like&maxResults=${maxResults}`,
    accessToken
  );
  return (res.items || []).map(mapVideoItem);
}

export async function fetchSubscriptions(
  accessToken: string,
  maxResults = 24
): Promise<YouTubeSubscription[]> {
  const res = await ytFetch<any>(
    `/subscriptions?part=snippet&mine=true&order=relevance&maxResults=${maxResults}`,
    accessToken
  );
  return (res.items || []).map((item: any) => {
    const thumbs = item.snippet?.thumbnails || {};
    return {
      id: item.id,
      channelId: item.snippet?.resourceId?.channelId || '',
      title: item.snippet?.title || 'Channel',
      description: item.snippet?.description || '',
      thumbnailUrl: thumbs.high?.url || thumbs.medium?.url || thumbs.default?.url || '',
    };
  });
}

export async function fetchVideosByIds(
  accessToken: string,
  ids: string[]
): Promise<YouTubeVideo[]> {
  if (ids.length === 0) return [];
  const res = await ytFetch<any>(
    `/videos?part=snippet,statistics,contentDetails&id=${encodeURIComponent(
      ids.slice(0, 50).join(',')
    )}`,
    accessToken
  );
  return (res.items || []).map(mapVideoItem);
}

export async function searchVideos(
  accessToken: string,
  query: string,
  channelId?: string,
  maxResults = 16
): Promise<YouTubeVideo[]> {
  const params = new URLSearchParams({
    part: 'snippet',
    type: 'video',
    maxResults: String(maxResults),
  });
  if (query.trim()) {
    params.set('q', query.trim());
  }
  if (channelId) {
    params.set('channelId', channelId);
    params.set('order', 'date');
  }
  const searchRes = await ytFetch<any>(
    `/search?${params.toString()}`,
    accessToken
  );
  const videoIds: string[] = (searchRes.items || [])
    .map((i: any) => i.id?.videoId)
    .filter(Boolean);

  if (videoIds.length === 0) return [];
  // Hydrate full statistics & duration
  return fetchVideosByIds(accessToken, videoIds);
}

export async function fetchCommentThreads(
  accessToken: string,
  videoId: string,
  order: 'relevance' | 'time' = 'relevance',
  maxResults = 30,
  pageToken?: string
): Promise<{ threads: YouTubeCommentThread[]; nextPageToken?: string }> {
  const params = new URLSearchParams({
    part: 'snippet,replies',
    videoId,
    order,
    textFormat: 'plainText',
    maxResults: String(maxResults),
  });
  if (pageToken) {
    params.set('pageToken', pageToken);
  }
  const res = await ytFetch<any>(
    `/commentThreads?${params.toString()}`,
    accessToken
  );
  const threads: YouTubeCommentThread[] = (res.items || []).map((item: any) => {
    const top = item.snippet?.topLevelComment;
    const replies = (item.replies?.comments || []).map(mapComment);
    return {
      id: item.id,
      videoId,
      topLevelComment: mapComment(top),
      totalReplyCount: Number(item.snippet?.totalReplyCount || replies.length),
      replies,
      canReply: Boolean(item.snippet?.canReply),
    };
  });
  return { threads, nextPageToken: res.nextPageToken };
}

export async function postTopLevelComment(
  accessToken: string,
  videoId: string,
  textOriginal: string
): Promise<YouTubeCommentThread> {
  const res = await ytFetch<any>('/commentThreads?part=snippet', accessToken, {
    method: 'POST',
    body: JSON.stringify({
      snippet: {
        videoId,
        topLevelComment: {
          snippet: {
            textOriginal,
          },
        },
      },
    }),
  });
  return {
    id: res.id,
    videoId,
    topLevelComment: mapComment(res.snippet.topLevelComment),
    totalReplyCount: 0,
    replies: [],
    canReply: Boolean(res.snippet?.canReply ?? true),
  };
}

export async function replyToComment(
  accessToken: string,
  parentId: string,
  textOriginal: string
): Promise<YouTubeComment> {
  const res = await ytFetch<any>('/comments?part=snippet', accessToken, {
    method: 'POST',
    body: JSON.stringify({
      snippet: {
        parentId,
        textOriginal,
      },
    }),
  });
  return mapComment(res);
}

export async function updateComment(
  accessToken: string,
  commentId: string,
  textOriginal: string
): Promise<YouTubeComment> {
  const res = await ytFetch<any>('/comments?part=snippet', accessToken, {
    method: 'PUT',
    body: JSON.stringify({
      id: commentId,
      snippet: {
        textOriginal,
      },
    }),
  });
  return mapComment(res);
}

export async function deleteComment(
  accessToken: string,
  commentId: string
): Promise<void> {
  await ytFetch<void>(
    `/comments?id=${encodeURIComponent(commentId)}`,
    accessToken,
    {
      method: 'DELETE',
    }
  );
}

export async function fetchVideoRating(
  accessToken: string,
  videoId: string
): Promise<VideoRating> {
  const res = await ytFetch<any>(
    `/videos/getRating?id=${encodeURIComponent(videoId)}`,
    accessToken
  );
  const rating = res.items?.[0]?.rating;
  if (rating === 'like' || rating === 'dislike') return rating;
  return 'none';
}

export async function rateVideo(
  accessToken: string,
  videoId: string,
  rating: VideoRating
): Promise<void> {
  await ytFetch<void>(
    `/videos/rate?id=${encodeURIComponent(videoId)}&rating=${rating}`,
    accessToken,
    { method: 'POST' }
  );
}

export function openInOfficialYouTubeApp(videoId: string): void {
  const webUrl = `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`;
  // If running inside the DeckTV Android TV APK wrapper, call native intent bridge
  const bridge = (window as any).AndroidTVBridge;
  if (bridge && typeof bridge.openInYouTube === 'function') {
    bridge.openInYouTube(videoId);
    return;
  }
  const isAndroid = /android/i.test(navigator.userAgent);
  if (isAndroid) {
    const intentUrl = `intent://www.youtube.com/watch?v=${encodeURIComponent(
      videoId
    )}#Intent;package=com.google.android.youtube.tv;scheme=https;S.browser_fallback_url=${encodeURIComponent(
      webUrl
    )};end`;
    window.location.href = intentUrl;
    return;
  }
  window.open(webUrl, '_blank', 'noopener,noreferrer');
}

export function formatCount(value?: string | number): string {
  if (value === undefined || value === null || value === '') return '0';
  const num = typeof value === 'string' ? Number(value) : value;
  if (Number.isNaN(num)) return '0';
  if (num >= 1_000_000_000) return `${(num / 1_000_000_000).toFixed(1)}B`;
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1)}M`;
  if (num >= 1_000) return `${(num / 1_000).toFixed(num >= 10_000 ? 0 : 1)}K`;
  return String(num);
}

export function formatRelativeTime(isoDate?: string): string {
  if (!isoDate) return '';
  const diffSec = Math.floor((Date.now() - new Date(isoDate).getTime()) / 1000);
  if (Number.isNaN(diffSec) || diffSec < 60) return 'just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  if (diffSec < 2592000) return `${Math.floor(diffSec / 86400)}d ago`;
  if (diffSec < 31536000) return `${Math.floor(diffSec / 2592000)}mo ago`;
  return `${Math.floor(diffSec / 31536000)}y ago`;
}

export function formatDuration(iso?: string): string {
  if (!iso) return '';
  const match = iso.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  if (!match) return '';
  const h = Number(match[1] || 0);
  const m = Number(match[2] || 0);
  const s = Number(match[3] || 0);
  const pad = (n: number) => String(n).padStart(2, '0');
  if (h > 0) return `${h}:${pad(m)}:${pad(s)}`;
  return `${m}:${pad(s)}`;
}

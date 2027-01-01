export interface GuestVideo {
  id: string;
  title: string;
  channelTitle: string;
  thumbnailUrl: string;
  views: number;
  durationSec: number;
  uploadedDate: string;
  isShort: boolean;
}

export interface GuestComment {
  id: string;
  author: string;
  thumbnail: string;
  text: string;
  time: string;
  likeCount: number;
  replyCount: number;
}

const PIPED_INSTANCES = [
  'https://api.piped.private.coffee',
  'https://pipedapi.kavin.rocks',
];

function extractIdFromPipedUrl(url?: string): string {
  if (!url) return '';
  const m = url.match(/(?:v=|\/watch\?v=|\/shorts\/)([a-zA-Z0-9_-]{11})/);
  return m ? m[1] : '';
}

function mapPipedStream(item: any): GuestVideo | null {
  const id = extractIdFromPipedUrl(item?.url);
  if (!id) return null;
  return {
    id,
    title: String(item?.title || 'Untitled video'),
    channelTitle: String(item?.uploaderName || 'YouTube Channel'),
    thumbnailUrl:
      item?.thumbnail || `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
    views: typeof item?.views === 'number' ? item.views : -1,
    durationSec: typeof item?.duration === 'number' ? item.duration : -1,
    uploadedDate: String(item?.uploadedDate || ''),
    isShort: Boolean(item?.isShort),
  };
}

async function pipedFetch<T>(path: string): Promise<T> {
  let lastErr: unknown;
  for (const base of PIPED_INSTANCES) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
      const res = await fetch(`${base}${path}`, { signal: controller.signal });
      clearTimeout(timer);
      if (!res.ok) {
        lastErr = new Error(`Request failed (${res.status})`);
        continue;
      }
      return (await res.json()) as T;
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error('Could not reach YouTube guest feed.');
}

export async function fetchGuestTrending(region = 'US'): Promise<GuestVideo[]> {
  const data = await pipedFetch<any[]>(
    `/trending?region=${encodeURIComponent(region)}`
  );
  if (!Array.isArray(data)) return [];
  const mapped: GuestVideo[] = [];
  const seen = new Set<string>();
  for (const item of data) {
    const v = mapPipedStream(item);
    if (v && !seen.has(v.id)) {
      seen.add(v.id);
      mapped.push(v);
    }
  }
  return mapped;
}

export async function searchGuestVideos(
  query: string,
  filter: 'videos' | 'all' = 'videos'
): Promise<{ videos: GuestVideo[]; nextpage?: string }> {
  const data = await pipedFetch<any>(
    `/search?q=${encodeURIComponent(query)}&filter=${filter}`
  );
  const items = Array.isArray(data?.items) ? data.items : [];
  const mapped: GuestVideo[] = [];
  const seen = new Set<string>();
  for (const item of items) {
    if (item?.type && item.type !== 'stream') continue;
    const v = mapPipedStream(item);
    if (v && !seen.has(v.id)) {
      seen.add(v.id);
      mapped.push(v);
    }
  }
  return {
    videos: mapped,
    nextpage: typeof data?.nextpage === 'string' ? data.nextpage : undefined,
  };
}

export async function searchGuestNextPage(
  query: string,
  nextpage: string,
  filter: 'videos' | 'all' = 'videos'
): Promise<{ videos: GuestVideo[]; nextpage?: string }> {
  const data = await pipedFetch<any>(
    `/nextpage/search?nextpage=${encodeURIComponent(
      nextpage
    )}&q=${encodeURIComponent(query)}&filter=${filter}`
  );
  const items = Array.isArray(data?.items) ? data.items : [];
  const mapped: GuestVideo[] = [];
  for (const item of items) {
    if (item?.type && item.type !== 'stream') continue;
    const v = mapPipedStream(item);
    if (v) mapped.push(v);
  }
  return {
    videos: mapped,
    nextpage: typeof data?.nextpage === 'string' ? data.nextpage : undefined,
  };
}

export async function fetchGuestComments(
  videoId: string
): Promise<GuestComment[]> {
  const data = await pipedFetch<any>(
    `/comments/${encodeURIComponent(videoId)}`
  );
  const raw = Array.isArray(data?.comments) ? data.comments : [];
  return raw.slice(0, 30).map((c: any) => ({
    id: String(c?.commentId || `${c?.author}-${Math.random()}`),
    author: String(c?.author || 'YouTube user'),
    thumbnail: String(c?.thumbnail || ''),
    text: String(c?.commentText || ''),
    time: String(c?.commentedTime || ''),
    likeCount: Number(c?.likeCount || 0),
    replyCount: Number(c?.replyCount || 0),
  }));
}

export function formatGuestDuration(sec: number): string {
  if (sec === -1) return 'LIVE';
  if (!sec || sec < 0) return '';
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  const pad = (n: number) => String(n).padStart(2, '0');
  if (h > 0) return `${h}:${pad(m)}:${pad(s)}`;
  return `${m}:${pad(s)}`;
}

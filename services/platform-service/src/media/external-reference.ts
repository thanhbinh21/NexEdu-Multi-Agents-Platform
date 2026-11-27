export const PUBLIC_EXTERNAL_REFERENCE = 'PUBLIC_EXTERNAL_REFERENCE' as const;

const YOUTUBE_HOSTS = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be']);
const VIDEO_ID_PATTERN = /^[A-Za-z0-9_-]{11}$/;

export function isAllowlistedYoutubeUrl(value: unknown): value is string {
  if (typeof value !== 'string' || !value) return false;
  try {
    const url = new URL(value);
    if (
      url.protocol !== 'https:'
      || !YOUTUBE_HOSTS.has(url.hostname.toLowerCase())
      || url.username
      || url.password
      || url.port
    ) return false;

    const parts = url.pathname.split('/').filter(Boolean);
    const videoId = url.hostname === 'youtu.be'
      ? parts[0]
      : url.pathname === '/watch'
        ? url.searchParams.get('v')
        : ['embed', 'shorts', 'live'].includes(parts[0] || '')
          ? parts[1]
          : null;
    return typeof videoId === 'string' && VIDEO_ID_PATTERN.test(videoId);
  } catch {
    return false;
  }
}

export function isPublicExternalReference(media: {
  storageKey?: string | null;
  mimeType?: string | null;
  url?: string | null;
}): media is { storageKey: string; mimeType: 'text/uri-list'; url: string } {
  return Boolean(
    media.storageKey?.startsWith('external/')
    && media.mimeType === 'text/uri-list'
    && isAllowlistedYoutubeUrl(media.url),
  );
}

export function hasExternalStorageKey(storageKey: string): boolean {
  return storageKey.startsWith('external/');
}

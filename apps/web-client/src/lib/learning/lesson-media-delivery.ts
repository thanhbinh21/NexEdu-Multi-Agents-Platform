const MEDIA_ASSET_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const YOUTUBE_HOSTS = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be']);
const YOUTUBE_VIDEO_ID_PATTERN = /^[A-Za-z0-9_-]{11}$/;

/** The browser receives an upload receipt, never the provider's response. */
export function projectPrivateUploadReceipt(mediaId: string, status: number, payload: unknown) {
  const record = payload && typeof payload === 'object' ? payload as Record<string, unknown> : null;
  const data = record?.data && typeof record.data === 'object' ? record.data as Record<string, unknown> : null;
  const trace = typeof record?.trace_id === 'string' && /^[A-Za-z0-9._:-]{1,128}$/.test(record.trace_id) ? record.trace_id : '';
  if (status === 200 && record?.success === true && data?.mediaId === mediaId
    && typeof data.size === 'number' && Number.isSafeInteger(data.size) && data.size > 0 && data.size <= 100 * 1024 * 1024) {
    return { success: true, code: 200, message: 'Private upload bytes persisted', data: { mediaId, size: data.size }, trace_id: trace };
  }
  const errors: Record<number, string> = {
    400: 'Invalid private upload request', 401: 'Authentication required', 403: 'Private upload is not authorized',
    404: 'Private upload target unavailable', 409: 'Upload context or bytes changed; verify the same asset before retrying',
    410: 'Private upload target expired', 413: 'File exceeds the upload limit', 415: 'Uploaded media type does not match',
  };
  const code = errors[status] ? status : 503;
  return { success: false, code, message: errors[status] || 'Upload outcome is unknown; verify the same media asset before retrying', data: null, trace_id: trace };
}

export interface LessonVideoSource {
  url: string;
  sourceType: 'UPLOAD' | 'YOUTUBE';
  publicExternalReference: boolean;
  signedPlayback?: MuxSignedPlayback;
}

export interface MuxSignedPlayback {
  playbackId: string;
  playbackToken: string;
  thumbnailToken?: string;
  storyboardToken?: string;
  watermarkLabel: string;
  durationSeconds: number;
}

export interface MediaDeliveryPayload extends Partial<MuxSignedPlayback> {
  deliveryUrl?: string;
  deliveryPolicy: string;
}

const MUX_ID_PATTERN = /^[A-Za-z0-9_-]{8,128}$/;
const JWT_PATTERN = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;

function parseMuxSignedPlayback(value: MediaDeliveryPayload): MuxSignedPlayback | null {
  if (value.deliveryUrl !== undefined
    || typeof value.playbackId !== 'string' || !MUX_ID_PATTERN.test(value.playbackId)
    || typeof value.playbackToken !== 'string' || !JWT_PATTERN.test(value.playbackToken)
    || typeof value.watermarkLabel !== 'string'
    || !(/^[A-Z]{2}-[A-F0-9]{16}$/.test(value.watermarkLabel) || value.watermarkLabel === 'BẢN XEM THỬ')
    || typeof value.durationSeconds !== 'number' || !Number.isFinite(value.durationSeconds) || value.durationSeconds <= 0) return null;
  if (value.thumbnailToken !== undefined && (typeof value.thumbnailToken !== 'string' || !JWT_PATTERN.test(value.thumbnailToken))) return null;
  if (value.storyboardToken !== undefined && (typeof value.storyboardToken !== 'string' || !JWT_PATTERN.test(value.storyboardToken))) return null;
  return {
    playbackId: value.playbackId,
    playbackToken: value.playbackToken,
    ...(typeof value.thumbnailToken === 'string' ? { thumbnailToken: value.thumbnailToken } : {}),
    ...(typeof value.storyboardToken === 'string' ? { storyboardToken: value.storyboardToken } : {}),
    watermarkLabel: value.watermarkLabel,
    durationSeconds: value.durationSeconds,
  };
}

export function getAllowlistedYoutubeVideoId(value: unknown): string | null {
  if (typeof value !== 'string' || !value) return null;

  try {
    const url = new URL(value);
    if (
      url.protocol !== 'https:'
      || !YOUTUBE_HOSTS.has(url.hostname.toLowerCase())
      || url.username
      || url.password
      || url.port
    ) return null;

    const parts = url.pathname.split('/').filter(Boolean);
    const videoId = url.hostname === 'youtu.be'
      ? parts.length === 1 ? parts[0] : null
      : url.pathname === '/watch'
        ? url.searchParams.get('v')
        : ['embed', 'shorts', 'live'].includes(parts[0] || '') && parts.length === 2
          ? parts[1]
          : null;

    return typeof videoId === 'string' && YOUTUBE_VIDEO_ID_PATTERN.test(videoId)
      ? videoId
      : null;
  } catch {
    return null;
  }
}

export function resolveLessonVideoSource(input: {
  mediaAssetId?: string | null;
  legacyVideoUrl?: string | null;
  delivery?: MediaDeliveryPayload | null;
}): LessonVideoSource | null {
  const { mediaAssetId, legacyVideoUrl, delivery } = input;

  if (mediaAssetId !== null && mediaAssetId !== undefined) {
    if (!MEDIA_ASSET_ID_PATTERN.test(mediaAssetId)) return null;

    const signedPlayback = delivery?.deliveryPolicy === 'MUX_SIGNED_PLAYBACK' ? parseMuxSignedPlayback(delivery) : null;
    if (signedPlayback) {
      return { url: '', sourceType: 'UPLOAD', publicExternalReference: false, signedPlayback };
    }

    const deliveryUrl = delivery?.deliveryUrl;
    if (delivery?.deliveryPolicy === 'PUBLIC_EXTERNAL_REFERENCE'
      && typeof deliveryUrl === 'string'
      && getAllowlistedYoutubeVideoId(deliveryUrl)) {
      return { url: deliveryUrl, sourceType: 'YOUTUBE', publicExternalReference: true };
    }

    return null;
  }

  if (getAllowlistedYoutubeVideoId(legacyVideoUrl)) {
    return { url: legacyVideoUrl!, sourceType: 'YOUTUBE', publicExternalReference: true };
  }

  return null;
}

export function isYoutubeUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.hostname.includes('youtube.com') || parsed.hostname.includes('youtu.be');
  } catch {
    return false;
  }
}

export function inferSourceType(videoUrl?: string | null): 'UPLOAD' | 'YOUTUBE' {
  return videoUrl && isYoutubeUrl(videoUrl) ? 'YOUTUBE' : 'UPLOAD';
}

export function validateLessonVideoSource(sourceType: 'UPLOAD' | 'YOUTUBE', videoUrl?: string | null) {
  if (sourceType === 'YOUTUBE') {
    if (!videoUrl) return 'YouTube lesson requires videoUrl';
    if (!isYoutubeUrl(videoUrl)) return 'YouTube lesson must use youtube.com or youtu.be URL';
  }
  return null;
}

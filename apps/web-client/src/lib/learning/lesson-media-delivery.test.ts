import { describe, expect, it } from 'vitest';
import { getAllowlistedYoutubeVideoId, projectPrivateUploadReceipt, resolveLessonVideoSource } from './lesson-media-delivery';

const mediaAssetId = 'b81945e0-e851-4d7e-a0eb-32b5059c3103';

describe('lesson media delivery policy', () => {
  it('keeps provider capabilities and upstream errors out of private upload receipts', () => {
    const capability = 'https://res.cloudinary.com/example/video/authenticated/s--example--/private';
    const receipt = projectPrivateUploadReceipt(mediaAssetId, 200, {
      success: true, data: { mediaId: mediaAssetId, size: 1902, secure_url: capability, uploadFields: { signature: 'provider-only' } },
      message: capability, trace_id: 'trace-1',
    });
    expect(receipt).toEqual({ success: true, code: 200, message: 'Private upload bytes persisted', data: { mediaId: mediaAssetId, size: 1902 }, trace_id: 'trace-1' });
    const rejected = projectPrivateUploadReceipt(mediaAssetId, 403, { success: false, message: capability, data: { url: capability }, trace_id: capability });
    expect(rejected).toMatchObject({ success: false, code: 403, data: null, trace_id: '' });
    expect(JSON.stringify(rejected)).not.toContain(capability);
    expect(projectPrivateUploadReceipt(mediaAssetId, 200, { success: true, data: { mediaId: 'another-asset', size: 1902 } })).toMatchObject({ success: false, code: 503, data: null });
  });
  it('accepts only the exact authenticated proxy for a media asset', () => {
    expect(resolveLessonVideoSource({
      mediaAssetId,
      legacyVideoUrl: 'https://media.example.test/old-private-video.mp4',
      delivery: {
        deliveryPolicy: 'AUTHENTICATED_REQUEST',
        deliveryUrl: `/api/media/${mediaAssetId}/content`,
      },
    })).toEqual({
      url: `/api/media/${mediaAssetId}/content`,
      sourceType: 'UPLOAD',
      publicExternalReference: false,
    });

    for (const deliveryUrl of [
      `/api/media/${mediaAssetId}/content?token=old`,
      `/api/media/00000000-0000-4000-8000-000000000001/content`,
      'https://media.example.test/video.mp4',
      '//media.example.test/video.mp4',
    ]) {
      expect(resolveLessonVideoSource({
        mediaAssetId,
        legacyVideoUrl: 'https://media.example.test/old-private-video.mp4',
        delivery: { deliveryPolicy: 'AUTHENTICATED_REQUEST', deliveryUrl },
      })).toBeNull();
    }

    expect(resolveLessonVideoSource({
      mediaAssetId,
      legacyVideoUrl: 'https://media.example.test/old-private-video.mp4',
    })).toBeNull();
  });

  it('requires an allowlisted HTTPS YouTube URL for public external references', () => {
    const youtubeUrl = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ';
    expect(getAllowlistedYoutubeVideoId(youtubeUrl)).toBe('dQw4w9WgXcQ');
    expect(resolveLessonVideoSource({
      mediaAssetId,
      delivery: { deliveryPolicy: 'PUBLIC_EXTERNAL_REFERENCE', deliveryUrl: youtubeUrl },
    })).toEqual({ url: youtubeUrl, sourceType: 'YOUTUBE', publicExternalReference: true });

    for (const deliveryUrl of [
      'http://www.youtube.com/watch?v=dQw4w9WgXcQ',
      'https://www.youtube.com.evil.test/watch?v=dQw4w9WgXcQ',
      'https://youtu.be.evil.test/dQw4w9WgXcQ',
      'https://video.example.test/watch?v=dQw4w9WgXcQ',
      'https://www.youtube.com/watch?v=short',
    ]) {
      expect(resolveLessonVideoSource({
        mediaAssetId,
        delivery: { deliveryPolicy: 'PUBLIC_EXTERNAL_REFERENCE', deliveryUrl },
      })).toBeNull();
    }
  });

  it('keeps only allowlisted legacy YouTube links playable when no Media asset exists', () => {
    const youtubeUrl = 'https://youtu.be/dQw4w9WgXcQ';
    expect(resolveLessonVideoSource({ legacyVideoUrl: youtubeUrl })).toEqual({
      url: youtubeUrl,
      sourceType: 'YOUTUBE',
      publicExternalReference: true,
    });
    expect(resolveLessonVideoSource({ legacyVideoUrl: 'https://media.example.test/legacy-private.mp4' })).toBeNull();
  });
});

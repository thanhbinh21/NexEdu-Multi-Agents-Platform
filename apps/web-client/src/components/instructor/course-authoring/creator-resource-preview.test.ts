import { describe, expect, it } from 'vitest';
import type { CreatorContentLesson } from '@lms/types';
import type { LessonDto } from '@/app/actions/instructor';
import { isCreatorContentSourceReady, previewVideoAssetId } from './creator-resource-preview';

const lesson: LessonDto = {
  id: 'lesson-1',
  title: 'Primary lesson',
  order: 0,
  duration: 0,
  type: 'VIDEO',
  videoUrl: null,
  mediaAssetId: 'video-asset-1',
  content: null,
  sourceType: 'UPLOAD',
  isPublished: false,
  isFree: true,
};

describe('Creator Content preview readiness', () => {
  it('uses the uploaded primary video media when no document snapshot exists yet', () => {
    expect(isCreatorContentSourceReady({ format: 'VIDEO', primaryLesson: lesson })).toBe(true);
  });

  it('accepts a YouTube primary lesson only when the URL is present', () => {
    expect(isCreatorContentSourceReady({
      format: 'VIDEO',
      primaryLesson: { ...lesson, sourceType: 'YOUTUBE', mediaAssetId: null, videoUrl: 'https://youtu.be/abc123' },
    })).toBe(true);
    expect(isCreatorContentSourceReady({
      format: 'VIDEO',
      primaryLesson: { ...lesson, sourceType: 'YOUTUBE', mediaAssetId: null, videoUrl: null },
    })).toBe(false);
  });

  it('keeps saved text and PDF lesson checks on their versioned document source', () => {
    const textLesson: CreatorContentLesson = {
      stableLessonKey: 'lesson:lesson-1',
      title: 'Primary lesson',
      format: 'ARTICLE',
      source: { kind: 'TEXT', body: 'Read this.' },
    };
    const pdfLesson: CreatorContentLesson = {
      stableLessonKey: 'lesson:lesson-1',
      title: 'Primary lesson',
      format: 'ARTICLE',
      source: { kind: 'PDF', mediaAssetId: 'pdf-asset-1', filename: 'guide.pdf' },
    };

    expect(isCreatorContentSourceReady({ lesson: textLesson, format: 'ARTICLE', primaryLesson: lesson })).toBe(true);
    expect(isCreatorContentSourceReady({ lesson: { ...textLesson, source: { kind: 'TEXT', body: '  ' } }, format: 'ARTICLE', primaryLesson: lesson })).toBe(false);
    expect(isCreatorContentSourceReady({ lesson: pdfLesson, format: 'ARTICLE', primaryLesson: lesson })).toBe(true);
  });

  it('does not treat a non-video draft without a saved article document as ready', () => {
    expect(isCreatorContentSourceReady({ format: 'ARTICLE', primaryLesson: lesson })).toBe(false);
    expect(isCreatorContentSourceReady({ format: 'VIDEO', primaryLesson: null })).toBe(false);
  });
});

it('previews the saved source before curriculum fallbacks and never treats YouTube or a PDF as an upload', () => {
  expect(previewVideoAssetId(lesson)).toBe('video-asset-1');
  expect(previewVideoAssetId({ ...lesson, sourceType: 'YOUTUBE' })).toBeNull();
  expect(previewVideoAssetId(lesson, { kind: 'MEDIA', mediaAssetId: 'draft-asset' })).toBe('draft-asset');
  expect(previewVideoAssetId(lesson, { kind: 'YOUTUBE', url: 'https://youtu.be/abc123' })).toBeNull();
  expect(previewVideoAssetId(lesson, { kind: 'PDF', mediaAssetId: 'pdf', filename: 'guide.pdf' })).toBeNull();
});

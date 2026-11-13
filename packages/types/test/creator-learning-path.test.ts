import { describe, expect, it } from 'vitest';
import {
  CreatorLearningPathContractError,
  parseCreatorLearningPathDocument,
  validateCreatorLearningPathForSubmission,
  type CreatorLearningPathDocument,
} from '../src/creator-learning-path.js';

const validDocument: CreatorLearningPathDocument = {
  learningMode: 'FREE',
  title: 'Frontend nền tảng',
  description: 'Lộ trình tự học các kỹ năng nền tảng cho frontend.',
  goal: 'Hiểu và áp dụng các nền tảng cần thiết để xây dựng giao diện web.',
  targetAudience: 'Người mới bắt đầu học phát triển frontend.',
  prerequisites: ['Biết sử dụng máy tính cơ bản'],
  estimatedHours: 24,
  stages: [
    {
      id: 'stage-html',
      title: 'Nền tảng HTML',
      description: 'Bắt đầu từ cấu trúc tài liệu web.',
      entries: [
        { id: 'entry-course', kind: 'COURSE', courseId: '11111111-1111-4111-8111-111111111111', context: 'Học thêm ví dụ có hướng dẫn.' },
        { id: 'entry-item', kind: 'SYSTEM_ITEM', itemId: 'web.html-basics', context: 'Đọc phần kiến thức nền tảng miễn phí.' },
        { id: 'entry-link', kind: 'EXTERNAL_FREE', url: 'https://developer.mozilla.org/en-US/docs/Web/HTML', title: 'Tài liệu HTML', context: 'Tra cứu cú pháp và ví dụ miễn phí.' },
      ],
    },
  ],
};

describe('Creator Learning Path contract', () => {
  it('accepts an ordered path with all supported reference kinds', () => {
    expect(parseCreatorLearningPathDocument(validDocument)).toEqual(validDocument);
    expect(() => validateCreatorLearningPathForSubmission(validDocument)).not.toThrow();
  });

  it('accepts a path thumbnail reference while keeping published URLs optional for drafts', () => {
    const document = parseCreatorLearningPathDocument({
      ...validDocument,
      thumbnailMediaId: '11111111-1111-4111-8111-111111111111',
    });
    expect(document.thumbnailMediaId).toBe('11111111-1111-4111-8111-111111111111');
    expect(document).not.toHaveProperty('thumbnailUrl');

    expect(parseCreatorLearningPathDocument({
      ...document,
      thumbnailUrl: 'https://cdn.example.com/creator-paths/banner.webp',
    }).thumbnailUrl).toBe('https://cdn.example.com/creator-paths/banner.webp');
  });

  it('rejects malformed thumbnail media references and unsafe thumbnail URLs', () => {
    expect(() => parseCreatorLearningPathDocument({ ...validDocument, thumbnailMediaId: 'not-a-uuid' }))
      .toThrow(/INVALID_THUMBNAIL/);
    expect(() => parseCreatorLearningPathDocument({ ...validDocument, thumbnailUrl: 'javascript:alert(1)' }))
      .toThrow(/INVALID_THUMBNAIL/);
  });

  it('rejects external links that are not public HTTPS URLs', () => {
    expect(() => parseCreatorLearningPathDocument({
      ...validDocument,
      stages: [{
        ...validDocument.stages[0],
        entries: [{ ...validDocument.stages[0].entries[2], url: 'http://example.com/course' }],
      }],
    })).toThrow(CreatorLearningPathContractError);
  });

  it('rejects duplicate stable IDs across stages and entries', () => {
    expect(() => parseCreatorLearningPathDocument({
      ...validDocument,
      stages: [{
        ...validDocument.stages[0],
        entries: [{ ...validDocument.stages[0].entries[0], id: 'stage-html' }],
      }],
    })).toThrow(/DUPLICATE_ID/);
  });

  it('allows an empty draft but refuses to submit an empty path', () => {
    const draft = parseCreatorLearningPathDocument({ ...validDocument, stages: [] });
    expect(draft.stages).toEqual([]);
    expect(() => validateCreatorLearningPathForSubmission(draft)).toThrow(/PATH_CONTENT_REQUIRED/);
  });

  it('rejects unknown fields to keep the persisted snapshot contract stable', () => {
    expect(() => parseCreatorLearningPathDocument({ ...validDocument, creatorId: 'forged-owner' })).toThrow(/UNKNOWN_FIELDS/);
  });

  it('accepts Content-only Creator paths and preserves legacy documents without a schema version', () => {
    const contentPath = parseCreatorLearningPathDocument({
      ...validDocument,
      schemaVersion: 2,
      stages: [{
        id: 'stage-content', title: 'Cơ bản', entries: [{
          id: 'entry-content', kind: 'CONTENT', contentId: '11111111-1111-4111-8111-111111111111',
          context: 'Học bài này để nắm phần cơ bản.',
        }],
      }],
    });
    expect(contentPath.schemaVersion).toBe(2);
    expect(() => validateCreatorLearningPathForSubmission(contentPath)).not.toThrow();
    expect(parseCreatorLearningPathDocument(validDocument)).not.toHaveProperty('schemaVersion');
    expect(() => parseCreatorLearningPathDocument({
      ...validDocument,
      schemaVersion: 2,
      stages: validDocument.stages,
    })).toThrow(/CONTENT_PATH_ENTRY_REQUIRED/);
  });

  it('pins a free-choice or sequential learning mode in the path revision', () => {
    const sequential = parseCreatorLearningPathDocument({
      ...validDocument,
      schemaVersion: 2,
      learningMode: 'SEQUENTIAL',
      stages: [{ id: 'stage-content', title: 'Content', entries: [{
        id: 'entry-content', kind: 'CONTENT', contentId: '11111111-1111-4111-8111-111111111111', context: 'Học theo thứ tự.',
      }] }],
    });
    expect(sequential.learningMode).toBe('SEQUENTIAL');
    expect(parseCreatorLearningPathDocument({
      ...validDocument,
      schemaVersion: 2,
      stages: [{ id: 'stage-content', title: 'Content', entries: [{
        id: 'entry-content', kind: 'CONTENT', contentId: '11111111-1111-4111-8111-111111111111', context: 'Tự do học.',
      }] }],
    }).learningMode).toBe('FREE');
    expect(() => parseCreatorLearningPathDocument({ ...validDocument, schemaVersion: 2, learningMode: 'UNRECOGNIZED' })).toThrow(/INVALID_LEARNING_MODE/);
  });
});

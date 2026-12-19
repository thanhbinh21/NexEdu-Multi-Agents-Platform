import { describe, expect, it } from 'vitest';
import {
  CreatorLearningPathContractError,
  parseCreatorLearningPathDocument,
  resolveCreatorPathTrialContentId,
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
  it('saves incomplete text privately but keeps the publication contract strict', () => {
    const partial = { ...validDocument, title: 'A', learningOutcomes: [''], stages: [
      { ...validDocument.stages[0], title: '', entries: [{ ...validDocument.stages[0].entries[0], context: '' }] },
    ] };
    expect(parseCreatorLearningPathDocument(partial, { draft: true })).toEqual(partial);
    expect(() => validateCreatorLearningPathForSubmission(partial)).toThrow();
    expect(() => parseCreatorLearningPathDocument({ ...partial, title: 'a'.repeat(151) }, { draft: true })).toThrow();
  });

  it('accepts an ordered path with all supported reference kinds', () => {
    expect(parseCreatorLearningPathDocument(validDocument)).toEqual(validDocument);
    expect(parseCreatorLearningPathDocument(validDocument)).not.toHaveProperty('learningOutcomes');
    expect(() => validateCreatorLearningPathForSubmission(validDocument)).not.toThrow();
  });

  it('accepts bounded learning outcomes independently from legacy prerequisites', () => {
    const learningOutcomes = Array.from({ length: 20 }, (_, index) => `${String(index + 1).padStart(2, '0')}${'x'.repeat(298)}`);
    const document = parseCreatorLearningPathDocument({ ...validDocument, learningOutcomes });

    expect(document.learningOutcomes).toEqual(learningOutcomes);
    expect(document.prerequisites).toEqual(validDocument.prerequisites);
    expect(parseCreatorLearningPathDocument({ ...validDocument, learningOutcomes: [] }).learningOutcomes).toEqual([]);
  });

  it('preserves multiline descriptions exactly while rejecting other control characters', () => {
    const description = '\t  Bạn sẽ nhận được gì?\r\n- Viết API an toàn\n- Giữ nguyên dữ liệu  \t';

    expect(parseCreatorLearningPathDocument({ ...validDocument, description }).description).toBe(description);
    expect(() => parseCreatorLearningPathDocument({ ...validDocument, description: 'Mô tả\u0000 sai' }))
      .toThrow(/INVALID_TEXT/);
    expect(() => parseCreatorLearningPathDocument({ ...validDocument, goal: 'Mục tiêu\nkhác' }))
      .toThrow(/INVALID_TEXT/);
  });

  it.each([
    ['more than 20 entries', Array.from({ length: 21 }, (_, index) => `Outcome ${index + 1}`), 'INVALID_LEARNING_OUTCOMES'],
    ['an empty entry', ['   '], 'INVALID_TEXT'],
    ['an entry longer than 300 characters', ['x'.repeat(301)], 'INVALID_TEXT'],
    ['control characters', ['Outcome\u0000 detail'], 'INVALID_TEXT'],
    ['a non-array value', 'Outcome', 'INVALID_LEARNING_OUTCOMES'],
  ])('rejects invalid learning outcomes (%s)', (_reason, learningOutcomes, errorCode) => {
    expect(() => parseCreatorLearningPathDocument({ ...validDocument, learningOutcomes }))
      .toThrow(new RegExp(errorCode));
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
      pricingModel: 'PATH_FIXED',
      priceVnd: 0,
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

  it('accepts an explicitly priced Path and a selected trial Content', () => {
    const firstContentId = '11111111-1111-4111-8111-111111111111';
    const secondContentId = '22222222-2222-4222-8222-222222222222';
    const document = parseCreatorLearningPathDocument({
      schemaVersion: 2,
      pricingModel: 'PATH_FIXED',
      priceVnd: 125_000,
      trialContentId: secondContentId,
      title: 'Lộ trình API', description: '', goal: '', targetAudience: '', prerequisites: [], estimatedHours: null,
      stages: [{ id: 'stage-content', title: 'Nền tảng', entries: [
        { id: 'entry-first', kind: 'CONTENT', contentId: firstContentId, context: 'Bắt đầu.' },
        { id: 'entry-second', kind: 'CONTENT', contentId: secondContentId, context: 'Thử bài này.' },
      ] }],
    });

    expect(document).toMatchObject({ pricingModel: 'PATH_FIXED', priceVnd: 125_000, trialContentId: secondContentId });
  });

  it('requires an explicit safe Path price when submitting a new Content-only offer', () => {
    const contentOnly = {
      ...validDocument,
      schemaVersion: 2,
      stages: [{ id: 'stage-content', title: 'Content', entries: [{
        id: 'entry-content', kind: 'CONTENT', contentId: '11111111-1111-4111-8111-111111111111', context: 'Bài học.',
      }] }],
    };

    expect(() => validateCreatorLearningPathForSubmission(contentOnly)).toThrow(/PATH_PRICE_REQUIRED/);
    expect(() => validateCreatorLearningPathForSubmission({ ...contentOnly, pricingModel: 'PATH_FIXED', priceVnd: 0 })).not.toThrow();
    expect(() => validateCreatorLearningPathForSubmission({ ...contentOnly, pricingModel: 'PATH_FIXED', priceVnd: -1 })).toThrow(/INVALID_PATH_PRICE/);
    expect(() => validateCreatorLearningPathForSubmission({ ...contentOnly, pricingModel: 'PATH_FIXED', priceVnd: 1.25 })).toThrow(/INVALID_PATH_PRICE/);
  });

  it('rejects a trial Content that is not part of the Path', () => {
    expect(() => parseCreatorLearningPathDocument({
      schemaVersion: 2,
      pricingModel: 'PATH_FIXED',
      priceVnd: 75_000,
      trialContentId: '99999999-9999-4999-8999-999999999999',
      title: 'Lộ trình API', description: '', goal: '', targetAudience: '', prerequisites: [], estimatedHours: null,
      stages: [{ id: 'stage-content', title: 'Nền tảng', entries: [{
        id: 'entry-content', kind: 'CONTENT', contentId: '11111111-1111-4111-8111-111111111111', context: 'Bài học.',
      }] }],
    })).toThrow(/TRIAL_CONTENT_NOT_IN_PATH/);
  });

  it('defaults an omitted trial to the first Content in stage and entry order', () => {
    const firstContentId = '11111111-1111-4111-8111-111111111111';
    const secondContentId = '22222222-2222-4222-8222-222222222222';
    const document = parseCreatorLearningPathDocument({
      schemaVersion: 2, pricingModel: 'PATH_FIXED', priceVnd: 90_000,
      title: 'Lộ trình API', description: '', goal: '', targetAudience: '', prerequisites: [], estimatedHours: null,
      stages: [
        { id: 'stage-empty', title: 'Mở đầu', entries: [] },
        { id: 'stage-content', title: 'Bài học', entries: [
          { id: 'entry-first', kind: 'CONTENT', contentId: firstContentId, context: 'Bắt đầu.' },
          { id: 'entry-second', kind: 'CONTENT', contentId: secondContentId, context: 'Tiếp tục.' },
        ] },
      ],
    });

    expect(resolveCreatorPathTrialContentId(document)).toBe(firstContentId);
    expect(resolveCreatorPathTrialContentId({ ...document, trialContentId: secondContentId })).toBe(secondContentId);
  });
});

import { describe, expect, it } from 'vitest';
import {
  CreatorContentContractError,
  CreatorContentPracticeSchema,
  parseCreatorContentDocument,
} from '../src/creator-content.js';

const validDocument = {
  title: 'HTTP trong thực tế',
  description: 'Tạo một API HTTP có thể kiểm tra được.',
  priceVnd: 0,
  attachments: [],
  lesson: {
    stableLessonKey: 'lesson:11111111-1111-4111-8111-111111111111',
    title: 'Gửi request và đọc response',
    format: 'ARTICLE',
    source: { kind: 'TEXT', body: 'HTTP truyền dữ liệu giữa client và server.' },
  },
  practice: [{
    key: 'inspect-response',
    title: 'Kiểm tra response',
    prompt: 'Gửi một request GET và ghi lại status code.',
    successCriteria: ['Ghi đúng status code', 'Nêu được ý nghĩa của status'],
    hint: 'Quan sát tab Network của trình duyệt.',
    solution: 'Status code nằm trong response headers.',
    starterMaterials: [],
    order: 0,
  }],
};

describe('Creator Content contract', () => {
  it('accepts one article lesson with ordered self-check practice', () => {
    expect(parseCreatorContentDocument(validDocument)).toEqual(validDocument);
  });

  it('exports shared practice validation and keeps historical starter materials optional', () => {
    const practice = validDocument.practice[0]!;
    const { starterMaterials: _legacyMaterials, ...legacyPractice } = practice;

    expect(CreatorContentPracticeSchema.parse(legacyPractice).starterMaterials).toEqual([]);
    expect(() => CreatorContentPracticeSchema.parse({ ...practice, title: '  ' })).toThrow();
    expect(() => CreatorContentPracticeSchema.parse({ ...practice, prompt: 'less' })).toThrow();
    for (const successCriteria of [[], ['  '], ['Code run'], ['X'], ['Code run\n\nOK'], practice.successCriteria]) {
      expect(CreatorContentPracticeSchema.parse({ ...practice, successCriteria }).successCriteria).toEqual(
        successCriteria.filter(value => value.trim()),
      );
    }
    expect(() => CreatorContentPracticeSchema.parse({ ...practice, successCriteria: ['x'.repeat(12_012)] })).toThrow();
    expect(() => CreatorContentPracticeSchema.parse({ ...practice, successCriteria: ['bad\u0000text'] })).toThrow();
  });

  it('accepts new Content documents without an individual price while preserving historical price data', () => {
    const { priceVnd: _legacyPrice, ...newDocument } = validDocument;

    expect(parseCreatorContentDocument(newDocument)).not.toHaveProperty('priceVnd');
    expect(parseCreatorContentDocument(validDocument).priceVnd).toBe(validDocument.priceVnd);
  });

  it('preserves line breaks and tabs in article text while rejecting other control characters', () => {
    const body = 'First paragraph.\r\n\tSecond paragraph.';
    expect(parseCreatorContentDocument({
      ...validDocument,
      lesson: { ...validDocument.lesson, source: { kind: 'TEXT', body } },
    }).lesson).toMatchObject({ source: { kind: 'TEXT', body } });
    expect(() => parseCreatorContentDocument({
      ...validDocument,
      lesson: { ...validDocument.lesson, source: { kind: 'TEXT', body: 'First\u0000Second' } },
    })).toThrow(/INVALID_CONTENT/);
  });

  it('accepts an uploaded video as the single primary lesson', () => {
    expect(parseCreatorContentDocument({
      ...validDocument,
      lesson: {
        stableLessonKey: 'http-video',
        title: 'HTTP requests',
        format: 'VIDEO',
        source: { kind: 'MEDIA', mediaAssetId: '11111111-1111-4111-8111-111111111111' },
      },
      practice: [],
    }).lesson.format).toBe('VIDEO');
  });

  it('accepts PDF as an article source and rejects an invalid media id', () => {
    const pdf = {
      ...validDocument,
      lesson: {
        ...validDocument.lesson,
        source: { kind: 'PDF', mediaAssetId: '11111111-1111-4111-8111-111111111111', filename: 'lesson.pdf' },
      },
    };
    expect(parseCreatorContentDocument(pdf).lesson.source.kind).toBe('PDF');
    expect(() => parseCreatorContentDocument({
      ...pdf,
      lesson: { ...pdf.lesson, source: { kind: 'PDF', mediaAssetId: 'not-a-uuid', filename: 'lesson.pdf' } },
    })).toThrow(CreatorContentContractError);
  });

  it('pins multiple private PDF attachments to either primary lesson format', () => {
    const attachments = [
      { title: 'Tài liệu kèm theo', filename: 'guide.pdf', mediaAssetId: '22222222-2222-4222-8222-222222222222' },
      { title: 'Bản tham khảo', filename: 'reference.pdf', mediaAssetId: '33333333-3333-4333-8333-333333333333' },
    ];
    expect(parseCreatorContentDocument({ ...validDocument, attachments }).attachments).toEqual(attachments);
    expect(parseCreatorContentDocument({
      ...validDocument,
      lesson: {
        stableLessonKey: 'http-video', title: 'HTTP requests', format: 'VIDEO',
        source: { kind: 'MEDIA', mediaAssetId: '11111111-1111-4111-8111-111111111111' },
      },
      attachments,
    }).attachments).toEqual(attachments);
    expect(() => parseCreatorContentDocument({
      ...validDocument,
      attachments: [attachments[0], { ...attachments[1], mediaAssetId: attachments[0]!.mediaAssetId }],
    })).toThrow(/DUPLICATE_ATTACHMENT_MEDIA/);
  });

  it('rejects multi-lesson content and duplicate practice keys', () => {
    expect(() => parseCreatorContentDocument({ ...validDocument, lessons: [validDocument.lesson] }))
      .toThrow(/UNKNOWN_FIELDS/);
    expect(() => parseCreatorContentDocument({
      ...validDocument,
      practice: [validDocument.practice[0], { ...validDocument.practice[0], order: 1 }],
    })).toThrow(/DUPLICATE_PRACTICE_KEY/);
  });

  it('rejects invalid pricing and unsafe control characters', () => {
    expect(() => parseCreatorContentDocument({ ...validDocument, priceVnd: 10.5 })).toThrow(/INVALID_PRICE/);
    expect(() => parseCreatorContentDocument({ ...validDocument, title: 'HTTP\u0000' })).toThrow(/INVALID_TEXT/);
  });
});

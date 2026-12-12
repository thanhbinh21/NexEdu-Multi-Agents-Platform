import { describe, expect, it } from 'vitest';
import { extractCreatorPathDescriptionPoints } from './creator-path-description';

describe('published Creator Path description overview', () => {
  it('extracts existing list and paragraph ideas without rewriting source text', () => {
    const description = '- Hiểu cấu trúc HTTP.\n- Thiết kế API an toàn.\n\nKiểm thử quyền truy cập.';
    expect(extractCreatorPathDescriptionPoints(description)).toEqual(['Hiểu cấu trúc HTTP.', 'Thiết kế API an toàn.', 'Kiểm thử quyền truy cập.']);
    expect(description).toContain('- Hiểu cấu trúc HTTP.');
  });
  it('splits prose into complete sentences, deduplicates, and updates from the current description', () => {
    expect(extractCreatorPathDescriptionPoints('Học JavaScript. Thiết kế API! Kiểm thử? Học JavaScript.')).toEqual(['Học JavaScript.', 'Thiết kế API!', 'Kiểm thử?']);
    expect(extractCreatorPathDescriptionPoints('Nội dung đã xuất bản lại.')).toEqual(['Nội dung đã xuất bản lại.']);
  });
  it('preserves decimal numbers, URLs and the complete text of a long idea', () => {
    const idea = 'Học Node.js 22 và HTTP/1.1 tại https://nodejs.org/en để xây dựng ứng dụng.';
    expect(extractCreatorPathDescriptionPoints(idea)).toEqual([idea]);
    expect(extractCreatorPathDescriptionPoints('')).toEqual([]);
    expect(extractCreatorPathDescriptionPoints(Array.from({ length: 8 }, (_, i) => `Ý ${i + 1}.`).join('\n'))).toHaveLength(6);
  });
});

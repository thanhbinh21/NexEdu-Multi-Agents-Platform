import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { CreatorContentPractice } from '@lms/types';
import {
  CreatorContentPractices,
  creatorPracticeMatchesSnapshot,
  reindexCreatorContentPractices,
  splitPracticeCriteria,
  validateCreatorContentPractice,
} from './creator-content-practices';

function practice(overrides: Partial<CreatorContentPractice> = {}): CreatorContentPractice {
  return {
    key: 'practice:one', title: 'Bài tập một', prompt: 'Thực hiện yêu cầu', successCriteria: ['Có kết quả'],
    starterMaterials: [], order: 0, ...overrides,
  };
}

describe('Creator Content practices editor', () => {
  it('rejects incomplete required fields and malformed criteria before save', () => {
    const errors = validateCreatorContentPractice(practice({ title: '  ', prompt: ' ngắn ', successCriteria: ['  '] }));

    expect(errors.title).toBeDefined();
    expect(errors.prompt).toBeDefined();
    expect(errors.successCriteria).toBeDefined();
  });

  it('enforces field limits and at least one valid success criterion', () => {
    const errors = validateCreatorContentPractice(practice({
      title: 'x'.repeat(201), prompt: 'x'.repeat(10_001), successCriteria: Array(13).fill('x'.repeat(1_001)),
    }));

    expect(errors.title).toBeDefined();
    expect(errors.prompt).toBeDefined();
    expect(errors.successCriteria).toBeDefined();
  });

  it('reindexes remaining practices after a deletion without dropping legacy starter materials', () => {
    const first = practice({ key: 'practice:first', order: 0 });
    const third = practice({ key: 'practice:third', order: 2, starterMaterials: [{ title: 'Mẫu cũ.pdf', mediaAssetId: '00000000-0000-4000-8000-000000000001' }] });

    const next = reindexCreatorContentPractices([first, third]);

    expect(next.map(item => item.order)).toEqual([0, 1]);
    expect(next[1].starterMaterials).toEqual(third.starterMaterials);
  });

  it('preserves a trailing newline so a second criterion can be typed', () => {
    expect(splitPracticeCriteria('Có response hợp lệ\n')).toEqual(['Có response hợp lệ', '']);
  });

  it('renders saved practices collapsed with confirmation and new practices expanded, without starter-material controls', () => {
    const saved = practice();
    const draft = practice({ key: 'practice:two', title: '', order: 1 });
    const html = renderToStaticMarkup(
      <CreatorContentPractices
        practices={[saved, draft]}
        savedPractices={[saved]}
        onChange={() => undefined}
        onSave={async () => true}
      />,
    );

    expect(html).toContain('Bài thực hành 1');
    expect(html).toContain('Bài thực hành 2');
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain('aria-expanded="true"');
    expect(html).toContain('Đã lưu');
    expect(html).not.toContain('Tài liệu khởi đầu');
    expect(html).not.toContain('Mẫu cũ.pdf');
  });

  it('compares the canonical saved content while treating reordered or trimmed text as unchanged', () => {
    const saved = practice();

    expect(creatorPracticeMatchesSnapshot(saved, saved)).toBe(true);
    expect(creatorPracticeMatchesSnapshot({ ...saved, title: `${saved.title} `, order: 1 }, saved)).toBe(true);
    expect(creatorPracticeMatchesSnapshot({ ...saved, prompt: 'Nội dung mới' }, saved)).toBe(false);
  });
});

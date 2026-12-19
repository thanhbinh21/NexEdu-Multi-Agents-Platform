import { describe, expect, it } from 'vitest';
import { attachCreatorContent, createCreatorPathDocument } from './creator-learning-path-assembly';

const content = { id: 'content-1', title: 'HTTP an toàn' };

describe('Creator Path Content assembly', () => {
  it('starts a private draft with the selected Content exactly once', () => {
    const document = createCreatorPathDocument(content, () => 'stable-id');

    expect(document.title).toBe('Lộ trình · HTTP an toàn');
    expect(document.stages[0].entries).toEqual([
      { id: 'stable-id-entry', kind: 'CONTENT', contentId: content.id, context: 'Bắt đầu với nội dung này.' },
    ]);
  });

  it('attaches once to the first stage and leaves an existing selection unchanged', () => {
    const document = createCreatorPathDocument(content, () => 'initial');
    const attached = attachCreatorContent(document, { id: 'content-2', title: 'HTTP nâng cao' }, () => 'next');

    expect(attached.stages[0].entries.map((entry) => entry.kind === 'CONTENT' && entry.contentId)).toEqual(['content-1', 'content-2']);
    expect(attachCreatorContent(attached, { id: 'content-2', title: 'HTTP nâng cao' })).toBe(attached);
  });
});

import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { CompanionPracticeCard } from './companion-practice-card';
import type { CompanionPracticeView } from '@lms/types';

const practice = {
  label: 'Luyện tập AI — không phải đánh giá chính thức',
  requestedCount: 1,
  actualCount: 1,
  questions: [{
    id: '00000000-0000-4000-8000-000000000001', kind: 'MCQ', prompt: 'What does SQL stand for?',
    options: [
      { id: '00000000-0000-4000-8000-000000000002', text: 'Structured Query Language' },
      { id: '00000000-0000-4000-8000-000000000003', text: 'Simple Query Language' },
      { id: '00000000-0000-4000-8000-000000000004', text: 'System Query Language' },
      { id: '00000000-0000-4000-8000-000000000005', text: 'Standard Query Language' },
    ],
    revealedStage: 'QUESTION', citationRefs: [],
  }],
} satisfies CompanionPracticeView;

describe('CompanionPracticeCard SAFE-OFF', () => {
  it('keeps historical practice readable while disabling practice interactions', () => {
    const onReveal = vi.fn();
    const html = renderToStaticMarkup(<CompanionPracticeCard practice={practice} busy={false} interactive={false} onReveal={onReveal} />);

    expect(html).toContain('What does SQL stand for?');
    expect(html).not.toContain('type="radio"');
    expect(html).not.toContain('type="button"');
  });
});

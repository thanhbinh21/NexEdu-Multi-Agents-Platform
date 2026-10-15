import { expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { HomeLearningCta } from './home-learning-cta';

vi.mock('@/lib/redux/hooks', () => ({
  useAppSelector: (selector: (state: unknown) => unknown) => selector({ auth: { isAuthenticated: true, user: { role: 'STUDENT' } } }),
}));

it('keeps the server CTA stable until hydration even when the client store already has a learner', () => {
  const html = renderToStaticMarkup(<HomeLearningCta />);
  expect(html).toContain('Khám phá kiến thức nền');
  expect(html).not.toContain('Tiếp tục học');
  expect(html).toContain('href="/roadmaps"');
});

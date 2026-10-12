import { beforeEach, describe, expect, it, vi } from 'vitest';

const { redirect } = vi.hoisted(() => ({ redirect: vi.fn() }));
vi.mock('next/navigation', () => ({ redirect }));

import SearchPage from './page';

describe('legacy search handoff', () => {
  beforeEach(() => vi.clearAllMocks());

  it('hands the bounded query to canonical Roadmap discovery and drops legacy facets', async () => {
    await SearchPage({
      searchParams: Promise.resolve({ q: '  Java / Spring  ', kind: 'UNIT', technology: 'Java', page: '4' }),
    });

    expect(redirect).toHaveBeenCalledWith('/roadmaps?q=Java+%2F+Spring');
  });

  it('ignores array queries and routes to discovery without a query', async () => {
    await SearchPage({ searchParams: Promise.resolve({ q: ['SQL', 'Java'], mode: 'INTERVIEW' }) });

    expect(redirect).toHaveBeenCalledWith('/roadmaps');
  });

  it('bounds legacy query length before redirecting', async () => {
    await SearchPage({ searchParams: Promise.resolve({ q: 'x'.repeat(200) }) });

    expect(redirect).toHaveBeenCalledWith(`/roadmaps?q=${'x'.repeat(160)}`);
  });
});

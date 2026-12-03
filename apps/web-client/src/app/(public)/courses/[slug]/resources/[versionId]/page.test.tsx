import { beforeEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ redirect: vi.fn(), callApi: vi.fn() }));
vi.mock('next/navigation', () => ({ redirect: mocks.redirect }));
vi.mock('@/lib/server/api-client', () => ({ callApi: mocks.callApi }));
import RetiredResourcePage from './page';

describe('retired public Course resource preview', () => {
  beforeEach(() => vi.clearAllMocks());
  it('does not expose a separate Course preview route', async () => {
    await RetiredResourcePage({ searchParams: Promise.resolve({}) });
    expect(mocks.redirect).toHaveBeenCalledWith('/creator-paths');
    expect(mocks.callApi).not.toHaveBeenCalled();
  });
  it('returns a former preview link to its Creator Path', async () => {
    await RetiredResourcePage({ searchParams: Promise.resolve({ returnTo: '/creator-paths/preserved-path' }) });
    expect(mocks.redirect).toHaveBeenCalledWith('/creator-paths/preserved-path');
  });
});

import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CreatorLearningPathPublicDto } from '@lms/types';

const mocks = vi.hoisted(() => ({
  listPublicCreatorLearningPathsAction: vi.fn(),
  discoveryLayout: vi.fn(),
}));

vi.mock('@/app/actions/creator-learning-path', () => ({
  listPublicCreatorLearningPathsAction: mocks.listPublicCreatorLearningPathsAction,
}));

vi.mock('@/components/discovery/DiscoveryLayout', () => ({
  DiscoveryLayout: (props: { paths: CreatorLearningPathPublicDto[] | null; creatorScoped?: boolean }) => {
    mocks.discoveryLayout(props);
    return <div data-testid="creator-paths-discovery" />;
  },
}));

vi.mock('@/components/shared/public-page', () => ({
  PublicPageShell: ({ children, mainClassName }: { children: React.ReactNode; mainClassName?: string }) => (
    <main className={mainClassName}>{children}</main>
  ),
}));

import CreatorLearningPathCatalogPage from './page';

const legacyPath = { id: 'path-v1', schemaVersion: 1 } as unknown as CreatorLearningPathPublicDto;
const publishedPath = { id: 'path-v2', schemaVersion: 2 } as unknown as CreatorLearningPathPublicDto;

describe('Creator Path catalog page', () => {
  beforeEach(() => vi.clearAllMocks());

  it('forwards search and Creator filters and shows only schema version 2 paths', async () => {
    mocks.listPublicCreatorLearningPathsAction.mockResolvedValue({
      success: true,
      data: [legacyPath, publishedPath],
    });

    const page = await CreatorLearningPathCatalogPage({
      searchParams: Promise.resolve({ q: 'TypeScript', creatorId: 'creator-1' }),
    });
    const html = renderToStaticMarkup(page);

    expect(mocks.listPublicCreatorLearningPathsAction).toHaveBeenCalledWith({
      q: 'TypeScript',
      creatorId: 'creator-1',
      limit: 100,
    });
    expect(mocks.discoveryLayout).toHaveBeenCalledWith({ paths: [publishedPath], creatorScoped: true });
    expect(html).toContain('<main class="space-y-6 py-6 md:py-10"><div data-testid="creator-paths-discovery"></div></main>');
  });

  it('passes a null path list to the discovery layout when discovery fails', async () => {
    mocks.listPublicCreatorLearningPathsAction.mockResolvedValue({ success: false });

    const page = await CreatorLearningPathCatalogPage({ searchParams: Promise.resolve({}) });
    renderToStaticMarkup(page);

    expect(mocks.discoveryLayout).toHaveBeenCalledWith({ paths: null, creatorScoped: false });
  });
});

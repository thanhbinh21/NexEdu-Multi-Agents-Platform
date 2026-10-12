import { beforeEach, describe, expect, it, vi } from 'vitest';

const { redirect } = vi.hoisted(() => ({ redirect: vi.fn() }));
vi.mock('next/navigation', () => ({ redirect }));

import MyLearningPathsPage from './page';

describe('legacy learner paths route', () => {
  beforeEach(() => vi.clearAllMocks());

  it('keeps catalog context and safe return intent on the retained history route', async () => {
    await MyLearningPathsPage({ searchParams: Promise.resolve({
      mode: 'KNOWLEDGE', topic: 'java', role: 'frontend', focus: 'React basics',
      catalogVersion: '3', focusModuleKey: 'react.basics', returnTo: '/roadmaps/java',
    }) });

    expect(redirect).toHaveBeenCalledWith(
      '/learning-packs?mode=KNOWLEDGE&topic=java&role=frontend&focus=React+basics&catalogVersion=3&focusModuleKey=react.basics&returnTo=%2Froadmaps%2Fjava',
    );
  });

  it('drops unsafe return intent while preserving supported catalog filters', async () => {
    await MyLearningPathsPage({ searchParams: Promise.resolve({
      mode: 'INTERVIEW', topic: 'java', focusModuleKey: 'java.collections', returnTo: '//evil.example/path',
    }) });

    expect(redirect).toHaveBeenCalledWith('/learning-packs?mode=INTERVIEW&topic=java&focusModuleKey=java.collections');
  });
});

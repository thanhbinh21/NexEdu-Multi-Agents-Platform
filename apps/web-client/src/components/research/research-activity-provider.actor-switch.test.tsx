import { describe, expect, it, vi } from 'vitest';

vi.mock('react', async (importOriginal) => {
  const react = await importOriginal<typeof import('react')>();
  return {
    ...react,
    useCallback: (callback: unknown) => callback,
    useEffect: () => undefined,
    useMemo: (factory: () => unknown) => factory(),
    useRef: (current: unknown) => ({ current }),
    useState: (initial: unknown) => [typeof initial === 'function' ? (initial as () => unknown)() : initial, () => undefined],
  };
});

vi.mock('@/hooks/use-hydrated', () => ({ useHydrated: () => true }));
vi.mock('@/lib/redux/hooks', () => ({ useAppSelector: () => ({ id: 'admin-1', role: 'ADMIN' }) }));
vi.mock('next/navigation', () => ({ usePathname: () => '/admin/ai', useRouter: () => ({ push: vi.fn() }) }));

import { ResearchActivityProvider, isResearchSuppressedRoute } from './research-activity-provider';
import { isIndicatorRouteHidden } from './floating-research-indicator';

describe('ResearchActivityProvider actor cache isolation', () => {
  it('uses a new cache key immediately when switching from actor A to actor B', () => {
    const actorA = ResearchActivityProvider({ children: null, overrideActorId: 'actor-a' });
    const actorB = ResearchActivityProvider({ children: null, overrideActorId: 'actor-b' });

    expect(actorA.type).toBe(actorB.type);
    expect(actorA.key).toBe('actor-a');
    expect(actorB.key).toBe('actor-b');
  });

  it('LNK-01: suppresses research polling and floating indicator on /admin routes', () => {
    expect(isResearchSuppressedRoute('/admin')).toBe(true);
    expect(isResearchSuppressedRoute('/admin/ai')).toBe(true);
    expect(isResearchSuppressedRoute('/research')).toBe(false);
    expect(isIndicatorRouteHidden('/admin')).toBe(true);
    expect(isIndicatorRouteHidden('/admin/work')).toBe(true);
    const adminNode = ResearchActivityProvider({ children: null });
    expect(adminNode.key).toBe('');
  });
});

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
vi.mock('@/lib/redux/hooks', () => ({ useAppSelector: () => null }));

import { ResearchActivityProvider } from './research-activity-provider';

describe('ResearchActivityProvider actor cache isolation', () => {
  it('uses a new cache key immediately when switching from actor A to actor B', () => {
    const actorA = ResearchActivityProvider({ children: null, overrideActorId: 'actor-a' });
    const actorB = ResearchActivityProvider({ children: null, overrideActorId: 'actor-b' });

    expect(actorA.type).toBe(actorB.type);
    expect(actorA.key).toBe('actor-a');
    expect(actorB.key).toBe('actor-b');
  });
});

import { describe, expect, it } from 'vitest';
import { catalogContainsPinnedPack, catalogPathHref, catalogUnitHref, learningPathCoverageLabel, matchesCatalogPlanContext } from './learning-path-catalog-ui';
import { buildLearningUnitHref } from './goal-journey';
import { normalizeReturnIntent } from '../return-intent';
import type { LearningPathCatalogDto } from '@lms/types';

describe('Learning Path catalog navigation and coverage', () => {
  it('pins a goal plan only when the catalog and complete selection context match', () => {
    const expected = { catalogKey: 'java-backend', catalogVersion: 3, catalogVersionId: 'catalog-v3', mode: 'INTERVIEW' as const, roleKey: 'java-backend', focus: 'system-design' };
    expect(matchesCatalogPlanContext({ ...expected, topicKey: undefined }, expected)).toBe(true);
    for (const mismatch of [
      { ...expected, catalogKey: 'web-frontend' },
      { ...expected, catalogVersion: 2 },
      { ...expected, catalogVersionId: 'catalog-v2' },
      { ...expected, mode: 'KNOWLEDGE' as const },
      { ...expected, roleKey: 'web-frontend' },
      { ...expected, focus: 'api-design' },
      { ...expected, focusModuleKey: 'java-basics' },
    ]) expect(matchesCatalogPlanContext(mismatch, expected)).toBe(false);
    expect(matchesCatalogPlanContext(null, expected)).toBe(false);
  });

  it('projects membership only for an exact saved pack version, including modules with several packs', () => {
    const path = { version: { sections: [{ modules: [{ references: [{ packVersionId: 'web-v6' }, { packVersionId: 'java-v1' }] }] }] } } as LearningPathCatalogDto;
    expect(catalogContainsPinnedPack(path, 'java-v1')).toBe(true);
    expect(catalogContainsPinnedPack(path, 'web-v6')).toBe(true);
    expect(catalogContainsPinnedPack(path, 'web-v5')).toBe(false);
    expect(catalogContainsPinnedPack(path, null)).toBe(false);
  });
  it('keeps catalog versions separate from legacy pack versions and preserves return intent', () => {
    const href = catalogPathHref('java-backend', 3, '/search?q=java');
    const url = new URL(href, 'https://nexedu.test');

    expect(url.pathname).toBe('/learning-packs/java-backend');
    expect(url.searchParams.get('catalogVersion')).toBe('3');
    expect(url.searchParams.get('versionId')).toBeNull();
    expect(url.searchParams.get('returnTo')).toBe('/search?q=java');
  });

  it('returns from a Unit to the exact catalog version that launched it', () => {
    const href = catalogUnitHref('123e4567-e89b-12d3-a456-426614174000', '/learning-packs/java-backend?catalogVersion=3');
    const url = new URL(href, 'https://nexedu.test');

    expect(url.pathname).toBe('/learn/unit/123e4567-e89b-12d3-a456-426614174000');
    expect(url.searchParams.get('returnTo')).toBe('/learning-packs/java-backend?catalogVersion=3');
  });

  it('keeps the selected catalog context and matching goal plan on the Unit link', () => {
    const detail = catalogPathHref('java-backend', 3, '/learning-packs?mode=INTERVIEW&role=java-backend&focus=%C3%94n%20API%2FAuth%20v%C3%A0%20retry', {
      mode: 'INTERVIEW', roleKey: 'java-backend', focus: 'Ôn API/Auth và retry',
    });
    const url = new URL(buildLearningUnitHref('unit-1', detail, 'goal-plan-1'), 'https://nexedu.test');
    const returnTo = new URL(url.searchParams.get('returnTo')!, 'https://nexedu.test');

    expect(url.searchParams.get('goalPlanId')).toBe('goal-plan-1');
    expect(returnTo.pathname).toBe('/learning-packs/java-backend');
    expect(returnTo.searchParams.get('catalogVersion')).toBe('3');
    expect(returnTo.searchParams.get('mode')).toBe('INTERVIEW');
    expect(returnTo.searchParams.get('role')).toBe('java-backend');
    expect(returnTo.searchParams.get('focus')).toBe('Ôn API/Auth và retry');
    expect(returnTo.searchParams.get('returnTo')).toBe('/learning-packs?mode=INTERVIEW&role=java-backend&focus=%C3%94n%20API%2FAuth%20v%C3%A0%20retry');
  });

  it('preserves an exact selected focus module through catalog deep links and return intent', () => {
    const detail = catalogPathHref('java-backend', 3, '/learning-packs?mode=INTERVIEW&role=java-backend', {
      mode: 'INTERVIEW', roleKey: 'java-backend', focus: 'API reliability', focusModuleKey: 'idempotent-reconciliation',
    });
    const url = new URL(detail, 'https://nexedu.test');
    const nestedReturn = url.searchParams.get('returnTo');

    expect(url.searchParams.get('focusModuleKey')).toBe('idempotent-reconciliation');
    expect(normalizeReturnIntent(detail)).toBe(detail);
    expect(nestedReturn).toBe('/learning-packs?mode=INTERVIEW&role=java-backend');
  });

  it('carries the personal-path revision to Unit practice links', () => {
    const url = new URL(buildLearningUnitHref('unit-1', '/dashboard?resume=goal', 'plan-1', 4), 'https://nexedu.test');

    expect(url.searchParams.get('goalPlanId')).toBe('plan-1');
    expect(url.searchParams.get('personalPathRevision')).toBe('4');
  });

  it('uses scope-qualified coverage copy', () => {
    expect(learningPathCoverageLabel('SUPPORTED_LIVE', 1, 1)).toContain('NEXEDU');
    expect(learningPathCoverageLabel('SUPPORTED_LIVE', 1, 1)).toContain('1/1');
    expect(learningPathCoverageLabel('PARTIAL', 2, 6)).toContain('2/6');
    expect(learningPathCoverageLabel('EXPLORATION', 0, 4)).toContain('khám phá');
    expect(learningPathCoverageLabel('PLANNED', 0, 0)).toContain('chưa có phần học');
  });
});

import { describe, expect, it, vi } from 'vitest';
import { PublicDiscoveryV2Service } from '../../src/modules/discovery/application/public-discovery-v2.service.js';

describe('catalog discovery contract', () => {
  const legacyResult = { items: [{ kind: 'COURSE', id: 'course', versionId: 'c1', title: 'Java Collections', href: '/courses/java', snippet: 'Java', score: 10 }], hasMore: false, coverage: { unavailableKinds: [], byKind: {} } };
  const catalogPath = (key: string, status: string, selection?: { mode: 'KNOWLEDGE' | 'INTERVIEW'; topicKey?: string; roleKey?: string }) => ({ key, version: { id: `${key}-v1`, version: 1, title: 'Java Foundations', titleVi: null, description: 'Java Core exploration', aliases: ['java'], technologyKeys: ['java'], prerequisites: [], outcomes: ['Collections'], selection, coverage: { status, note: 'Exploration only' }, sections: [{ modules: [{ key: 'java-fundamentals', title: 'Java fundamentals', references: [{ packVersionId: 'pack-v1', unitId: 'unit', unitTitle: 'Java fundamentals' }] }] }] } });

  it('prioritizes usable paths and excludes planned outlines without altering the legacy envelope', async () => {
    const legacy = { search: vi.fn().mockResolvedValue(legacyResult) };
    const service = new PublicDiscoveryV2Service(legacy as any, { list: vi.fn().mockResolvedValue([catalogPath('usable', 'EXPLORATION'), catalogPath('planned', 'PLANNED')]) } as any, { technologyOpportunity: { findMany: vi.fn().mockResolvedValue([]) } } as any);
    const result = await service.search({ query: 'tôi muốn phỏng vấn Java', page: 1, limit: 20 });
    expect(result.items.map(item => item.id)).toEqual(['usable', 'course']);
    expect(result.items[0].href).toContain('catalogVersion=1');
    expect(result.sourceVersion).toBe('course-public-discovery.catalog.v2');
  });

  it('retains healthy results when the catalog owner projection fails', async () => {
    const service = new PublicDiscoveryV2Service({ search: vi.fn().mockResolvedValue(legacyResult) } as any, { list: vi.fn().mockRejectedValue(new Error('offline')) } as any, { technologyOpportunity: { findMany: vi.fn().mockResolvedValue([]) } } as any);
    const result = await service.search({ query: '', page: 1, limit: 20 });
    expect(result.items.map(item => item.id)).toEqual(['course']);
    expect(result.unavailableKinds).toEqual(['PATH']);
  });

  it('filters catalog paths by validated selection metadata before pagination', async () => {
    const legacy = { search: vi.fn().mockResolvedValue({ ...legacyResult, items: [] }) };
    const service = new PublicDiscoveryV2Service(legacy as any, { list: vi.fn().mockResolvedValue([
      catalogPath('java-backend', 'EXPLORATION', { mode: 'INTERVIEW', roleKey: 'java-backend' }),
      catalogPath('java-knowledge', 'EXPLORATION', { mode: 'KNOWLEDGE', topicKey: 'java' }),
      catalogPath('frontend-interview', 'EXPLORATION', { mode: 'INTERVIEW', roleKey: 'frontend' }),
    ]) } as any, { technologyOpportunity: { findMany: vi.fn().mockResolvedValue([]) } } as any);

    const result = await service.search({ query: '', kind: 'PATH', mode: 'INTERVIEW', roleKey: 'java-backend', page: 1, limit: 1 });

    expect(result.total).toBe(1);
    expect(result.items.map(item => [item.id, item.versionId])).toEqual([['java-backend', 'java-backend-v1']]);
  });

  it('applies selection filters to legacy unit hits through exact catalog references', async () => {
    const legacy = { search: vi.fn().mockResolvedValue({ ...legacyResult, items: [
      { kind: 'UNIT', id: 'unit', versionId: 'pack-v1', title: 'Java fundamentals', href: '/learn/unit/unit', snippet: 'Java', score: 0 },
      { kind: 'UNIT', id: 'other-unit', versionId: 'pack-v1', title: 'Java interview', href: '/learn/unit/other-unit', snippet: 'Java', score: 0 },
    ] }) };
    const list = vi.fn().mockResolvedValue([
      catalogPath('java-backend', 'EXPLORATION', { mode: 'INTERVIEW', roleKey: 'java-backend' }),
      catalogPath('java-knowledge', 'EXPLORATION', { mode: 'KNOWLEDGE', topicKey: 'java' }),
    ]);
    const service = new PublicDiscoveryV2Service(legacy as any, { list } as any, { technologyOpportunity: { findMany: vi.fn().mockResolvedValue([]) } } as any);

    const result = await service.search({ query: '', kind: 'UNIT', mode: 'INTERVIEW', roleKey: 'java-backend', page: 1, limit: 20 });

    expect(list).toHaveBeenCalledOnce();
    expect(result.items.map(item => item.id)).toEqual(['unit']);
  });

  it('keeps exact catalog selection context in path result links', async () => {
    const service = new PublicDiscoveryV2Service({ search: vi.fn().mockResolvedValue({ ...legacyResult, items: [] }) } as any, { list: vi.fn().mockResolvedValue([
      catalogPath('java-backend', 'EXPLORATION', { mode: 'INTERVIEW', roleKey: 'java-backend' }),
    ]) } as any, { technologyOpportunity: { findMany: vi.fn().mockResolvedValue([]) } } as any);

    const result = await service.search({ query: '', kind: 'PATH', page: 1, limit: 20 });
    const href = new URL(result.items[0].href, 'https://nexedu.test');

    expect(href.searchParams.get('catalogVersion')).toBe('1');
    expect(href.searchParams.get('mode')).toBe('INTERVIEW');
    expect(href.searchParams.get('role')).toBe('java-backend');
    expect(href.searchParams.get('roleKey')).toBeNull();
  });

  it('keeps exact legacy module versions and ranks learning content before Creator content', async () => {
    const legacy = { search: vi.fn().mockResolvedValue({ ...legacyResult, items: [
      { kind: 'UNIT', id: 'unit', versionId: 'pack-v1', title: 'Java fundamentals', href: '/learn/unit/unit', snippet: 'Java', score: 0 },
      { kind: 'UNIT', id: 'unit', versionId: 'pack-v0', title: 'Java fundamentals', href: '/learn/unit/unit', snippet: 'Java', score: 0 },
      { kind: 'COURSE', id: 'course', versionId: 'course-v1', title: 'Java course', href: '/courses/java', snippet: 'Java', score: 0 },
      { kind: 'CREATOR', id: 'creator', versionId: null, title: 'Java Creator', href: '/instructors/java', snippet: 'Java', score: 0 },
    ] }) };
    const service = new PublicDiscoveryV2Service(legacy as any, { list: vi.fn().mockResolvedValue([catalogPath('java-path', 'EXPLORATION', { mode: 'KNOWLEDGE', topicKey: 'java' })]) } as any, { technologyOpportunity: { findMany: vi.fn().mockResolvedValue([]) } } as any);

    const result = await service.search({ query: '', page: 1, limit: 20 });

    expect(result.total).toBe(4);
    expect(result.items.map(item => `${item.kind}:${item.versionId ?? item.id}`)).toEqual([
      'PATH:java-path-v1', 'UNIT:pack-v0', 'COURSE:course-v1', 'CREATOR:creator',
    ]);
  });

  it('applies the bounded feed policy to discovery instead of displaying a vendor archive', async () => {
    const now = Date.now();
    const rows = Array.from({ length: 12 }, (_, index) => ({ id: `news-${index}`, slug: `news-${index}`, title: `Java update ${index}`, summary: 'Release notes', itemType: 'ARTICLE', vendor: 'same-vendor', technologyKeys: ['java'], publishedAt: new Date(now - index * 1000) }));
    rows.push({ ...rows[0], id: 'old', slug: 'old', publishedAt: new Date(now - 40 * 86_400_000) });
    const findMany = vi.fn().mockResolvedValueOnce(rows).mockResolvedValueOnce([]);
    const service = new PublicDiscoveryV2Service({} as any, {} as any, { technologyOpportunity: { findMany } } as any);
    const result = await service.search({ query: '', kind: 'TECHNOLOGY', page: 1, limit: 20 });
    expect(result.items).toHaveLength(3);
    expect(result.items.some(item => item.id === 'old')).toBe(false);
    expect(findMany.mock.calls[0][0].take).toBe(240);
    expect(findMany.mock.calls[1][0].take).toBe(60);
    expect(findMany.mock.calls[1][0].orderBy[0]).toEqual({ lastSeenAt: 'desc' });
  });

  it('matches relevant recent items before the public top-ten cap and preserves topic aliases', async () => {
    const now = Date.now();
    const rows = Array.from({ length: 12 }, (_, index) => ({ id: `news-${index}`, slug: `news-${index}`, title: index === 11 ? 'Java concurrency release' : `Other release ${index}`, summary: 'Release notes', itemType: 'ARTICLE', vendor: `vendor-${index}`, technologyKeys: ['java'], publishedAt: new Date(now - index * 1000) }));
    const service = new PublicDiscoveryV2Service({} as any, {} as any, { technologyOpportunity: { findMany: vi.fn().mockResolvedValueOnce(rows).mockResolvedValueOnce([]) } } as any);
    const result = await service.search({ query: 'concurrency', technology: 'backend', kind: 'TECHNOLOGY', page: 1, limit: 20 });
    expect(result.items.map(item => item.id)).toEqual(['news-11']);
  });
});

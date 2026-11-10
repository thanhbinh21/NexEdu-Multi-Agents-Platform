import { Injectable } from '@nestjs/common';
import type { PublicDiscoveryV2Kind, PublicDiscoveryV2Page } from '@lms/types';
import { LearningPathCatalogService } from '../../legacy-compat/learning-path-catalog/learning-path-catalog.service.js';
import { PrismaService } from '../../../infrastructure/database/prisma.service.js';
import { selectPublicFeed } from '../../technology/feed-policy.js';
import { PublicDiscoveryService } from './public-discovery.service.js';
import { normalizeDiscoveryText, rankPublicDiscoveryRecords, type PublicDiscoverySearchRecord } from '../domain/public-discovery.query.js';

@Injectable()
export class PublicDiscoveryV2Service {
  constructor(private readonly legacy: PublicDiscoveryService, private readonly catalog: LearningPathCatalogService, private readonly prisma: PrismaService) {}

  async search(input: { query: string; kind?: PublicDiscoveryV2Kind; mode?: 'KNOWLEDGE' | 'INTERVIEW'; topicKey?: string; roleKey?: string; technology?: string; level?: 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED'; price?: 'FREE' | 'PAID'; availability?: 'SUPPORTED' | 'EXPLORATION'; prerequisite?: string; page: number; limit: number; traceId?: string }): Promise<PublicDiscoveryV2Page> {
    const requested = (kind: PublicDiscoveryV2Kind) => !input.kind || input.kind === kind;
    const taxonomyFilter = Boolean(input.mode || input.topicKey || input.roleKey);
    const includePathHits = requested('PATH');
    const legacyKind = input.kind && !['PATH', 'TECHNOLOGY'].includes(input.kind) ? input.kind as 'COURSE' | 'PACK' | 'UNIT' | 'CREATOR' : undefined;
    const [paths, legacy, news] = await Promise.allSettled([
      includePathHits || taxonomyFilter ? this.catalog.list(input.traceId) : Promise.resolve([]),
      !input.kind || legacyKind ? this.legacy.search({ query: input.query, kind: legacyKind, page: 1, limit: 500, traceId: input.traceId }) : Promise.resolve(null),
      requested('TECHNOLOGY') ? Promise.all([
        this.prisma.technologyOpportunity.findMany({ where: { status: 'PUBLISHED', isHidden: false, itemType: { notIn: ['REPOSITORY', 'TOOL'] }, publishedAt: { gte: new Date(Date.now() - 7 * 86_400_000), lte: new Date() } }, orderBy: [{ publishedAt: 'desc' }, { id: 'asc' }], take: 240 }),
        this.prisma.technologyOpportunity.findMany({ where: { status: 'PUBLISHED', isHidden: false, itemType: { in: ['REPOSITORY', 'TOOL'] }, lastSeenAt: { gte: new Date(Date.now() - 14 * 86_400_000), lte: new Date() } }, orderBy: [{ lastSeenAt: 'desc' }, { id: 'asc' }], take: 60 }),
      ]).then(rows => rows.flat()) : Promise.resolve([]),
    ]);
    const unavailableKinds: PublicDiscoveryV2Kind[] = [];
    if (paths.status === 'rejected') unavailableKinds.push('PATH');
    if (news.status === 'rejected') unavailableKinds.push('TECHNOLOGY');
    if (legacy.status === 'rejected') unavailableKinds.push(...(legacyKind ? [legacyKind] : ['COURSE', 'PACK', 'UNIT', 'CREATOR'] as const));
    const records: PublicDiscoverySearchRecord[] = [];
    const pathUnitReferences = new Set<string>();
    const pathPackVersions = new Set<string>();
    const sameTaxonomyKey = (left: string | undefined, right: string | undefined) => Boolean(left && right && left.trim().toLocaleLowerCase('en-US') === right.trim().toLocaleLowerCase('en-US'));
    if (paths.status === 'fulfilled') for (const path of paths.value) {
      const version = path.version;
      if (version.coverage.status === 'PLANNED' || !version.sections.some(section => section.modules.some(module => module.references.length))) continue;
      const selection = version.selection;
      const mode = selection?.mode ?? 'KNOWLEDGE';
      if (input.mode && mode !== input.mode) continue;
      if (input.topicKey && !sameTaxonomyKey(selection?.topicKey, input.topicKey)) continue;
      if (input.roleKey && !sameTaxonomyKey(selection?.roleKey, input.roleKey)) continue;
      if (input.availability === 'SUPPORTED' && !['SUPPORTED_LIVE', 'PARTIAL'].includes(version.coverage.status)) continue;
      if (input.availability === 'EXPLORATION' && version.coverage.status !== 'EXPLORATION') continue;
      if (input.prerequisite && !version.prerequisites.some(key => normalizeDiscoveryText(key).includes(normalizeDiscoveryText(input.prerequisite!)))) continue;
      if (input.technology && !version.technologyKeys.some(key => normalizeDiscoveryText(key) === normalizeDiscoveryText(input.technology!))) continue;
      for (const section of version.sections) for (const module of section.modules) for (const reference of module.references) {
        pathUnitReferences.add(`${reference.packVersionId}\u0000${reference.unitId}`);
        pathPackVersions.add(reference.packVersionId);
      }
      const moduleFields = version.sections.flatMap(section => [section.title, section.summary, ...section.modules.flatMap(module => [module.key, module.title, module.summary, ...module.references.flatMap(reference => [reference.packTitle, reference.unitTitle, reference.unitKey])])]).filter((field): field is string => typeof field === 'string');
      if (includePathHits) {
        const pathQuery = new URLSearchParams({ catalogVersion: String(version.version) });
        if (selection?.mode) pathQuery.set('mode', selection.mode);
        if (selection?.topicKey && /^[a-z0-9][a-z0-9-]{0,79}$/.test(selection.topicKey)) pathQuery.set('topic', selection.topicKey);
        if (selection?.roleKey && /^[a-z0-9][a-z0-9-]{0,79}$/.test(selection.roleKey)) pathQuery.set('role', selection.roleKey);
        records.push({ kind: 'PATH', id: path.key, versionId: version.id, title: version.titleVi || version.title, href: `/learning-packs/${encodeURIComponent(path.key)}?${pathQuery}`, snippet: `${version.description} ${version.coverage.note}`, searchFields: [...version.aliases, ...version.technologyKeys, ...version.prerequisites, ...version.outcomes, ...moduleFields, ...(selection ? [selection.mode, selection.topicKey ?? '', selection.roleKey ?? ''] : [])] });
      }
    }
    if (legacy.status === 'fulfilled' && legacy.value) {
      const presentedUnits = new Set<string>();
      records.push(...legacy.value.items.filter(record => {
        if (record.kind === 'UNIT') {
          const exactPathReference = pathUnitReferences.has(`${record.versionId ?? ''}\u0000${record.id}`);
          if (taxonomyFilter) return exactPathReference;
          if (includePathHits && exactPathReference) return false;
          const exactReference = `${record.versionId ?? ''}\u0000${record.id}`;
          if (presentedUnits.has(exactReference)) return false;
          presentedUnits.add(exactReference);
          return true;
        }
        if (record.kind === 'PACK') {
          const exactPathVersion = pathPackVersions.has(record.versionId ?? record.id);
          if (taxonomyFilter) return exactPathVersion;
          if (includePathHits) return !exactPathVersion;
        }
        return true;
      }));
      unavailableKinds.push(...legacy.value.coverage.unavailableKinds.map(item => item.kind));
    }
    if (news.status === 'fulfilled') {
      const technologyRecord = (item: (typeof news.value)[number]): PublicDiscoverySearchRecord => ({ kind: 'TECHNOLOGY', id: item.id, versionId: null, title: item.title, href: `/technology/${encodeURIComponent(item.slug)}`, snippet: item.summary, searchFields: Array.isArray(item.technologyKeys) ? item.technologyKeys.filter((key): key is string => typeof key === 'string') : [] });
      const relevantIds = new Set(rankPublicDiscoveryRecords(news.value.map(technologyRecord), input.query).map(item => item.record.id));
      const candidates = news.value.filter(item => relevantIds.has(item.id));
      for (const item of selectPublicFeed(candidates, { now: new Date(), tab: 'latest', topic: input.technology, limit: 10 })) records.push(technologyRecord(item));
    }
    let filtered = records.filter(record => !input.technology || record.kind === 'PATH' || record.kind === 'TECHNOLOGY' || normalizeDiscoveryText(`${record.title} ${record.snippet}`).includes(normalizeDiscoveryText(input.technology)));
    if (input.level || input.price) {
      const courses = await this.prisma.courseVersion.findMany({ where: { id: { in: records.filter(record => record.kind === 'COURSE').map(record => record.versionId!).filter(Boolean) }, ...(input.level ? { level: input.level } : {}), ...(input.price ? { price: input.price === 'FREE' ? 0 : { gt: 0 } } : {}) }, select: { id: true } });
      const eligible = new Set(courses.map(course => course.id));
      filtered = filtered.filter(record => record.kind !== 'COURSE' || eligible.has(record.versionId!));
    }
    const groupPriority = (kind: PublicDiscoverySearchRecord['kind']) => kind === 'PATH' ? 0 : kind === 'PACK' || kind === 'UNIT' ? 1 : kind === 'COURSE' ? 2 : 3;
    const ranked = rankPublicDiscoveryRecords(filtered, input.query, input.kind ? [input.kind] : undefined)
      .sort((left, right) => groupPriority(left.record.kind) - groupPriority(right.record.kind)
        || right.score - left.score
        || left.record.kind.localeCompare(right.record.kind)
        || left.record.id.localeCompare(right.record.id)
        || (left.record.versionId ?? '').localeCompare(right.record.versionId ?? ''));
    const offset = (input.page - 1) * input.limit;
    return { sourceVersion: 'course-public-discovery.catalog.v2', query: input.query, page: input.page, limit: input.limit, total: ranked.length, hasMore: offset + input.limit < ranked.length, items: ranked.slice(offset, offset + input.limit).map(({ record, score }) => ({ ...record, score })), unavailableKinds: [...new Set(unavailableKinds)], capped: legacy.status === 'fulfilled' && !!legacy.value && (legacy.value.hasMore || Object.values(legacy.value.coverage.byKind).some(item => item.capped)) };
  }
}

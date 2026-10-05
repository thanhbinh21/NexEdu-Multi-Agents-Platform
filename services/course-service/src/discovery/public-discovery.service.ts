import { Injectable } from '@nestjs/common';
import type { PublicDiscoveryKind, PublicDiscoveryPage } from '@lms/types';
import { isDevelopmentOnlyGoalPackKey } from '../goal-pack/goal-pack-visibility.js';
import { fetchPublicCreators, type PublicCreatorProjection } from '../lib/auth-client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  rankPublicDiscoveryRecords,
  type PublicDiscoveryKind as SearchKind,
  type PublicDiscoverySearchRecord,
} from './public-discovery.query.js';

const CANDIDATE_LIMIT = 500;
const CREATOR_UNAVAILABLE_REASON = 'AUTH_ELIGIBILITY_PROJECTION_UNAVAILABLE' as const;
const DEVELOPMENT_ONLY_PACK_KEYS = [
  'nexedu-canonical-pack-foundation',
  'nexedu-canonical-pack-interview',
  'nexedu-canonical-pack-technology-update',
  'P2_CREATOR_PUBLIC_HTTP_RETRY',
  'M3_LIFECYCLE_ACCEPTANCE',
  'M5_AI_ACCEPTANCE',
] as const;

type SearchableKind = SearchKind;

interface SearchInput {
  query: string;
  page: number;
  limit: number;
  kind?: PublicDiscoveryKind;
  traceId?: string;
}

interface CandidateSet<T> {
  rows: T[];
  scanned: number;
  candidateCount: number;
}

interface CourseSearchCandidate {
  id: string;
  slug: string;
  status: string;
  discoveryStatus: string;
  saleStatus: string;
  servingStatus: string;
  versions: Array<{ id: string; status: string; title: string; description: string | null }>;
}

interface PackSearchCandidate {
  id: string;
  version: number;
  goalId: string;
  title: string;
  description: string | null;
  status: string;
  targetClaims: unknown;
  prerequisites: unknown;
  pack: { key: string };
}

interface UnitSearchCandidate {
  id: string;
  key: string;
  title: string;
  summary: string;
  conceptKey: string;
  courseId: string | null;
  packVersionId: string;
  packVersion: { id: string; status: string; version: number; pack: { key: string } };
}

interface CreatorSearchCandidate {
  instructorId: string;
  slug: string;
  displayName: string;
  headline: string | null;
  bio: string | null;
}

function publicCourseWhere() {
  return {
    status: 'PUBLISHED' as const,
    discoveryStatus: 'VISIBLE',
    saleStatus: 'OPEN',
    servingStatus: 'AVAILABLE',
    AND: [
      { NOT: { slug: { startsWith: 'p2-published-price-acceptance-' } } },
      { NOT: { slug: { startsWith: 'm3-media-delivery-acceptance-' } } },
      { NOT: { slug: 'foundation-runtime-publish-verification' } },
    ],
    versions: { some: { status: 'PUBLISHED' as const } },
  };
}

function publicPackWhere() {
  return {
    status: 'PUBLISHED',
    pack: { key: { notIn: [...DEVELOPMENT_ONLY_PACK_KEYS] } },
  };
}

function publicUnitWhere() {
  return {
    courseId: null,
    packVersion: {
      status: 'PUBLISHED',
      pack: { key: { notIn: [...DEVELOPMENT_ONLY_PACK_KEYS] } },
    },
  };
}

function clipped(value: unknown, maxLength = 4_000): string {
  return typeof value === 'string' ? value.trim().slice(0, maxLength) : '';
}

function jsonStrings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
}

function isPublicCourse(candidate: CourseSearchCandidate): boolean {
  const activeVersion = candidate.versions[0];
  return candidate.status === 'PUBLISHED'
    && candidate.discoveryStatus === 'VISIBLE'
    && candidate.saleStatus === 'OPEN'
    && candidate.servingStatus === 'AVAILABLE'
    && !candidate.slug.startsWith('p2-published-price-acceptance-')
    && !candidate.slug.startsWith('m3-media-delivery-acceptance-')
    && candidate.slug !== 'foundation-runtime-publish-verification'
    && activeVersion?.status === 'PUBLISHED';
}

@Injectable()
export class PublicDiscoveryService {
  constructor(private readonly prisma: PrismaService) {}

  async search(input: SearchInput): Promise<PublicDiscoveryPage> {
    const kinds: SearchableKind[] = input.kind
      ? [input.kind]
      : ['COURSE', 'PACK', 'UNIT', 'CREATOR'];

    const [courses, packs, units, initialCreatorProjection] = await Promise.all([
      kinds.includes('COURSE') ? this.readCourses() : Promise.resolve(null),
      kinds.includes('PACK') ? this.readPacks() : Promise.resolve(null),
      kinds.includes('UNIT') ? this.readUnits() : Promise.resolve(null),
      kinds.includes('CREATOR') ? fetchPublicCreators(input.traceId) : Promise.resolve(null),
    ]);
    let currentCreatorProjection: PublicCreatorProjection | null = initialCreatorProjection?.available ? null : initialCreatorProjection;
    let creators: CandidateSet<CreatorSearchCandidate> | null = null;
    if (initialCreatorProjection?.available) {
      const candidateProfiles = await this.readCreators(initialCreatorProjection);
      currentCreatorProjection = await fetchPublicCreators(input.traceId);
      if (currentCreatorProjection.available) {
        const currentIds = new Set(currentCreatorProjection.creatorIds);
        creators = {
          ...candidateProfiles,
          rows: candidateProfiles.rows.filter((profile) => currentIds.has(profile.instructorId)),
          candidateCount: currentCreatorProjection.candidateCount,
        };
      }
    }

    const records: PublicDiscoverySearchRecord[] = [
      ...(courses?.rows.flatMap((course) => {
        if (!isPublicCourse(course)) return [];
        const version = course.versions[0]!;
        const description = clipped(version.description);
        return [{
          kind: 'COURSE' as const,
          id: course.id,
          versionId: version.id,
          title: clipped(version.title, 240),
          href: `/courses/${encodeURIComponent(course.slug)}?resourceVersionId=${encodeURIComponent(version.id)}`,
          snippet: description,
          searchFields: [description],
        }];
      }) ?? []),
      ...(packs?.rows.flatMap((pack) => {
        if (pack.status !== 'PUBLISHED' || isDevelopmentOnlyGoalPackKey(pack.pack.key)) return [];
        const description = clipped(pack.description);
        const claims = jsonStrings(pack.targetClaims);
        const prerequisites = jsonStrings(pack.prerequisites);
        return [{
          kind: 'PACK' as const,
          id: pack.id,
          versionId: pack.id,
          title: clipped(pack.title, 240),
          href: `/learning-packs/${encodeURIComponent(pack.pack.key)}?versionId=${encodeURIComponent(pack.id)}`,
          snippet: description,
          searchFields: [description, pack.goalId, ...claims, ...prerequisites],
        }];
      }) ?? []),
      ...(units?.rows.flatMap((unit) => {
        if (unit.courseId !== null
          || unit.packVersion.status !== 'PUBLISHED'
          || isDevelopmentOnlyGoalPackKey(unit.packVersion.pack.key)) return [];
        const summary = clipped(unit.summary);
        return [{
          kind: 'UNIT' as const,
          id: unit.id,
          versionId: unit.packVersionId,
          title: clipped(unit.title, 240),
          href: `/learn/unit/${encodeURIComponent(unit.id)}`,
          snippet: summary,
          searchFields: [summary, unit.conceptKey],
        }];
      }) ?? []),
      ...(creators?.rows.map((creator) => {
        const headline = clipped(creator.headline, 240);
        const bio = clipped(creator.bio);
        return {
          kind: 'CREATOR' as const,
          id: creator.instructorId,
          versionId: null,
          title: clipped(creator.displayName, 240),
          href: `/instructors/${encodeURIComponent(creator.slug)}`,
          snippet: headline || bio,
          searchFields: [creator.slug, headline, bio],
        };
      }) ?? []),
    ];

    const ranked = rankPublicDiscoveryRecords(
      records,
      input.query,
      input.kind ? [input.kind as SearchKind] : undefined,
    );
    const creatorHasResults = ranked.some(({ record }) => record.kind === 'CREATOR');
    const total = ranked.length;
    const offset = (input.page - 1) * input.limit;
    const items = ranked.slice(offset, offset + input.limit).map(({ record, score }) => ({
      kind: record.kind as SearchableKind,
      id: record.id,
      versionId: record.versionId,
      title: record.title,
      href: record.href,
      snippet: record.snippet,
      score,
    }));

    return {
      query: input.query,
      kindFilter: input.kind ?? null,
      page: input.page,
      limit: input.limit,
      total,
      pageCount: total === 0 ? 0 : Math.ceil(total / input.limit),
      hasMore: offset + items.length < total,
      sourceVersion: 'course-public-discovery.lexical.v1',
      items,
      coverage: {
        candidateLimitPerKind: CANDIDATE_LIMIT,
        byKind: {
          COURSE: this.coverage(courses),
          PACK: this.coverage(packs),
          UNIT: this.coverage(units),
          CREATOR: this.creatorCoverage(initialCreatorProjection, currentCreatorProjection, creators),
        },
        unavailableKinds: currentCreatorProjection === null || !kinds.includes('CREATOR')
          ? []
          : currentCreatorProjection.available ? [] : [{ kind: 'CREATOR', reason: CREATOR_UNAVAILABLE_REASON }],
        capabilities: { CREATOR: this.creatorCapability(currentCreatorProjection, kinds.includes('CREATOR'), creatorHasResults) },
      },
    };
  }

  private creatorCapability(
    projection: Awaited<ReturnType<typeof fetchPublicCreators>> | null,
    requested: boolean,
    hasResults: boolean,
  ): PublicDiscoveryPage['coverage']['capabilities']['CREATOR'] {
    if (!requested) return { state: 'NOT_REQUESTED' };
    if (!projection?.available) return { state: 'UNAVAILABLE', reason: CREATOR_UNAVAILABLE_REASON };
    return hasResults ? { state: 'AVAILABLE_WITH_RESULTS' } : { state: 'AVAILABLE_EMPTY' };
  }

  private coverage<T>(candidateSet: CandidateSet<T> | null): { scanned: number; candidateCount: number | null; capped: boolean } {
    if (!candidateSet) return { scanned: 0, candidateCount: null, capped: false };
    return {
      scanned: candidateSet.scanned,
      candidateCount: candidateSet.candidateCount,
      capped: candidateSet.candidateCount > CANDIDATE_LIMIT,
    };
  }

  private creatorCoverage(
    initial: Awaited<ReturnType<typeof fetchPublicCreators>> | null,
    current: Awaited<ReturnType<typeof fetchPublicCreators>> | null,
    candidateSet: CandidateSet<CreatorSearchCandidate> | null,
  ) {
    const initialAvailable = initial?.available ? initial : null;
    const currentAvailable = current?.available ? current : null;
    const initialTruncated = initialAvailable?.truncated ?? null;
    const currentTruncated = currentAvailable?.truncated ?? null;
    const loadedProfileIds = new Set(candidateSet?.rows.map(row => row.instructorId) ?? []);
    const hasUnscannedCurrentIds = Boolean(initialAvailable && currentAvailable
      && currentAvailable.creatorIds.some((id) => !loadedProfileIds.has(id)));
    const projectionIdDriftCount = initialAvailable && currentAvailable
      ? this.projectionIdDrift(initialAvailable.creatorIds, currentAvailable.creatorIds)
      : null;

    return {
      scanned: candidateSet?.scanned ?? (initialAvailable?.creatorIds.length ?? 0),
      candidateCount: currentAvailable?.candidateCount ?? initialAvailable?.candidateCount ?? null,
      capped: initialTruncated === true || currentTruncated === true || hasUnscannedCurrentIds,
      initialCandidateCount: initialAvailable?.candidateCount ?? null,
      currentCandidateCount: currentAvailable?.candidateCount ?? null,
      initialTruncated,
      currentTruncated,
      projectionIdDriftCount,
    };
  }

  private projectionIdDrift(initialIds: readonly string[], currentIds: readonly string[]): number {
    const initial = new Set(initialIds);
    const current = new Set(currentIds);
    let drift = 0;
    for (const id of initial) if (!current.has(id)) drift += 1;
    for (const id of current) if (!initial.has(id)) drift += 1;
    return drift;
  }

  private async readCreators(
    projection: Extract<Awaited<ReturnType<typeof fetchPublicCreators>>, { available: true }>,
  ): Promise<CandidateSet<CreatorSearchCandidate>> {
    if (projection.creatorIds.length === 0) {
      return { rows: [], scanned: 0, candidateCount: projection.candidateCount };
    }
    const rows = await this.prisma.instructorProfile.findMany({
      where: { instructorId: { in: projection.creatorIds } },
      orderBy: { instructorId: 'asc' },
      take: CANDIDATE_LIMIT,
      select: { instructorId: true, slug: true, displayName: true, headline: true, bio: true },
    });
    return { rows, scanned: projection.creatorIds.length, candidateCount: projection.candidateCount };
  }

  private async readCourses(): Promise<CandidateSet<CourseSearchCandidate>> {
    const where = publicCourseWhere();
    const [candidateCount, candidates] = await Promise.all([
      this.prisma.course.count({ where }),
      this.prisma.course.findMany({
        where,
        orderBy: { id: 'asc' },
        take: CANDIDATE_LIMIT,
        select: {
          id: true,
          slug: true,
          status: true,
          discoveryStatus: true,
          saleStatus: true,
          servingStatus: true,
          versions: {
            where: { status: 'PUBLISHED' },
            orderBy: { versionNumber: 'desc' },
            take: 1,
            select: { id: true, status: true, title: true, description: true },
          },
        },
      }),
    ]);
    if (candidates.length === 0) return { rows: [], scanned: 0, candidateCount };

    const current = await this.prisma.course.findMany({
      where: { ...where, id: { in: candidates.map((candidate) => candidate.id) } },
      orderBy: { id: 'asc' },
      take: CANDIDATE_LIMIT,
      select: {
        id: true,
        slug: true,
        status: true,
        discoveryStatus: true,
        saleStatus: true,
        servingStatus: true,
        versions: {
          where: { status: 'PUBLISHED' },
          orderBy: { versionNumber: 'desc' },
          take: 1,
          select: { id: true, status: true, title: true, description: true },
        },
      },
    });
    return { rows: current, scanned: candidates.length, candidateCount };
  }

  private async readPacks(): Promise<CandidateSet<PackSearchCandidate>> {
    const where = publicPackWhere();
    const [candidateCount, candidates] = await Promise.all([
      this.prisma.goalLearningPackVersion.count({ where }),
      this.prisma.goalLearningPackVersion.findMany({
        where,
        orderBy: [{ id: 'asc' }],
        take: CANDIDATE_LIMIT,
        select: {
          id: true,
          version: true,
          goalId: true,
          title: true,
          description: true,
          status: true,
          targetClaims: true,
          prerequisites: true,
          pack: { select: { key: true } },
        },
      }),
    ]);
    if (candidates.length === 0) return { rows: [], scanned: 0, candidateCount };

    const current = await this.prisma.goalLearningPackVersion.findMany({
      where: { ...where, id: { in: candidates.map((candidate) => candidate.id) } },
      orderBy: [{ id: 'asc' }],
      take: CANDIDATE_LIMIT,
      select: {
        id: true,
        version: true,
        goalId: true,
        title: true,
        description: true,
        status: true,
        targetClaims: true,
        prerequisites: true,
        pack: { select: { key: true } },
      },
    });
    return { rows: current, scanned: candidates.length, candidateCount };
  }

  private async readUnits(): Promise<CandidateSet<UnitSearchCandidate>> {
    const where = publicUnitWhere();
    const [candidateCount, candidates] = await Promise.all([
      this.prisma.learningUnit.count({ where }),
      this.prisma.learningUnit.findMany({
        where,
        orderBy: { id: 'asc' },
        take: CANDIDATE_LIMIT,
        select: {
          id: true,
          key: true,
          title: true,
          summary: true,
          conceptKey: true,
          courseId: true,
          packVersionId: true,
          packVersion: {
            select: {
              id: true,
              status: true,
              version: true,
              pack: { select: { key: true } },
            },
          },
        },
      }),
    ]);
    if (candidates.length === 0) return { rows: [], scanned: 0, candidateCount };

    const current = await this.prisma.learningUnit.findMany({
      where: { ...where, id: { in: candidates.map((candidate) => candidate.id) } },
      orderBy: { id: 'asc' },
      take: CANDIDATE_LIMIT,
      select: {
        id: true,
        key: true,
        title: true,
        summary: true,
        conceptKey: true,
        courseId: true,
        packVersionId: true,
        packVersion: {
          select: {
            id: true,
            status: true,
            version: true,
            pack: { select: { key: true } },
          },
        },
      },
    });
    return { rows: current, scanned: candidates.length, candidateCount };
  }
}

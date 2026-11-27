import { Injectable } from '@nestjs/common';
import type { PublicDiscoveryKind, PublicDiscoveryV2Kind, PublicDiscoveryV2Page } from '@lms/types';
import { PrismaService } from '../../../infrastructure/database/prisma.service.js';
import { rankPublicDiscoveryRecords } from '../domain/public-discovery.query.js';
import { PublicDiscoveryService } from './public-discovery.service.js';

@Injectable()
export class PublicDiscoveryV2Service {
  constructor(private readonly discovery: PublicDiscoveryService, private readonly prisma: PrismaService) {}

  async search(input: {
    query: string;
    kind?: PublicDiscoveryV2Kind;
    level?: 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED';
    price?: 'FREE' | 'PAID';
    page: number;
    limit: number;
    traceId?: string;
  }): Promise<PublicDiscoveryV2Page> {
    const kind: PublicDiscoveryKind | undefined = input.kind === 'COURSE' || input.kind === 'CREATOR'
      ? input.kind
      : undefined;
    const discovery = await this.discovery.search({
      query: input.query,
      kind,
      page: 1,
      limit: 1_000,
      traceId: input.traceId,
    });
    let records = discovery.items;

    if (input.level || input.price) {
      const courseVersionIds = records
        .filter((record) => record.kind === 'COURSE' && record.versionId)
        .map((record) => record.versionId!);
      const matchingVersions = courseVersionIds.length
        ? await this.prisma.courseVersion.findMany({
          where: {
            id: { in: courseVersionIds },
            ...(input.level ? { level: input.level } : {}),
            ...(input.price ? { price: input.price === 'FREE' ? 0 : { gt: 0 } } : {}),
          },
          select: { id: true },
        })
        : [];
      const eligibleVersions = new Set(matchingVersions.map(({ id }) => id));
      records = records.filter((record) => record.kind !== 'COURSE' || eligibleVersions.has(record.versionId ?? ''));
    }

    const ranked = rankPublicDiscoveryRecords(records, input.query, kind ? [kind] : undefined)
      .sort((left, right) => Number(left.record.kind !== 'COURSE') - Number(right.record.kind !== 'COURSE')
        || right.score - left.score
        || left.record.kind.localeCompare(right.record.kind)
        || left.record.id.localeCompare(right.record.id)
        || (left.record.versionId ?? '').localeCompare(right.record.versionId ?? ''));
    const offset = (input.page - 1) * input.limit;

    return {
      sourceVersion: 'course-public-discovery.catalog.v2',
      query: input.query,
      page: input.page,
      limit: input.limit,
      total: ranked.length,
      hasMore: offset + input.limit < ranked.length,
      items: ranked.slice(offset, offset + input.limit).map(({ record, score }) => ({ ...record, score })),
      unavailableKinds: discovery.coverage.unavailableKinds.map(({ kind: unavailableKind }) => unavailableKind),
      capped: discovery.hasMore || discovery.coverage.byKind.COURSE.capped || discovery.coverage.byKind.CREATOR.capped,
    };
  }
}

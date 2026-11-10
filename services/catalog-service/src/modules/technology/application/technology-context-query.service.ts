import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../infrastructure/database/prisma.service.js';

@Injectable()
export class TechnologyContextQueryService {
  constructor(private readonly prisma: PrismaService) {}

  async findOpportunity(id: string) {
    const row = await this.prisma.technologyOpportunity.findFirst({
      where: { id, OR: [{ status: 'PUBLISHED', isHidden: false }, { status: 'ARCHIVED', contentType: 'INGESTED', ownerId: null }] },
      select: { id: true, slug: true, title: true, sourceUrl: true, contentType: true, status: true, isHidden: true },
    });
    if (!row || (row.status !== 'ARCHIVED' && (row.status !== 'PUBLISHED' || row.isHidden))) return null;
    const archived = row.status === 'ARCHIVED';
    return {
      id: row.id, slug: row.slug, title: row.title, sourceUrl: row.sourceUrl,
      contentType: row.contentType, status: row.status, archived, availableForNewContext: !archived,
    };
  }
}

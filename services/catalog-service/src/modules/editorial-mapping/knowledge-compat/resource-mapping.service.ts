import crypto from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type {
  KnowledgeCreatorResourceOption,
  KnowledgeResourceMappingDto,
  KnowledgeResourceMappingInput,
  KnowledgeResourceSource,
  PublicKnowledgeResourceMapping,
  ReviewKnowledgeResourceMappingInput,
} from '@lms/types';
import { PrismaService } from '../../../infrastructure/database/prisma.service.js';
import { CreatorContentSnapshotSchema } from '../../curriculum/domain/course-version.validator.js';
import { KnowledgeService } from '../../legacy-compat/knowledge/knowledge.service.js';
import { KnowledgeResourceMappingContractError, normalizeKnowledgeResourceSource, parseKnowledgeResourceMappingInput } from './resource-mapping.contract.js';
import { checkCreatorMutationEligibility } from '../../../infrastructure/clients/auth-client.js';

type Row = Record<string, any>;
type Version = Row & { course: Row; sections: Array<Row & { lessons: Row[] }> };

export class KnowledgeResourceMappingError extends Error {
  constructor(readonly code: string, readonly statusCode: number, message: string) { super(message); }
}

function sourceKey(source: KnowledgeResourceSource): string {
  const selector = source.kind === 'SECTION' ? source.sectionVersionId
    : source.kind === 'LESSON' ? source.lessonVersionId
      : source.kind === 'RESOURCE' ? source.resourceKey : 'course';
  const identity = JSON.stringify([source.courseVersionId, source.kind, selector]);
  return crypto.createHash('sha256').update(identity).digest('hex');
}

function sourceFromRow(row: Row): KnowledgeResourceSource {
  const value: Row = { kind: row.sourceKind, courseVersionId: row.courseVersionId };
  if (row.sourceKind === 'SECTION') value.sectionVersionId = row.sectionVersionId;
  if (row.sourceKind === 'LESSON') value.lessonVersionId = row.lessonVersionId;
  if (row.sourceKind === 'RESOURCE') value.resourceKey = row.resourceKey;
  return normalizeKnowledgeResourceSource(value);
}

function safeSummary(value: string | null | undefined): string | null {
  if (!value) return null;
  const text = value.replace(/\[[^\]]*\]\(\s*https?:\/\/[^)]+\)/gi, '')
    .replace(/https?:\/\/\S+/gi, '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 500);
  return text || null;
}

function dto(row: Row): KnowledgeResourceMappingDto {
  return {
    id: row.id,
    courseId: row.courseId,
    courseVersionId: row.courseVersionId,
    creatorId: row.creatorId,
    source: sourceFromRow(row),
    targetNodeId: row.targetNodeId,
    targetKind: row.targetKind,
    coverage: row.coverage as KnowledgeResourceMappingDto['coverage'],
    context: row.context,
    revision: row.revision,
    status: row.status,
    reviewReason: row.reviewReason ?? null,
    reviewedBy: row.reviewedBy ?? null,
    reviewedAt: row.reviewedAt?.toISOString?.() ?? null,
    createdAt: row.createdAt?.toISOString?.() ?? new Date(row.createdAt).toISOString(),
    updatedAt: row.updatedAt?.toISOString?.() ?? new Date(row.updatedAt).toISOString(),
  };
}

@Injectable()
export class KnowledgeResourceMappingService {
  constructor(private readonly prisma: PrismaService, private readonly knowledge: KnowledgeService) {}

  /** Resolve an exact premium selector against current Course and Creator state. */
  async resolvePublishedResource(source: KnowledgeResourceSource, creatorId: string) {
    const version = await this.loadVersion(source.courseVersionId);
    if (version.course.instructorId !== creatorId || version.status !== 'PUBLISHED' || version.course.status !== 'PUBLISHED'
      || version.course.discoveryStatus !== 'VISIBLE' || version.course.servingStatus !== 'AVAILABLE') return null;
    await this.validateSource(version, source);
    const option = this.resolveOption(version, source);
    if (!option) return null;
    const eligibility = await checkCreatorMutationEligibility(creatorId, 'CREATOR');
    if (!eligibility.allowed) {
      if (eligibility.statusCode === 503) throw new KnowledgeResourceMappingError('CREATOR_ELIGIBILITY_UNAVAILABLE', 503, eligibility.message);
      return null;
    }
    return { ...option, courseId: version.courseId, courseSlug: version.course.slug, courseTitle: version.course.title };
  }

  async getPublicLegacyNode(id: string) {
    return this.knowledge.getPublicNode(id);
  }

  async listCreator(creatorId: string, courseVersionId?: string): Promise<KnowledgeResourceMappingDto[]> {
    if (courseVersionId) {
      const version = await this.loadVersion(courseVersionId);
      if (version.course.instructorId !== creatorId) throw new KnowledgeResourceMappingError('FORBIDDEN', 403, 'Course owner required');
    }
    const rows = await this.prisma.knowledgeResourceMapping.findMany({
      where: { creatorId, targetKind: { in: ['MODULE', 'UNIT'] }, ...(courseVersionId ? { courseVersionId } : {}) }, orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
    });
    return rows.map(dto);
  }

  async listResources(creatorId: string, courseId: string, courseVersionId: string): Promise<KnowledgeCreatorResourceOption[]> {
    const version = await this.loadVersion(courseVersionId);
    this.assertCreatorOwnsVersion(version, creatorId, courseId, true);
    const access = Number(version.price?.toNumber?.() ?? version.price ?? 0) === 0 ? 'FREE' : 'ENROLLMENT_REQUIRED';
    const options: KnowledgeCreatorResourceOption[] = [{
      source: { kind: 'COURSE', courseVersionId }, title: version.title,
      summary: safeSummary(version.description), kind: 'COURSE', access,
    }];
    for (const section of version.sections ?? []) {
      options.push({ source: { kind: 'SECTION', courseVersionId, sectionVersionId: section.id }, title: section.title, summary: null, kind: 'SECTION', access });
      for (const lesson of section.lessons ?? []) {
        options.push({
          source: { kind: 'LESSON', courseVersionId, lessonVersionId: lesson.id }, title: lesson.title,
          summary: null, kind: lesson.type === 'ARTICLE' ? 'ARTICLE' : 'VIDEO',
          access: lesson.isFree || access === 'FREE' ? 'FREE' : 'ENROLLMENT_REQUIRED',
        });
      }
    }
    const parsed = CreatorContentSnapshotSchema.safeParse(version.creatorContent);
    if (parsed.success) for (const resource of parsed.data.resources) {
      options.push({
        source: { kind: 'RESOURCE', courseVersionId, resourceKey: resource.key },
        title: resource.title, summary: safeSummary(resource.description), kind: resource.kind, access,
      });
    }
    return options;
  }

  async create(creatorId: string, rawInput: unknown): Promise<KnowledgeResourceMappingDto> {
    const input = this.parseInput(rawInput, false);
    const version = await this.loadVersion(input.source.courseVersionId);
    this.assertCreatorOwnsVersion(version, creatorId, version.courseId, true);
    await this.validateTarget(input);
    await this.validateSource(version, input.source);
    const key = sourceKey(input.source);
    const duplicate = await this.prisma.knowledgeResourceMapping.findFirst({ where: { targetNodeId: input.targetNodeId, sourceKey: key } });
    if (duplicate) throw new KnowledgeResourceMappingError('MAPPING_EXISTS', 409, 'This exact resource is already mapped to the Knowledge Node; edit its mapping instead');
    try {
      const row = await this.prisma.knowledgeResourceMapping.create({ data: this.rowData(input, version, creatorId, key) });
      return dto(row);
    } catch (error) {
      if (this.isUniqueConflict(error)) throw new KnowledgeResourceMappingError('MAPPING_EXISTS', 409, 'This exact resource is already mapped to the Knowledge Node; reload mappings');
      throw error;
    }
  }

  async replace(creatorId: string, id: string, rawInput: unknown): Promise<KnowledgeResourceMappingDto> {
    const input = this.parseInput(rawInput, true);
    const current = await this.getMapping(id);
    const version = await this.loadVersion(current.courseVersionId);
    this.assertCreatorOwnsVersion(version, creatorId, current.courseId, false);
    if (current.creatorId !== creatorId) throw new KnowledgeResourceMappingError('FORBIDDEN', 403, 'Only the proposing Creator can edit this mapping');
    return this.replaceRow(current, input);
  }

  async adminReplace(id: string, rawInput: unknown): Promise<KnowledgeResourceMappingDto> {
    const input = this.parseInput(rawInput, true);
    const current = await this.getMapping(id);
    const version = await this.loadVersion(current.courseVersionId);
    this.assertCreatorOwnsVersion(version, current.creatorId, current.courseId, false);
    return this.replaceRow(current, input);
  }

  async withdraw(creatorId: string, id: string, expectedRevision: number): Promise<KnowledgeResourceMappingDto> {
    const current = await this.getMapping(id);
    if (current.creatorId !== creatorId) throw new KnowledgeResourceMappingError('FORBIDDEN', 403, 'Only the proposing Creator can withdraw this mapping');
    const version = await this.loadVersion(current.courseVersionId);
    this.assertCreatorOwnsVersion(version, creatorId, current.courseId, false);
    return this.withdrawRow(current, creatorId, expectedRevision);
  }

  async adminWithdraw(adminId: string, id: string, expectedRevision: number): Promise<KnowledgeResourceMappingDto> {
    return this.withdrawRow(await this.getMapping(id), adminId, expectedRevision);
  }

  async review(id: string, reviewerId: string, input: ReviewKnowledgeResourceMappingInput): Promise<KnowledgeResourceMappingDto> {
    if (!input || !['APPROVE', 'REJECT'].includes(input.decision)
      || (input.reason !== undefined && (typeof input.reason !== 'string' || input.reason.trim().length > 1000))) {
      throw new KnowledgeResourceMappingError('MAPPING_INPUT_INVALID', 400, 'Review input is invalid');
    }
    if (input.decision === 'REJECT' && (!input.reason || input.reason.trim().length < 5)) {
      throw new KnowledgeResourceMappingError('MAPPING_INPUT_INVALID', 400, 'A rejection reason between 5 and 1000 characters is required');
    }
    this.validateExpectedRevision(input.expectedRevision);
    const current = await this.getMapping(id);
    if (current.revision !== input.expectedRevision || current.status !== 'PROPOSED') throw new KnowledgeResourceMappingError('REVISION_CONFLICT', 409, 'Mapping changed; reload before reviewing');
    if (input.decision === 'APPROVE') {
      const version = await this.loadVersion(current.courseVersionId);
      if (version.status !== 'PUBLISHED') throw new KnowledgeResourceMappingError('SOURCE_NOT_PUBLISHED', 409, 'Only a currently published exact CourseVersion can be approved');
      const source = sourceFromRow(current);
      const payload = { source, targetNodeId: current.targetNodeId, targetKind: current.targetKind,
        coverage: current.coverage, context: current.context };
      await this.validateTarget(payload);
      await this.validateSource(version, source);
    }
    const update = await this.prisma.knowledgeResourceMapping.updateMany({
      where: { id, revision: input.expectedRevision, status: 'PROPOSED' },
      data: { status: input.decision === 'APPROVE' ? 'APPROVED' : 'REJECTED', reviewReason: input.reason?.trim() || null,
        reviewedBy: reviewerId, reviewedAt: new Date(), revision: { increment: 1 } },
    });
    if (update.count !== 1) throw new KnowledgeResourceMappingError('REVISION_CONFLICT', 409, 'Mapping changed; reload before reviewing');
    return dto(await this.getMapping(id));
  }

  async listAdmin(status?: string): Promise<KnowledgeResourceMappingDto[]> {
    const rows = await this.prisma.knowledgeResourceMapping.findMany({
      where: { targetKind: { in: ['MODULE', 'UNIT'] }, ...(status ? { status } : {}) }, orderBy: [{ status: 'asc' }, { createdAt: 'asc' }, { id: 'asc' }],
    });
    return rows.map(dto);
  }

  async listPublic(nodeId: string): Promise<PublicKnowledgeResourceMapping[]> {
    const node = await this.knowledge.getPublicNode(nodeId);
    if (!node) return [];
    const rows = await this.prisma.knowledgeResourceMapping.findMany({
      where: { targetNodeId: nodeId, status: 'APPROVED' }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    const result: PublicKnowledgeResourceMapping[] = [];
    for (const row of rows) {
      let source: KnowledgeResourceSource;
      try { source = sourceFromRow(row); } catch { continue; }
      const version = await this.loadVersion(row.courseVersionId);
      if (version.status !== 'PUBLISHED' || version.course.status !== 'PUBLISHED'
        || version.course.discoveryStatus !== 'VISIBLE' || version.course.servingStatus !== 'AVAILABLE') continue;
      const option = this.resolveOption(version, source);
      if (!option) continue;
      result.push({ id: row.id, courseId: version.courseId, courseSlug: version.course.slug, courseTitle: version.course.title,
        source, title: option.title, summary: option.summary, kind: option.kind,
        coverage: row.coverage as PublicKnowledgeResourceMapping['coverage'], context: row.context, access: option.access });
    }
    return result;
  }

  private async replaceRow(current: Row, input: KnowledgeResourceMappingInput): Promise<KnowledgeResourceMappingDto> {
    if (current.revision !== input.expectedRevision) throw new KnowledgeResourceMappingError('REVISION_CONFLICT', 409, 'Mapping changed; reload before editing');
    const version = await this.loadVersion(input.source.courseVersionId);
    if (version.courseId !== current.courseId) throw new KnowledgeResourceMappingError('COURSE_MISMATCH', 409, 'A mapping replacement must stay within its owning Course');
    this.assertCreatorOwnsVersion(version, current.creatorId, current.courseId, true);
    await this.validateTarget(input);
    await this.validateSource(version, input.source);
    const key = sourceKey(input.source);
    const conflict = await this.prisma.knowledgeResourceMapping.findFirst({ where: { targetNodeId: input.targetNodeId, sourceKey: key, id: { not: current.id } } });
    if (conflict) throw new KnowledgeResourceMappingError('MAPPING_EXISTS', 409, 'This exact resource is already mapped to the Knowledge Node');
    let update: { count: number };
    try {
      update = await this.prisma.knowledgeResourceMapping.updateMany({
        where: { id: current.id, revision: input.expectedRevision },
        data: { ...this.selectorData(input.source, key), courseId: version.courseId, courseVersionId: version.id,
          targetNodeId: input.targetNodeId, targetKind: input.targetKind, coverage: input.coverage, context: input.context,
          status: 'PROPOSED', reviewReason: null, reviewedBy: null, reviewedAt: null, revision: { increment: 1 } },
      });
    } catch (error) {
      if (this.isUniqueConflict(error)) throw new KnowledgeResourceMappingError('MAPPING_EXISTS', 409, 'This exact resource is already mapped to the Knowledge Node');
      throw error;
    }
    if (update.count !== 1) throw new KnowledgeResourceMappingError('REVISION_CONFLICT', 409, 'Mapping changed; reload before editing');
    return dto(await this.getMapping(current.id));
  }

  private async withdrawRow(current: Row, actorId: string, expectedRevision: number): Promise<KnowledgeResourceMappingDto> {
    this.validateExpectedRevision(expectedRevision);
    const update = await this.prisma.knowledgeResourceMapping.updateMany({
      where: { id: current.id, revision: expectedRevision },
      data: { status: 'WITHDRAWN', reviewReason: null, reviewedBy: actorId, reviewedAt: new Date(), revision: { increment: 1 } },
    });
    if (update.count !== 1) throw new KnowledgeResourceMappingError('REVISION_CONFLICT', 409, 'Mapping changed; reload before withdrawing');
    return dto(await this.getMapping(current.id));
  }

  private async validateTarget(input: Pick<KnowledgeResourceMappingInput, 'targetNodeId' | 'targetKind'>): Promise<void> {
    const target = await this.knowledge.getPublicNode(input.targetNodeId);
    if (!target) throw new KnowledgeResourceMappingError('TARGET_NOT_FOUND', 404, 'Target Knowledge Node is not published');
    if (target.kind !== input.targetKind) throw new KnowledgeResourceMappingError('TARGET_KIND_MISMATCH', 400, 'Target kind does not match the published Knowledge Node');
  }

  private async validateSource(version: Version, source: KnowledgeResourceSource): Promise<void> {
    if (version.id !== source.courseVersionId) throw new KnowledgeResourceMappingError('SOURCE_NOT_FOUND', 404, 'Source does not belong to the pinned CourseVersion');
    if (source.kind === 'COURSE') return;
    if (source.kind === 'SECTION' && version.sections.some(section => section.id === source.sectionVersionId)) return;
    if (source.kind === 'LESSON' && version.sections.some(section => section.lessons.some((lesson: Row) => lesson.id === source.lessonVersionId))) return;
    if (source.kind === 'RESOURCE' && this.resolveOption(version, source)) return;
    throw new KnowledgeResourceMappingError('SOURCE_NOT_FOUND', 404, 'Source does not belong to the pinned CourseVersion');
  }

  private resolveOption(version: Version, source: KnowledgeResourceSource): KnowledgeCreatorResourceOption | null {
    if (version.id !== source.courseVersionId) return null;
    const baseAccess = Number(version.price?.toNumber?.() ?? version.price ?? 0) === 0 ? 'FREE' : 'ENROLLMENT_REQUIRED';
    if (source.kind === 'COURSE') return { source, title: version.title, summary: safeSummary(version.description), kind: 'COURSE', access: baseAccess };
    for (const section of version.sections ?? []) {
      if (source.kind === 'SECTION' && section.id === source.sectionVersionId) return { source, title: section.title, summary: null, kind: 'SECTION', access: baseAccess };
      for (const lesson of section.lessons ?? []) if (source.kind === 'LESSON' && lesson.id === source.lessonVersionId) {
        return { source, title: lesson.title, summary: null, kind: lesson.type === 'ARTICLE' ? 'ARTICLE' : 'VIDEO',
          access: lesson.isFree || baseAccess === 'FREE' ? 'FREE' : 'ENROLLMENT_REQUIRED' };
      }
    }
    if (source.kind === 'RESOURCE') {
      const content = CreatorContentSnapshotSchema.safeParse(version.creatorContent);
      const resource = content.success ? content.data.resources.find(item => item.key === source.resourceKey) : undefined;
      if (!resource) return null;
      return { source, title: resource.title, summary: safeSummary(resource.description), kind: resource.kind, access: baseAccess };
    }
    return null;
  }

  private async loadVersion(id: string): Promise<Version> {
    const version = await this.prisma.courseVersion.findUnique({ where: { id }, select: {
      id: true, courseId: true, status: true, title: true, description: true, price: true, creatorContent: true,
      course: { select: { instructorId: true, status: true, discoveryStatus: true, servingStatus: true, slug: true, title: true } },
      sections: { select: { id: true, title: true, lessons: { select: { id: true, title: true, type: true, isFree: true } } } },
    } });
    if (!version) throw new KnowledgeResourceMappingError('COURSE_VERSION_NOT_FOUND', 404, 'CourseVersion not found');
    return version as Version;
  }

  private assertCreatorOwnsVersion(version: Version, creatorId: string, courseId: string, requirePublished: boolean): void {
    if (version.courseId !== courseId || version.course.instructorId !== creatorId) throw new KnowledgeResourceMappingError('FORBIDDEN', 403, 'Course owner required');
    if (requirePublished && (version.status !== 'PUBLISHED' || version.course.status !== 'PUBLISHED')) {
      throw new KnowledgeResourceMappingError('VERSION_NOT_PUBLISHED', 409, 'Only a published exact CourseVersion can be mapped');
    }
  }

  private parseInput(value: unknown, requireRevision: boolean): KnowledgeResourceMappingInput {
    try {
      const parsed = parseKnowledgeResourceMappingInput(value);
      if (requireRevision && parsed.expectedRevision === undefined) throw new KnowledgeResourceMappingContractError('MAPPING_INPUT_INVALID');
      return parsed;
    } catch { throw new KnowledgeResourceMappingError('MAPPING_INPUT_INVALID', 400, 'Mapping input is invalid'); }
  }

  private selectorData(source: KnowledgeResourceSource, key: string) {
    return { sourceKind: source.kind, sourceKey: key,
      sectionVersionId: source.kind === 'SECTION' ? source.sectionVersionId : null,
      lessonVersionId: source.kind === 'LESSON' ? source.lessonVersionId : null,
      resourceKey: source.kind === 'RESOURCE' ? source.resourceKey : null };
  }

  private rowData(input: KnowledgeResourceMappingInput, version: Version, creatorId: string, key: string) {
    return { id: crypto.randomUUID(), courseId: version.courseId, courseVersionId: version.id, creatorId,
      ...this.selectorData(input.source, key), targetNodeId: input.targetNodeId, targetKind: input.targetKind,
      coverage: input.coverage, context: input.context, status: 'PROPOSED', revision: 1 };
  }

  private async getMapping(id: string): Promise<Row> {
    const row = await this.prisma.knowledgeResourceMapping.findUnique({ where: { id } });
    if (!row || !['MODULE', 'UNIT'].includes(row.targetKind)) throw new KnowledgeResourceMappingError('MAPPING_NOT_FOUND', 404, 'Knowledge resource mapping not found');
    return row;
  }

  private validateExpectedRevision(value: number): void {
    if (!Number.isSafeInteger(value) || value < 1) throw new KnowledgeResourceMappingError('MAPPING_INPUT_INVALID', 400, 'expectedRevision must be a positive integer');
  }

  private isUniqueConflict(error: unknown): boolean { return typeof error === 'object' && error !== null && 'code' in error && (error as { code?: unknown }).code === 'P2002'; }
}

import { createHash } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import {
  deriveCatalogModuleCoverage,
  deriveCatalogPathCoverage,
  type LearningPathCatalogCourseResourceDto,
  type LearningPathCatalogDto,
  type LearningPathCatalogModuleDto,
  type LearningPathCatalogSectionDto,
  type LearningPathCatalogVersionDto,
  type CatalogSelectionSnapshot,
} from '@lms/types';
import { Prisma, type Prisma as PrismaTypes } from '../../../generated/prisma/index.js';
import { PrismaService } from '../../../infrastructure/database/prisma.service.js';
import { fetchPublicCreators } from '../../../infrastructure/clients/auth-client.js';
import { isPublicCourseVisible } from '../../../course/public-course-visibility.js';
import {
  learningPathCatalogInputSchema,
  type LearningPathCatalogInput,
  type ResolvedCatalogComposition,
  type ResolvedCatalogModule,
  type ResolvedCatalogUnitReference,
  validateCatalogInput,
  validateCatalogUnitKnowledge,
} from './learning-path-catalog.validation.js';

const COVERAGE_COPY = {
  SUPPORTED_LIVE: 'Được NexEdu hỗ trợ trong phạm vi O1–O4 v6.',
  PARTIAL: 'Lộ trình có một phần nội dung nền tảng được hỗ trợ; toàn bộ lộ trình chưa được xác nhận hỗ trợ.',
  EXPLORATION: 'Nội dung ở phạm vi khám phá; chưa có nhãn hỗ trợ cho toàn lộ trình.',
  PLANNED: 'Lộ trình đang được lên nội dung và chưa có phần học khả dụng.',
} as const;

type CatalogVersionRecord = PrismaTypes.PlatformLearningPathVersionGetPayload<{ include: { path: true; replacementVersion: true } }>;
export interface AdminLearningPathCatalogVersionSummary {
  id: string;
  version: number;
  status: string;
  title: string;
  updatedAt: string;
  publishedAt: string | null;
  reviewStatus: string;
  reviewedBy: string | null;
  reviewNote: string | null;
}

export interface AdminLearningPathCatalogDto {
  key: string;
  versions: AdminLearningPathCatalogVersionSummary[];
}

export interface AdminLearningPathCatalogVersionDto extends LearningPathCatalogInput {
  id: string;
  version: number;
  status: string;
  updatedAt: string;
  publishedAt: string | null;
  ownerId: string;
  reviewStatus: string;
  reviewedBy: string | null;
  reviewNote: string | null;
  reviewContentHash: string | null;
  contentHash: string | null;
  lifecycleNotice: string | null;
}
type PackReferenceState = {
  status: 'PUBLISHED' | 'RETIRED' | 'WITHDRAWN' | 'UNAVAILABLE';
  notice: string | null;
  replacement: { packVersionId: string; version: number; title: string; unitId: string | null; unitKey: string } | null;
};

function packReferenceKey(reference: { packVersionId: string; unitId: string }): string {
  return `${reference.packVersionId}\u0000${reference.unitId}`;
}

export class LearningPathCatalogError extends Error {
  constructor(readonly code: 'NOT_FOUND' | 'CONFLICT' | 'INVALID' | 'PUBLISH_CONFLICT', message: string) {
    super(message);
    this.name = 'LearningPathCatalogError';
  }
}

@Injectable()
export class LearningPathCatalogService {
  constructor(private readonly prisma: PrismaService) {}

  async listAdmin(): Promise<AdminLearningPathCatalogDto[]> {
    const paths = await this.prisma.platformLearningPath.findMany({
      orderBy: { key: 'asc' },
      include: { versions: { orderBy: { version: 'desc' } } },
    });
    return paths.map((path) => ({
      key: path.key,
      versions: path.versions.map((version) => ({
        id: version.id,
        version: version.version,
        status: version.status,
        title: version.title,
        updatedAt: version.updatedAt.toISOString(),
        publishedAt: version.publishedAt?.toISOString() ?? null,
        reviewStatus: version.reviewStatus,
        reviewedBy: version.reviewedBy,
        reviewNote: version.reviewNote,
      })),
    }));
  }

  async getAdminVersion(key: string, versionId: string): Promise<AdminLearningPathCatalogVersionDto | null> {
    const version = await this.prisma.platformLearningPathVersion.findFirst({
      where: { id: versionId, path: { key } },
      include: { path: true },
    });
    if (!version) return null;
    return {
      ...this.readVersionInput(key, version),
      id: version.id,
      version: version.version,
      status: version.status,
      updatedAt: version.updatedAt.toISOString(),
      publishedAt: version.publishedAt?.toISOString() ?? null,
      ownerId: version.ownerId,
      reviewStatus: version.reviewStatus,
      reviewedBy: version.reviewedBy,
      reviewNote: version.reviewNote,
      reviewContentHash: version.reviewContentHash,
      contentHash: version.contentHash,
      lifecycleNotice: version.lifecycleNotice,
    };
  }

  async list(traceId?: string): Promise<LearningPathCatalogDto[]> {
    const paths = await this.prisma.platformLearningPath.findMany({
      where: { versions: { some: { status: 'PUBLISHED' } } },
      orderBy: { key: 'asc' },
      include: { versions: { where: { status: 'PUBLISHED' }, orderBy: { version: 'desc' }, take: 1, include: { path: true, replacementVersion: true } } },
    });
    const versions = paths.flatMap((path) => path.versions);
    const [resources, packReferences] = await Promise.all([
      this.resolveCourseResources(versions, traceId),
      this.resolvePackReferences(versions),
    ]);
    return paths.flatMap((path) => {
      const version = path.versions[0];
      if (!version) return [];
      const dto = this.toDto(path.key, version, resources, packReferences);
      return dto.version.sections.some((section) => section.modules.some((module) => module.canStart)) ? [dto] : [];
    });
  }

  async get(key: string, version?: number, traceId?: string): Promise<LearningPathCatalogDto | null> {
    const record = await this.prisma.platformLearningPathVersion.findFirst({
      where: { path: { key }, status: version ? { in: ['PUBLISHED', 'RETIRED', 'WITHDRAWN'] } : 'PUBLISHED', ...(version ? { version } : {}) },
      orderBy: { version: 'desc' },
      include: { path: true, replacementVersion: true },
    });
    if (!record) return null;
    const [resources, packReferences] = await Promise.all([
      this.resolveCourseResources([record], traceId),
      this.resolvePackReferences([record]),
    ]);
    return this.toDto(key, record, resources, packReferences);
  }

  /** Resolve one immutable catalog version for Learning's saved-selection boundary. */
  async getSelectionSnapshot(versionId: string): Promise<CatalogSelectionSnapshot | null> {
    const record = await this.prisma.platformLearningPathVersion.findUnique({
      where: { id: versionId },
      include: { path: true, replacementVersion: true },
    });
    if (!record || !['PUBLISHED', 'RETIRED', 'WITHDRAWN'].includes(record.status)) return null;

    const status = catalogStatus(record.status);
    const composition = record.composition as unknown as ResolvedCatalogComposition;
    const selection = composition?.selection;
    const snapshot: CatalogSelectionSnapshot = {
      schemaVersion: 1,
      catalogVersionId: record.id,
      catalogKey: record.path.key,
      catalogVersion: record.version,
      title: record.title,
      mode: selection?.mode === 'INTERVIEW' ? 'INTERVIEW' : 'KNOWLEDGE',
      ...(selection?.topicKey ? { topicKey: selection.topicKey } : {}),
      ...(selection?.roleKey ? { roleKey: selection.roleKey } : {}),
      compositionHash: record.contentHash ?? createHash('sha256').update(JSON.stringify(record.composition)).digest('hex'),
      status,
      notice: record.lifecycleNotice,
      modules: [],
    };
    // Withdrawn catalog versions keep lifecycle metadata only; do not return
    // their stored composition through this internal boundary.
    if (status === 'WITHDRAWN') return snapshot;

    const packReferences = await this.resolvePackReferences([record]);
    const dto = this.toDto(record.path.key, record, new Map(), packReferences);
    snapshot.modules = dto.version.sections.flatMap((section) => section.modules.map((module) => ({
      key: module.key,
      title: module.title,
      order: module.order,
      prerequisites: module.prerequisites,
      references: module.references.map((reference) => ({
        packVersionId: reference.packVersionId,
        unitId: reference.unitId,
        unitKey: reference.unitKey,
      })),
      canStart: ['PUBLISHED', 'RETIRED'].includes(status)
        && module.references.length > 0
        && module.references.every((reference) => reference.status === 'PUBLISHED' || reference.status === 'RETIRED'),
    })));
    return snapshot;
  }

  async createDraft(input: unknown, ownerId: string): Promise<{ id: string; key: string; version: number; updatedAt: string }> {
    const parsed = this.parseInput(input);
    try {
      return await this.prisma.$transaction(async (tx) => {
        const path = await tx.platformLearningPath.create({ data: { key: parsed.key, ownerId } });
        const version = await tx.platformLearningPathVersion.create({ data: this.versionCreateData(path.id, ownerId, 1, parsed) });
        return { id: version.id, key: path.key, version: version.version, updatedAt: version.updatedAt.toISOString() };
      }, { isolationLevel: 'Serializable' });
    } catch (error) {
      if (isUniqueConflict(error)) throw new LearningPathCatalogError('CONFLICT', 'Mã Learning Path đã tồn tại');
      throw error;
    }
  }

  async createNextDraft(key: string, ownerId: string): Promise<{ id: string; key: string; version: number; updatedAt: string }> {
    return this.prisma.$transaction(async (tx) => {
      const path = await tx.platformLearningPath.findUnique({ where: { key }, include: { versions: { orderBy: { version: 'desc' }, take: 1 } } });
      if (!path) throw new LearningPathCatalogError('NOT_FOUND', 'Learning Path không tồn tại');
      const source = path.versions[0];
      if (!source || source.status === 'DRAFT') throw new LearningPathCatalogError('CONFLICT', 'Cần có phiên bản đã phát hành trước khi tạo bản kế tiếp');
      const draft = await tx.platformLearningPathVersion.create({
        data: {
          pathId: path.id,
          ownerId,
          version: source.version + 1,
          title: source.title,
          titleVi: source.titleVi,
          description: source.description,
          aliases: asInputJson(source.aliases),
          audience: asInputJson(source.audience),
          prerequisites: asInputJson(source.prerequisites),
          outcomes: asInputJson(source.outcomes),
          technologyKeys: asInputJson(source.technologyKeys),
          composition: toDraftComposition(source.composition) as PrismaTypes.InputJsonValue,
        },
      });
      return { id: draft.id, key, version: draft.version, updatedAt: draft.updatedAt.toISOString() };
    }, { isolationLevel: 'Serializable' });
  }

  async updateDraft(key: string, versionId: string, expectedUpdatedAt: string, input: unknown): Promise<{ id: string; version: number; updatedAt: string }> {
    const parsed = this.parseInput({ ...(input as Record<string, unknown>), key });
    const expected = new Date(expectedUpdatedAt);
    if (!Number.isFinite(expected.getTime())) throw new LearningPathCatalogError('INVALID', 'Thời điểm phiên bản không hợp lệ');
    const current = await this.prisma.platformLearningPathVersion.findFirst({ where: { id: versionId, path: { key }, status: 'DRAFT' } });
    if (!current) throw new LearningPathCatalogError('NOT_FOUND', 'Bản nháp Learning Path không tồn tại');
    if (current.updatedAt.getTime() !== expected.getTime()) throw new LearningPathCatalogError('PUBLISH_CONFLICT', 'Bản nháp đã thay đổi. Tải lại trước khi lưu.');
    const result = await this.prisma.platformLearningPathVersion.updateMany({
      where: { id: versionId, pathId: current.pathId, status: 'DRAFT', updatedAt: expected },
      data: this.versionUpdateData(parsed),
    });
    if (result.count !== 1) throw new LearningPathCatalogError('PUBLISH_CONFLICT', 'Bản nháp đã thay đổi. Tải lại trước khi lưu.');
    const updated = await this.prisma.platformLearningPathVersion.findUniqueOrThrow({ where: { id: versionId } });
    return { id: updated.id, version: updated.version, updatedAt: updated.updatedAt.toISOString() };
  }

  async reviewDraft(key: string, versionId: string, expectedUpdatedAt: string, reviewerId: string, decision: 'APPROVED' | 'REJECTED', note: string): Promise<{ id: string; version: number; reviewStatus: string; updatedAt: string }> {
    const expected = new Date(expectedUpdatedAt);
    if (!Number.isFinite(expected.getTime())) throw new LearningPathCatalogError('INVALID', 'Thời điểm phiên bản không hợp lệ');
    const current = await this.prisma.platformLearningPathVersion.findFirst({ where: { id: versionId, path: { key }, status: 'DRAFT', updatedAt: expected } });
    if (!current) throw new LearningPathCatalogError('PUBLISH_CONFLICT', 'Bản nháp không tồn tại hoặc đã thay đổi');
    if (current.ownerId === reviewerId) throw new LearningPathCatalogError('INVALID', 'Tác giả không thể đánh giá bản nháp của chính mình');
    if (note.trim().length < 10 || note.trim().length > 2000) throw new LearningPathCatalogError('INVALID', 'Ghi chú đánh giá cần từ 10 đến 2000 ký tự');
    const input = this.readVersionInput(key, current);
    const errors = validateCatalogInput(input);
    if (errors.length > 0) throw new LearningPathCatalogError('INVALID', errors.join('; '));
    const reviewContentHash = createHash('sha256').update(JSON.stringify(input)).digest('hex');
    const result = await this.prisma.platformLearningPathVersion.updateMany({
      where: { id: versionId, pathId: current.pathId, status: 'DRAFT', updatedAt: expected },
      data: { reviewStatus: decision, reviewedBy: reviewerId, reviewedAt: new Date(), reviewNote: note, reviewContentHash },
    });
    if (result.count !== 1) throw new LearningPathCatalogError('PUBLISH_CONFLICT', 'Bản nháp đã thay đổi trong lúc đánh giá');
    const updated = await this.prisma.platformLearningPathVersion.findUniqueOrThrow({ where: { id: versionId } });
    return { id: updated.id, version: updated.version, reviewStatus: updated.reviewStatus, updatedAt: updated.updatedAt.toISOString() };
  }

  async withdrawVersion(key: string, versionId: string, expectedUpdatedAt: string, reason: string, replacementVersion?: number): Promise<{ id: string; version: number; status: string }> {
    const expected = new Date(expectedUpdatedAt);
    if (!Number.isFinite(expected.getTime()) || reason.trim().length < 10 || reason.trim().length > 2000) throw new LearningPathCatalogError('INVALID', 'Cần thời điểm phiên bản và lý do rút hợp lệ');
    return this.prisma.$transaction(async (tx) => {
      const current = await tx.platformLearningPathVersion.findFirst({ where: { id: versionId, path: { key }, status: 'PUBLISHED', updatedAt: expected } });
      if (!current) throw new LearningPathCatalogError('PUBLISH_CONFLICT', 'Phiên bản không tồn tại hoặc đã thay đổi');
      const replacement = replacementVersion === undefined ? null : await tx.platformLearningPathVersion.findFirst({ where: { pathId: current.pathId, version: replacementVersion, status: 'PUBLISHED' } });
      if (replacementVersion !== undefined && !replacement) throw new LearningPathCatalogError('INVALID', 'Phiên bản thay thế phải được phát hành trong cùng Learning Path');
      if (replacement?.id === current.id) throw new LearningPathCatalogError('INVALID', 'Phiên bản thay thế phải khác phiên bản đang rút');
      const update = await tx.platformLearningPathVersion.updateMany({
        where: { id: current.id, status: 'PUBLISHED', updatedAt: expected },
        data: { status: 'WITHDRAWN', lifecycleNotice: reason.trim(), replacementVersionId: replacement?.id ?? null },
      });
      if (update.count !== 1) throw new LearningPathCatalogError('PUBLISH_CONFLICT', 'Phiên bản đã thay đổi trong lúc rút');
      return { id: current.id, version: current.version, status: 'WITHDRAWN' };
    }, { isolationLevel: 'Serializable' });
  }

  async publishDraft(key: string, versionId: string, expectedUpdatedAt: string): Promise<{ id: string; key: string; version: number; status: string; coverage: LearningPathCatalogVersionDto['coverage'] }> {
    const expected = new Date(expectedUpdatedAt);
    if (!Number.isFinite(expected.getTime())) throw new LearningPathCatalogError('INVALID', 'Thời điểm phiên bản không hợp lệ');
    try {
      const published = await this.prisma.$transaction(async (tx) => {
        const draft = await tx.platformLearningPathVersion.findFirst({ where: { id: versionId, path: { key }, status: 'DRAFT', updatedAt: expected }, include: { path: true } });
        if (!draft) throw new LearningPathCatalogError('PUBLISH_CONFLICT', 'Bản nháp không tồn tại hoặc đã thay đổi');
        const input = this.readVersionInput(key, draft);
        const reviewContentHash = createHash('sha256').update(JSON.stringify(input)).digest('hex');
        if (draft.reviewStatus !== 'APPROVED' || draft.reviewContentHash !== reviewContentHash) {
          throw new LearningPathCatalogError('INVALID', 'Cần đánh giá APPROVED trên đúng nội dung bản nháp trước khi phát hành');
        }
        const graphErrors = validateCatalogInput(input);
        if (graphErrors.length > 0) throw new LearningPathCatalogError('INVALID', graphErrors.join('; '));
        const composition = await this.resolveAndValidateComposition(tx, input);
        const coverage = this.coverageFor(composition);
        const publishedAt = new Date();
        const contentHash = createHash('sha256').update(JSON.stringify({ ...input, composition })).digest('hex');
        const update = await tx.platformLearningPathVersion.updateMany({
          where: { id: versionId, pathId: draft.pathId, status: 'DRAFT', updatedAt: expected },
          data: { status: 'PUBLISHED', composition: composition as unknown as PrismaTypes.InputJsonValue, coverage: coverage as unknown as PrismaTypes.InputJsonValue, contentHash, publishedAt },
        });
        if (update.count !== 1) throw new LearningPathCatalogError('PUBLISH_CONFLICT', 'Bản nháp đã thay đổi trong lúc phát hành');
        await tx.platformLearningPathVersion.updateMany({
          where: { pathId: draft.pathId, id: { not: versionId }, status: 'PUBLISHED' },
          data: { status: 'RETIRED', replacementVersionId: versionId },
        });
        return tx.platformLearningPathVersion.findUniqueOrThrow({ where: { id: versionId }, include: { path: true, replacementVersion: true } });
      }, { isolationLevel: 'Serializable' });
        const dto = this.toDto(key, published, new Map(), new Map());
      return { id: published.id, key, version: published.version, status: published.status, coverage: dto.version.coverage };
    } catch (error) {
      if (error instanceof LearningPathCatalogError) throw error;
      if (isUniqueConflict(error)) throw new LearningPathCatalogError('CONFLICT', 'Phiên bản lộ trình bị tạo đồng thời. Tải lại và thử lại.');
      if (typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2034') {
        throw new LearningPathCatalogError('PUBLISH_CONFLICT', 'Phiên bản lộ trình đã thay đổi đồng thời. Tải lại và thử lại.');
      }
      throw error;
    }
  }

  private parseInput(input: unknown): LearningPathCatalogInput {
    const parsed = learningPathCatalogInputSchema.safeParse(input);
    if (!parsed.success) throw new LearningPathCatalogError('INVALID', parsed.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`).join('; '));
    const errors = validateCatalogInput(parsed.data);
    if (errors.length > 0) throw new LearningPathCatalogError('INVALID', errors.join('; '));
    return parsed.data;
  }

  private versionCreateData(pathId: string, ownerId: string, version: number, input: LearningPathCatalogInput): PrismaTypes.PlatformLearningPathVersionCreateInput {
    return {
      path: { connect: { id: pathId } }, ownerId, version, title: input.title, titleVi: input.titleVi ?? null,
      description: input.description, aliases: input.aliases, audience: input.audience, prerequisites: input.prerequisites,
      outcomes: input.outcomes, technologyKeys: input.technologyKeys,
      composition: { ...(input.selection ? { selection: input.selection } : {}), sections: input.sections } as PrismaTypes.InputJsonValue,
    };
  }

  private versionUpdateData(input: LearningPathCatalogInput): PrismaTypes.PlatformLearningPathVersionUpdateManyMutationInput {
    return {
      title: input.title, titleVi: input.titleVi ?? null, description: input.description, aliases: input.aliases as PrismaTypes.InputJsonValue,
      audience: input.audience as PrismaTypes.InputJsonValue, prerequisites: input.prerequisites as PrismaTypes.InputJsonValue,
      outcomes: input.outcomes as PrismaTypes.InputJsonValue, technologyKeys: input.technologyKeys as PrismaTypes.InputJsonValue,
      composition: { ...(input.selection ? { selection: input.selection } : {}), sections: input.sections } as PrismaTypes.InputJsonValue, coverage: {} as PrismaTypes.InputJsonValue,
      reviewStatus: 'PENDING', reviewedBy: null, reviewedAt: null, reviewNote: null, reviewContentHash: null,
    };
  }

  private readVersionInput(key: string, record: { title: string; titleVi: string | null; description: string; aliases: PrismaTypes.JsonValue; audience: PrismaTypes.JsonValue; prerequisites: PrismaTypes.JsonValue; outcomes: PrismaTypes.JsonValue; technologyKeys: PrismaTypes.JsonValue; composition: PrismaTypes.JsonValue }): LearningPathCatalogInput {
    const storedComposition = record.composition as unknown as { selection?: LearningPathCatalogInput['selection']; sections?: unknown };
    const raw = {
      key, title: record.title, titleVi: record.titleVi, description: record.description, aliases: record.aliases,
      audience: record.audience, prerequisites: record.prerequisites, outcomes: record.outcomes,
      technologyKeys: record.technologyKeys, selection: storedComposition.selection, sections: storedComposition.sections,
    };
    const parsed = learningPathCatalogInputSchema.safeParse(raw);
    if (!parsed.success) throw new LearningPathCatalogError('INVALID', 'Bản nháp có cấu trúc không hợp lệ');
    return parsed.data;
  }

  private async resolveAndValidateComposition(tx: PrismaTypes.TransactionClient, input: LearningPathCatalogInput): Promise<ResolvedCatalogComposition> {
    const versionIds = [...new Set(input.sections.flatMap((section) => section.modules.flatMap((module) => module.references.map((reference) => reference.packVersionId))))];
    const packVersions = await tx.goalLearningPackVersion.findMany({
      where: { id: { in: versionIds } }, include: { pack: true, units: true },
    });
    const optionalCourseReferences = input.sections.flatMap((section) => section.modules.flatMap((module) => module.optionalCourses));
    const optionalCourseVersions = await tx.courseVersion.findMany({
      where: { id: { in: [...new Set(optionalCourseReferences.map((reference) => reference.courseVersionId))] } },
      include: { course: true },
    });
    const courseVersions = new Map(optionalCourseVersions.map((version) => [version.id, version]));
    for (const reference of optionalCourseReferences) {
      const version = courseVersions.get(reference.courseVersionId);
      if (!version || version.courseId !== reference.courseId || version.status !== 'PUBLISHED' || version.course.status !== 'PUBLISHED') {
        throw new LearningPathCatalogError('INVALID', `Course tùy chọn phải trỏ đúng CourseVersion đã phát hành: ${reference.courseVersionId}`);
      }
    }
    const versions = new Map(packVersions.map((version) => [version.id, version]));
    const composition: ResolvedCatalogComposition = { ...(input.selection ? { selection: input.selection } : {}), sections: [] };
    for (const section of input.sections) {
      const resolvedModules: ResolvedCatalogModule[] = [];
      for (const module of section.modules) {
        const references: ResolvedCatalogUnitReference[] = [];
        const referencedUnits: Array<{ key: string; summary: unknown; mentalModel: unknown; examples: unknown; misconceptions: unknown; practiceItems: unknown; sourceReferences: unknown }> = [];
        for (const reference of module.references) {
          const packVersion = versions.get(reference.packVersionId);
          const unit = packVersion?.units.find((candidate) => candidate.key === reference.unitKey);
          if (!packVersion || !unit) throw new LearningPathCatalogError('INVALID', `Thiếu đúng pack version hoặc Unit: ${reference.packVersionId}/${reference.unitKey}`);
          if (packVersion.status !== 'PUBLISHED' || !packVersion.pack.isFoundation) throw new LearningPathCatalogError('INVALID', `Nội dung core phải tham chiếu pack nền tảng đã phát hành: ${packVersion.pack.key} v${packVersion.version}`);
          if (unit.courseId || unit.courseVersionId || unit.lessonVersionId) throw new LearningPathCatalogError('INVALID', `Module core không thể bắt buộc học Course hoặc lesson: ${unit.key}`);
          referencedUnits.push({ key: unit.key, summary: unit.summary, mentalModel: unit.mentalModel, examples: unit.examples, misconceptions: unit.misconceptions, practiceItems: unit.practiceItems, sourceReferences: unit.sourceReferences });
          references.push({ packKey: packVersion.pack.key, packTitle: packVersion.title, packVersion: packVersion.version, packVersionId: packVersion.id, unitId: unit.id, unitKey: unit.key, unitTitle: unit.title });
        }
        if (referencedUnits.length > 0) {
          const knowledgeErrors = validateCatalogUnitKnowledge(referencedUnits, module.key);
          if (knowledgeErrors.length > 0) throw new LearningPathCatalogError('INVALID', knowledgeErrors.join('; '));
        }
        resolvedModules.push({ ...module, references });
      }
      composition.sections.push({ ...section, modules: resolvedModules });
    }
    return composition;
  }

  private coverageFor(composition: ResolvedCatalogComposition): LearningPathCatalogVersionDto['coverage'] {
    const modules = composition.sections.flatMap((section) => section.modules);
    const moduleCoverage = modules.map((module) => this.moduleCoverageStatus(module));
    const status = deriveCatalogPathCoverage(moduleCoverage);
    const supportedModuleCount = moduleCoverage.filter((coverage) => coverage === 'SUPPORTED_LIVE').length;
    return { status, supportedModuleCount, totalModuleCount: modules.length, freeCore: true, note: COVERAGE_COPY[status] };
  }

  private moduleCoverageInput(module: ResolvedCatalogModule) {
    const uniquePack = module.references.length > 0 && module.references.every((reference) => reference.packVersionId === module.references[0].packVersionId);
    return {
      packKey: uniquePack ? module.references[0].packKey : '',
      packVersion: uniquePack ? module.references[0].packVersion : -1,
      foundationOwned: uniquePack,
      unitKeys: module.references.map((reference) => reference.unitKey),
    };
  }

  private moduleCoverageStatus(
    module: ResolvedCatalogModule,
  ) {
    if (module.references.length === 0) return 'PLANNED' as const;
    return deriveCatalogModuleCoverage(this.moduleCoverageInput(module));
  }

  private toDto(
    key: string,
    record: CatalogVersionRecord,
    resources: Map<string, LearningPathCatalogCourseResourceDto>,
    packReferences: Map<string, PackReferenceState>,
  ): LearningPathCatalogDto {
    const composition = record.composition as unknown as ResolvedCatalogComposition;
    const safeSections = Array.isArray(composition?.sections) ? composition.sections : [];
    const modules = safeSections.flatMap((section) => section.modules ?? []);
    const moduleCoverage = new Map(modules.map((module) => {
      if (module.references.length === 0) return [module.key, 'PLANNED' as const];
      const lifecycleAvailable = module.references.every((reference) => ['PUBLISHED', 'RETIRED'].includes(packReferences.get(packReferenceKey(reference))?.status ?? ''));
      return [module.key, lifecycleAvailable ? this.moduleCoverageStatus(module) : 'EXPLORATION' as const];
    }));
    const sectionDtos: LearningPathCatalogSectionDto[] = safeSections
      .map((section) => ({
        key: section.key, title: section.title, summary: section.summary, order: section.order, prerequisites: section.prerequisites,
        modules: (section.modules ?? []).map((module): LearningPathCatalogModuleDto => {
          const references = module.references.map((reference) => ({ ...reference, ...(packReferences.get(packReferenceKey(reference)) ?? { status: 'UNAVAILABLE' as const, notice: 'Không tìm thấy đúng phiên bản pack.', replacement: null }) }));
          return {
          key: module.key, title: module.title, summary: module.summary, order: module.order, estimatedMinutes: module.estimatedMinutes,
          prerequisites: module.prerequisites, coverage: moduleCoverage.get(module.key) ?? 'EXPLORATION',
          canStart: record.status === 'PUBLISHED' && references.length > 0 && references.every((reference) => reference.status === 'PUBLISHED' || reference.status === 'RETIRED'),
          learnMore: module.learnMore, references, optionalCourses: module.optionalCourses.map((course) => resources.get(course.courseVersionId) ?? {
            courseId: course.courseId, slug: null, courseVersionId: course.courseVersionId, courseVersion: null, title: null, description: null,
            creatorName: null, price: null, currency: 'VND', availability: 'UNAVAILABLE', access: 'UNKNOWN', reason: course.reason, outcomeKeys: course.outcomeKeys,
          }),
        }}),
      }))
      .sort((left, right) => left.order - right.order || left.key.localeCompare(right.key));
    for (const section of sectionDtos) section.modules.sort((left, right) => left.order - right.order || left.key.localeCompare(right.key));
    const allCoverage = [...moduleCoverage.values()];
    const status = deriveCatalogPathCoverage(allCoverage);
    return {
      key,
      version: {
        id: record.id, version: record.version, status: catalogStatus(record.status), notice: record.lifecycleNotice,
        replacement: record.replacementVersion ? { id: record.replacementVersion.id, version: record.replacementVersion.version } : null,
        publishedAt: record.publishedAt?.toISOString() ?? null, title: record.title,
        titleVi: record.titleVi, description: record.description, aliases: asStrings(record.aliases), audience: asStrings(record.audience),
        prerequisites: asStrings(record.prerequisites), outcomes: asStrings(record.outcomes), technologyKeys: asStrings(record.technologyKeys),
        selection: composition.selection ?? null,
        coverage: { status, supportedModuleCount: allCoverage.filter((value) => value === 'SUPPORTED_LIVE').length, totalModuleCount: modules.length, freeCore: true, note: COVERAGE_COPY[status] },
        sections: sectionDtos,
      },
    };
  }

  private async resolveCourseResources(records: Array<{ composition: PrismaTypes.JsonValue }>, traceId?: string): Promise<Map<string, LearningPathCatalogCourseResourceDto>> {
    const refs = records.flatMap((record) => {
      const composition = record.composition as unknown as ResolvedCatalogComposition;
      return Array.isArray(composition?.sections) ? composition.sections.flatMap((section) => section.modules.flatMap((module) => module.optionalCourses ?? [])) : [];
    });
    const versionIds = [...new Set(refs.map((reference) => reference.courseVersionId))];
    if (versionIds.length === 0) return new Map();
    const [versions, creatorProjection] = await Promise.all([
      this.prisma.courseVersion.findMany({ where: { id: { in: versionIds } }, include: { course: true } }),
      fetchPublicCreators(traceId),
    ]);
    const publiclyApprovedCreatorIds = new Set(creatorProjection.available ? creatorProjection.creatorIds : []);
    const creatorIds = [...new Set(versions
      .filter((version) => publiclyApprovedCreatorIds.has(version.course.instructorId))
      .map((version) => version.course.instructorId))];
    const creators = creatorIds.length > 0
      ? await this.prisma.instructorProfile.findMany({ where: { instructorId: { in: creatorIds } }, select: { instructorId: true, displayName: true } })
      : [];
    const creatorNames = new Map(creators.map((creator) => [creator.instructorId, creator.displayName]));
    const byId = new Map(versions.map((version) => [version.id, version]));
    return new Map(refs.map((reference) => {
      const version = byId.get(reference.courseVersionId);
      const matchesCourse = version?.courseId === reference.courseId;
      const creatorApproved = Boolean(version && publiclyApprovedCreatorIds.has(version.course.instructorId));
      const available = Boolean(matchesCourse && version?.status === 'PUBLISHED' && isPublicCourseVisible(version.course) && creatorApproved);
      const price = available && version ? Number(version.price) : null;
      return [reference.courseVersionId, {
        courseId: reference.courseId, courseVersionId: reference.courseVersionId,
        slug: available && version ? version.course.slug : null,
        courseVersion: available && version ? version.versionNumber : null,
        title: available && version ? version.title : null, description: available && version ? version.description : null,
        creatorName: available && version ? creatorNames.get(version.course.instructorId) ?? null : null,
        price, currency: 'VND' as const, availability: available ? 'AVAILABLE' as const : 'UNAVAILABLE' as const,
        access: available ? (price === 0 ? 'FREE' as const : 'PAID' as const) : 'UNKNOWN' as const,
        reason: reference.reason, outcomeKeys: reference.outcomeKeys,
      } satisfies LearningPathCatalogCourseResourceDto];
    }));
  }

  private async resolvePackReferences(records: Array<{ composition: PrismaTypes.JsonValue }>): Promise<Map<string, PackReferenceState>> {
    const refs = records.flatMap((record) => {
      const composition = record.composition as unknown as ResolvedCatalogComposition;
      return Array.isArray(composition?.sections) ? composition.sections.flatMap((section) => section.modules.flatMap((module) => module.references ?? [])) : [];
    });
    const versionIds = [...new Set(refs.map((reference) => reference.packVersionId))];
    if (versionIds.length === 0) return new Map();
    const versions = await this.prisma.goalLearningPackVersion.findMany({
      where: { id: { in: versionIds } },
        include: { replacementVersion: { select: { id: true, version: true, title: true, units: { select: { id: true, key: true } } } }, units: { select: { id: true, key: true } } },
    });
    const byId = new Map(versions.map((version) => [version.id, version]));
    return new Map(refs.map((reference) => {
      const version = byId.get(reference.packVersionId);
      const unit = version?.units.find((candidate) => candidate.id === reference.unitId && candidate.key === reference.unitKey);
      return [packReferenceKey(reference), version && unit ? {
        status: version.status === 'PUBLISHED' || version.status === 'RETIRED' || version.status === 'WITHDRAWN' ? version.status : 'UNAVAILABLE',
        notice: version.withdrawalReason ?? (version.status === 'RETIRED' ? 'Bản này đã được thay thế; lịch sử vẫn ghim đúng nội dung.' : null),
        replacement: version.replacementVersion ? {
          packVersionId: version.replacementVersion.id, version: version.replacementVersion.version, title: version.replacementVersion.title,
          unitId: version.replacementVersion.units.find((replacementUnit) => replacementUnit.key === reference.unitKey)?.id ?? null,
          unitKey: reference.unitKey,
        } : null,
      } : { status: 'UNAVAILABLE' as const, notice: 'Không tìm thấy đúng phiên bản pack hoặc Unit.', replacement: null }];
    }));
  }
}

function asStrings(value: PrismaTypes.JsonValue): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
}

function asInputJson(value: PrismaTypes.JsonValue): PrismaTypes.InputJsonValue | typeof Prisma.JsonNull {
  return value === null ? Prisma.JsonNull : value as PrismaTypes.InputJsonValue;
}

function toDraftComposition(value: PrismaTypes.JsonValue): PrismaTypes.InputJsonValue {
  const resolved = value as unknown as ResolvedCatalogComposition;
  const sections = (resolved.sections ?? []).map((section) => ({
    ...section,
    modules: section.modules.map((module) => ({
      ...module,
      references: module.references.map(({ packVersionId, unitKey }) => ({ packVersionId, unitKey })),
    })),
  }));
  return { ...(resolved.selection ? { selection: resolved.selection } : {}), sections } as unknown as PrismaTypes.InputJsonValue;
}

function isUniqueConflict(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002';
}

function catalogStatus(value: string): 'PUBLISHED' | 'RETIRED' | 'WITHDRAWN' {
  return value === 'RETIRED' || value === 'WITHDRAWN' ? value : 'PUBLISHED';
}

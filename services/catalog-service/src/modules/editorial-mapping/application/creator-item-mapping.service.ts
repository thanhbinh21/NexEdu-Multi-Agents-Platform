import { Injectable } from '@nestjs/common';
import type {
  CreatorItemMappingDto,
  CreatorItemMappingInput,
  CreatorResourceSelector,
  ReviewCreatorItemMappingInput,
  UpdateCreatorItemMappingInput,
  WithdrawCreatorItemMappingInput,
  RoadmapItemResourceMapping,
  RoadmapResource,
  RoadmapSource,
} from '@lms/types';
import {
  creatorResourceId,
  creatorSelectorKey,
  creatorSourceId,
  normalizeCreatorResourceSelector,
  parseCreatorItemMappingInput,
} from '@lms/types';
import { PrismaService } from '../../../infrastructure/database/prisma.service.js';
import { RoadmapService } from '../../roadmap-catalog/application/roadmap.service.js';
import { CreatorContentSnapshotSchema } from '../../curriculum/domain/course-version.validator.js';
import { checkCreatorMutationEligibility } from '../../../infrastructure/clients/auth-client.js';
import { findExistingCreatorCommandReceipt, runCreatorWorkflowCommand } from '../../creator-path/application/creator-workflow-command.js';
import type { Prisma } from '../../../generated/prisma/index.js';

export class CreatorItemMappingError extends Error {
  constructor(
    readonly code: string,
    readonly statusCode: number,
    message: string,
  ) {
    super(message);
  }
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function normalizeRightsBasis(value: string): string {
  return value.normalize('NFKC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('en-US');
}

function sourceFromRow(row: any): CreatorResourceSelector {
  const value: any = { kind: row.sourceKind, courseVersionId: row.courseVersionId };
  if (row.sourceKind === 'SECTION') value.sectionVersionId = row.sectionVersionId;
  if (row.sourceKind === 'LESSON') value.lessonVersionId = row.lessonVersionId;
  if (row.sourceKind === 'RESOURCE') value.resourceKey = row.resourceKey;
  return normalizeCreatorResourceSelector(value);
}

function toIsoStringSafe(date: unknown): string {
  if (date instanceof Date && !isNaN(date.getTime())) return date.toISOString();
  if (typeof date === 'string' && date.trim().length > 0) {
    const d = new Date(date);
    if (!isNaN(d.getTime())) return d.toISOString();
  }
  return new Date().toISOString();
}

function toDto(row: any): CreatorItemMappingDto {
  return {
    id: row.id,
    courseId: row.courseId,
    courseVersionId: row.courseVersionId,
    creatorId: row.creatorId,
    source: sourceFromRow(row),
    targetItemId: row.targetItemId,
    targetKind: 'ITEM',
    coverage: 'CONTEXT',
    context: row.context,
    outcomeIds: (row.outcomeIds as string[]) || [],
    additionalValue: row.additionalValue ?? null,
    rightsBasis: row.rightsBasis ?? null,
    editorIds: (row.editorIds as string[]) || [],
    revision: row.revision,
    status: row.status,
    reviewReason: row.reviewReason ?? null,
    reviewedBy: row.reviewedBy ?? null,
    reviewedAt: row.reviewedAt ? toIsoStringSafe(row.reviewedAt) : null,
    createdAt: toIsoStringSafe(row.createdAt),
    updatedAt: toIsoStringSafe(row.updatedAt),
  };
}

@Injectable()
export class CreatorItemMappingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly roadmapService: RoadmapService,
  ) {}

  async listResources(creatorId: string, courseId: string, courseVersionId: string): Promise<{
    course: { id: string; title: string };
    courseVersion: { id: string; versionNumber: number };
    resources: Array<{
      key: string;
      kind: 'SECTION' | 'LESSON' | 'RESOURCE';
      title: string;
      selector: CreatorResourceSelector;
      suggestedOutcomes: string[];
      previewText?: string;
    }>;
  }> {
    const version = await this.prisma.courseVersion.findUnique({
      where: { id: courseVersionId },
      include: {
        course: { select: { id: true, title: true, instructorId: true, draftEditorIds: true } },
        sections: {
          orderBy: { order: 'asc' },
          include: {
            lessons: {
              orderBy: { order: 'asc' },
            },
          },
        },
      },
    });

    if (!version || version.course.id !== courseId) {
      throw new CreatorItemMappingError('COURSE_VERSION_NOT_FOUND', 404, 'Course version not found');
    }

    const editors = Array.isArray(version.course.draftEditorIds)
      ? (version.course.draftEditorIds as string[])
      : [];
    if (version.course.instructorId !== creatorId && !editors.includes(creatorId)) {
      throw new CreatorItemMappingError('FORBIDDEN', 403, 'Creator does not own or edit this course');
    }

    const resources: Array<{
      key: string;
      kind: 'SECTION' | 'LESSON' | 'RESOURCE';
      title: string;
      selector: CreatorResourceSelector;
      suggestedOutcomes: string[];
      previewText?: string;
    }> = [];

    for (const section of version.sections ?? []) {
      resources.push({
        key: `section:${section.id}`,
        kind: 'SECTION',
        title: section.title,
        selector: { kind: 'SECTION', courseVersionId, sectionVersionId: section.id },
        suggestedOutcomes: [],
      });

      for (const lesson of section.lessons ?? []) {
        resources.push({
          key: `lesson:${lesson.id}`,
          kind: 'LESSON',
          title: lesson.title,
          selector: { kind: 'LESSON', courseVersionId, lessonVersionId: lesson.id },
          suggestedOutcomes: [],
          previewText: lesson.content ? lesson.content.slice(0, 150) : undefined,
        });
      }
    }

    const parsedContent = CreatorContentSnapshotSchema.safeParse(version.creatorContent);
    if (parsedContent.success && Array.isArray(parsedContent.data.resources)) {
      for (const res of parsedContent.data.resources) {
        resources.push({
          key: `resource:${res.key}`,
          kind: 'RESOURCE',
          title: res.title,
          selector: { kind: 'RESOURCE', courseVersionId, resourceKey: res.key },
          suggestedOutcomes: [],
          previewText: res.description ? res.description.slice(0, 150) : undefined,
        });
      }
    }

    return {
      course: { id: version.course.id, title: version.course.title },
      courseVersion: { id: version.id, versionNumber: version.versionNumber },
      resources,
    };
  }

  async listCreator(
    creatorId: string,
    courseVersionId?: string,
  ): Promise<{ catalogRevision: number; items: CreatorItemMappingDto[]; mappings: CreatorItemMappingDto[] }> {
    const rows = await this.prisma.knowledgeResourceMapping.findMany({
      where: {
        creatorId,
        targetKind: 'ITEM',
        ...(courseVersionId ? { courseVersionId } : {}),
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
    });
    const catalogRevision = await this.roadmapService.getCatalogRevision();
    const dtos = rows.map(toDto);
    return {
      catalogRevision,
      items: dtos,
      mappings: dtos,
    };
  }

  async createProposal(
    actorId: string,
    rawInput: unknown,
    traceId?: string,
  ): Promise<CreatorItemMappingDto & { catalogRevision: number; replayed: boolean }> {
    const body = rawInput as Record<string, unknown> | null;
    if (!body || typeof body.commandId !== 'string' || !UUID_REGEX.test(body.commandId)) {
      throw new CreatorItemMappingError('INVALID_COMMAND_ID', 400, 'Valid UUID commandId is required');
    }
    const commandId = body.commandId;
    const { commandId: _cmd, ...inputPayload } = body;
    let input: CreatorItemMappingInput;
    try {
      input = parseCreatorItemMappingInput(inputPayload);
    } catch (e: any) {
      throw new CreatorItemMappingError('INVALID_INPUT', 400, e.message);
    }

    const eligibility = await checkCreatorMutationEligibility(actorId, 'CREATOR');
    if (!eligibility.allowed) {
      throw new CreatorItemMappingError(
        'CREATOR_NOT_ELIGIBLE',
        eligibility.statusCode,
        eligibility.message || 'Creator is not eligible to propose mappings',
      );
    }

    const version = await this.prisma.courseVersion.findUnique({
      where: { id: input.source.courseVersionId },
      include: {
        course: true,
        sections: { include: { lessons: true } },
      },
    });
    if (!version) {
      throw new CreatorItemMappingError('COURSE_VERSION_NOT_FOUND', 404, 'Course version not found');
    }

    const editors = Array.isArray(version.course.draftEditorIds)
      ? (version.course.draftEditorIds as string[])
      : [];
    if (version.course.instructorId !== actorId && !editors.includes(actorId)) {
      throw new CreatorItemMappingError('FORBIDDEN', 403, 'Creator does not own or edit this course');
    }

    // Validate source within version
    const source = input.source;
    if (source.kind === 'SECTION') {
      const section = version.sections.find((s) => s.id === source.sectionVersionId);
      if (!section) throw new CreatorItemMappingError('SOURCE_NOT_FOUND', 404, 'Section not found in version');
    } else if (source.kind === 'LESSON') {
      const lesson = version.sections.flatMap((s) => s.lessons).find((l) => l.id === source.lessonVersionId);
      if (!lesson) throw new CreatorItemMappingError('SOURCE_NOT_FOUND', 404, 'Lesson not found in version');
    } else if (source.kind === 'RESOURCE') {
      const parsedContent = CreatorContentSnapshotSchema.safeParse(version.creatorContent);
      const res = parsedContent.success
        ? parsedContent.data.resources.find((r) => r.key === source.resourceKey)
        : null;
      if (!res) throw new CreatorItemMappingError('SOURCE_NOT_FOUND', 404, 'Resource not found in version');
    }

    // Validate target item in catalog draft dataset
    const dataset = await this.roadmapService.getDraftDataset();
    const targetItem = dataset.items.find((item) => item.id === input.targetItemId);
    if (!targetItem) {
      throw new CreatorItemMappingError('TARGET_ITEM_NOT_FOUND', 404, 'Roadmap Item not found in canonical catalog');
    }
    const itemOutcomeIds = new Set(targetItem.content.outcomes.map((o) => o.id));
    for (const outcomeId of input.outcomeIds) {
      if (!itemOutcomeIds.has(outcomeId)) {
        throw new CreatorItemMappingError(
          'INVALID_OUTCOME_IDS',
          400,
          `Outcome ${outcomeId} is not an outcome of Item ${input.targetItemId}`,
        );
      }
    }

    if (input.expectedCatalogRevision !== undefined) {
      const currentCatalogRevision = await this.roadmapService.getCatalogRevision();
      if (input.expectedCatalogRevision !== currentCatalogRevision) {
        throw new CreatorItemMappingError(
          'CATALOG_REVISION_MISMATCH',
          409,
          `Catalog revision mismatch: expected ${input.expectedCatalogRevision}, current ${currentCatalogRevision}`,
        );
      }
    }

    const sKey = creatorSelectorKey(input.source);

    const existingReceipt = await findExistingCreatorCommandReceipt(
      this.prisma,
      actorId,
      commandId,
      {
        operation: 'PROPOSE_ITEM_MAPPING',
        subjectType: 'ITEM_MAPPING',
        subjectId: sKey,
        payload: {
          targetItemId: input.targetItemId,
          source: input.source,
          outcomeIds: input.outcomeIds,
          context: input.context,
          additionalValue: input.additionalValue ?? null,
          rightsBasis: input.rightsBasis,
        },
      },
    );
    if (existingReceipt) {
      const catalogRevision = await this.roadmapService.getCatalogRevision();
      return {
        ...(existingReceipt.result as unknown as CreatorItemMappingDto),
        catalogRevision,
        replayed: true,
      };
    }

    const existing = await this.prisma.knowledgeResourceMapping.findFirst({
      where: {
        targetItemId: input.targetItemId,
        sourceKey: sKey,
      },
    });
    if (existing) {
      throw new CreatorItemMappingError(
        'MAPPING_EXISTS',
        409,
        'This exact resource is already proposed or mapped to the Roadmap Item',
      );
    }

    const existingSourceMapping = await this.prisma.knowledgeResourceMapping.findFirst({
      where: {
        sourceKey: sKey,
        targetItemId: { not: input.targetItemId },
        status: { not: 'WITHDRAWN' },
      },
    });
    if (
      existingSourceMapping &&
      existingSourceMapping.rightsBasis &&
      input.rightsBasis &&
      normalizeRightsBasis(existingSourceMapping.rightsBasis) !== normalizeRightsBasis(input.rightsBasis)
    ) {
      throw new CreatorItemMappingError(
        'RIGHTS_BASIS_CONFLICT',
        409,
        `Source ${sKey} already has rights basis "${existingSourceMapping.rightsBasis}". Sibling item mappings must have matching rights basis.`,
      );
    }

    const catalogRevision = await this.roadmapService.getCatalogRevision();

    return await runCreatorWorkflowCommand(
      this.prisma,
      {
        actorId,
        commandId,
        operation: 'PROPOSE_ITEM_MAPPING',
        subjectType: 'ITEM_MAPPING',
        subjectId: sKey,
        courseId: version.courseId,
        payload: {
          targetItemId: input.targetItemId,
          source: input.source,
          outcomeIds: input.outcomeIds,
          context: input.context,
          additionalValue: input.additionalValue ?? null,
          rightsBasis: input.rightsBasis,
        },
        traceId,
      },
      async (tx: Prisma.TransactionClient) => {
        // Lock course row
        await tx.$queryRaw`SELECT id FROM courses WHERE id = ${version.courseId} FOR UPDATE`;

        // C10: Recheck source-scoped rights after taking the shared Course lock.
        // Preflight checks improve error latency, but cannot protect concurrent proposals.
        const lockedSourceMapping = await tx.knowledgeResourceMapping.findFirst({
          where: {
            sourceKey: sKey,
            targetItemId: { not: input.targetItemId },
            status: { not: 'WITHDRAWN' },
          },
        });
        if (
          lockedSourceMapping?.rightsBasis
          && normalizeRightsBasis(lockedSourceMapping.rightsBasis) !== normalizeRightsBasis(input.rightsBasis)
        ) {
          throw new CreatorItemMappingError(
            'RIGHTS_BASIS_CONFLICT',
            409,
            `Source ${sKey} already has a conflicting rights basis. Sibling item mappings must use the same normalized rights basis.`,
          );
        }

        const row = await tx.knowledgeResourceMapping.create({
          data: {
            courseId: version.courseId,
            courseVersionId: version.id,
            creatorId: actorId,
            sourceKind: input.source.kind,
            sourceKey: sKey,
            sectionVersionId: input.source.kind === 'SECTION' ? input.source.sectionVersionId : null,
            lessonVersionId: input.source.kind === 'LESSON' ? input.source.lessonVersionId : null,
            resourceKey: input.source.kind === 'RESOURCE' ? input.source.resourceKey : null,
            targetItemId: input.targetItemId,
            targetKind: 'ITEM',
            coverage: 'CONTEXT',
            context: input.context,
            outcomeIds: input.outcomeIds,
            additionalValue: input.additionalValue || null,
            rightsBasis: input.rightsBasis,
            editorIds: [actorId],
            revision: 1,
            status: 'PROPOSED',
          },
        });

        const dtoObj = toDto(row);
        const resObj = {
          ...dtoObj,
          catalogRevision,
          result: dtoObj,
        };
        return {
          result: resObj as any,
          fromState: {},
          toState: { status: 'PROPOSED', revision: 1, catalogRevision },
        };
      },
    );
  }

  async updateProposal(
    actorId: string,
    id: string,
    rawInput: unknown,
    traceId?: string,
  ): Promise<CreatorItemMappingDto & { catalogRevision: number; replayed: boolean }> {
    const body = rawInput as UpdateCreatorItemMappingInput | null;
    if (!body || typeof body.commandId !== 'string' || !UUID_REGEX.test(body.commandId)) {
      throw new CreatorItemMappingError('INVALID_COMMAND_ID', 400, 'Valid UUID commandId is required');
    }
    if (!Number.isSafeInteger(body.expectedRevision) || body.expectedRevision < 1) {
      throw new CreatorItemMappingError('INVALID_REVISION', 400, 'expectedRevision is required');
    }
    if (!Number.isSafeInteger(body.expectedCatalogRevision) || body.expectedCatalogRevision < 0) {
      throw new CreatorItemMappingError('INVALID_CATALOG_REVISION', 400, 'expectedCatalogRevision is required');
    }
    if (typeof body.context !== 'string' || body.context.trim().length < 5 || body.context.trim().length > 1000) {
      throw new CreatorItemMappingError('CONTEXT_INVALID', 400, 'Context must be between 5 and 1000 characters');
    }
    if (typeof body.rightsBasis !== 'string' || body.rightsBasis.trim().length < 5 || body.rightsBasis.trim().length > 2000) {
      throw new CreatorItemMappingError('RIGHTS_BASIS_INVALID', 400, 'Rights basis must be between 5 and 2000 characters');
    }
    if (!Array.isArray(body.outcomeIds) || body.outcomeIds.length === 0) {
      throw new CreatorItemMappingError('OUTCOME_IDS_INVALID', 400, 'outcomeIds must be a non-empty array');
    }

    const current = await this.prisma.knowledgeResourceMapping.findUnique({
      where: { id },
    });
    if (!current || current.targetKind !== 'ITEM') {
      throw new CreatorItemMappingError('MAPPING_NOT_FOUND', 404, 'Item mapping not found');
    }

    if (current.creatorId !== actorId) {
      throw new CreatorItemMappingError('FORBIDDEN', 403, 'Only proposal creator can update mapping');
    }

    const existingReceipt = await findExistingCreatorCommandReceipt(
      this.prisma,
      actorId,
      body.commandId,
      {
        operation: 'UPDATE_ITEM_MAPPING',
        subjectType: 'ITEM_MAPPING',
        subjectId: id,
        payload: {
          expectedRevision: body.expectedRevision,
          expectedCatalogRevision: body.expectedCatalogRevision,
          context: body.context.trim(),
          outcomeIds: body.outcomeIds,
          rightsBasis: body.rightsBasis.trim(),
          additionalValue: body.additionalValue?.trim() || null,
        },
      },
    );
    if (existingReceipt) {
      const catalogRevision = await this.roadmapService.getCatalogRevision();
      return {
        ...(existingReceipt.result as unknown as CreatorItemMappingDto),
        catalogRevision,
        replayed: true,
      };
    }

    if (!['PROPOSED', 'CHANGES_REQUESTED'].includes(current.status)) {
      throw new CreatorItemMappingError(
        'INVALID_STATE',
        409,
        `Cannot edit proposal in status ${current.status}; only PROPOSED or CHANGES_REQUESTED can be updated`,
      );
    }

    if (current.revision !== body.expectedRevision) {
      throw new CreatorItemMappingError(
        'REVISION_CONFLICT',
        409,
        `Mapping revision conflict: current ${current.revision}, expected ${body.expectedRevision}`,
      );
    }

    const currentCatalogRevision = await this.roadmapService.getCatalogRevision();
    if (currentCatalogRevision !== body.expectedCatalogRevision) {
      throw new CreatorItemMappingError(
        'REVISION_CONFLICT',
        409,
        `Catalog revision conflict: current ${currentCatalogRevision}, expected ${body.expectedCatalogRevision}`,
      );
    }

    // Validate outcomes against item
    const dataset = await this.roadmapService.getDraftDataset();
    const targetItem = dataset.items.find((item) => item.id === current.targetItemId);
    if (!targetItem) {
      throw new CreatorItemMappingError('TARGET_ITEM_NOT_FOUND', 404, 'Roadmap Item not found in canonical catalog');
    }
    const itemOutcomeIds = new Set(targetItem.content.outcomes.map((o) => o.id));
    for (const outcomeId of body.outcomeIds) {
      if (!itemOutcomeIds.has(outcomeId)) {
        throw new CreatorItemMappingError(
          'INVALID_OUTCOME_IDS',
          400,
          `Outcome ${outcomeId} is not an outcome of Item ${current.targetItemId}`,
        );
      }
    }

    return await runCreatorWorkflowCommand(
      this.prisma,
      {
        actorId,
        commandId: body.commandId,
        operation: 'UPDATE_ITEM_MAPPING',
        subjectType: 'ITEM_MAPPING',
        subjectId: id,
        courseId: current.courseId,
        payload: {
          expectedRevision: body.expectedRevision,
          expectedCatalogRevision: body.expectedCatalogRevision,
          context: body.context.trim(),
          outcomeIds: body.outcomeIds,
          rightsBasis: body.rightsBasis.trim(),
          additionalValue: body.additionalValue?.trim() || null,
        },
        traceId,
      },
      async (tx: Prisma.TransactionClient) => {
        await tx.$queryRaw`SELECT id FROM courses WHERE id = ${current.courseId} FOR UPDATE`;
        await tx.$queryRaw`SELECT id FROM knowledge_resource_mappings WHERE id = ${id} FOR UPDATE`;

        // C03: Re-read mapping under lock and enforce revisions/state
        const lockedMapping = await tx.knowledgeResourceMapping.findUnique({
          where: { id },
        });
        if (!lockedMapping || lockedMapping.targetKind !== 'ITEM') {
          throw new CreatorItemMappingError('MAPPING_NOT_FOUND', 404, 'Item mapping not found');
        }
        if (lockedMapping.creatorId !== actorId) {
          throw new CreatorItemMappingError('FORBIDDEN', 403, 'Only proposal creator can update mapping');
        }
        if (!['PROPOSED', 'CHANGES_REQUESTED'].includes(lockedMapping.status)) {
          throw new CreatorItemMappingError(
            'INVALID_STATE',
            409,
            `Cannot edit proposal in status ${lockedMapping.status}; only PROPOSED or CHANGES_REQUESTED can be updated`,
          );
        }
        if (lockedMapping.revision !== body.expectedRevision) {
          throw new CreatorItemMappingError(
            'REVISION_CONFLICT',
            409,
            `Mapping revision conflict: current ${lockedMapping.revision}, expected ${body.expectedRevision}`,
          );
        }

        const freshCatalogRevision = await this.roadmapService.getCatalogRevision();
        if (freshCatalogRevision !== body.expectedCatalogRevision) {
          throw new CreatorItemMappingError(
            'REVISION_CONFLICT',
            409,
            `Catalog revision conflict: current ${freshCatalogRevision}, expected ${body.expectedCatalogRevision}`,
          );
        }

        // C10: Check sibling rightsBasis consistency
        const sibling = await tx.knowledgeResourceMapping.findFirst({
          where: {
            sourceKey: lockedMapping.sourceKey,
            id: { not: id },
            status: { not: 'WITHDRAWN' },
          },
        });
        if (sibling?.rightsBasis && normalizeRightsBasis(sibling.rightsBasis) !== normalizeRightsBasis(body.rightsBasis)) {
          throw new CreatorItemMappingError(
            'RIGHTS_BASIS_CONFLICT',
            409,
            `Source ${lockedMapping.sourceKey} already has rights basis "${sibling.rightsBasis}". Sibling item mappings must have matching rights basis.`,
          );
        }

        const existingEditors = Array.isArray(lockedMapping.editorIds) ? (lockedMapping.editorIds as string[]) : [];
        const nextEditorIds = existingEditors.includes(actorId) ? existingEditors : [...existingEditors, actorId];

        const updated = await tx.knowledgeResourceMapping.update({
          where: { id },
          data: {
            context: body.context.trim(),
            additionalValue: body.additionalValue?.trim() || null,
            outcomeIds: body.outcomeIds,
            rightsBasis: body.rightsBasis.trim(),
            editorIds: nextEditorIds,
            status: 'PROPOSED',
            reviewReason: null,
            reviewedBy: null,
            reviewedAt: null,
            revision: { increment: 1 },
          },
        });

        const dtoObj = toDto({ ...lockedMapping, ...updated });
        const resObj = {
          ...dtoObj,
          catalogRevision: freshCatalogRevision,
          result: dtoObj,
        };
        return {
          result: resObj as any,
          fromState: { status: lockedMapping.status, revision: lockedMapping.revision },
          toState: { status: 'PROPOSED', revision: updated.revision, catalogRevision: freshCatalogRevision },
        };
      },
    );
  }

  async withdrawProposal(
    actorId: string,
    id: string,
    rawInput: unknown,
    isAdmin = false,
    traceId?: string,
  ): Promise<CreatorItemMappingDto & { catalogRevision: number; replayed: boolean }> {
    const body = rawInput as WithdrawCreatorItemMappingInput | null;
    if (!body || typeof body.commandId !== 'string' || !UUID_REGEX.test(body.commandId)) {
      throw new CreatorItemMappingError('INVALID_COMMAND_ID', 400, 'Valid UUID commandId is required');
    }
    if (!Number.isSafeInteger(body.expectedRevision) || body.expectedRevision < 1) {
      throw new CreatorItemMappingError('INVALID_REVISION', 400, 'expectedRevision is required');
    }
    if (!Number.isSafeInteger(body.expectedCatalogRevision) || body.expectedCatalogRevision < 0) {
      throw new CreatorItemMappingError('INVALID_CATALOG_REVISION', 400, 'expectedCatalogRevision is required');
    }

    const current = await this.prisma.knowledgeResourceMapping.findUnique({
      where: { id },
    });
    if (!current || current.targetKind !== 'ITEM') {
      throw new CreatorItemMappingError('MAPPING_NOT_FOUND', 404, 'Item mapping not found');
    }

    if (!isAdmin && current.creatorId !== actorId) {
      throw new CreatorItemMappingError('FORBIDDEN', 403, 'Only proposal creator or admin can withdraw mapping');
    }

    const existingReceipt = await findExistingCreatorCommandReceipt(
      this.prisma,
      actorId,
      body.commandId,
      {
        operation: 'WITHDRAW_ITEM_MAPPING',
        subjectType: 'ITEM_MAPPING',
        subjectId: id,
        payload: {
          expectedRevision: body.expectedRevision,
          expectedCatalogRevision: body.expectedCatalogRevision,
          reason: body.reason ?? null,
        },
      },
    );
    if (existingReceipt) {
      const catalogRevision = await this.roadmapService.getCatalogRevision();
      return {
        ...(existingReceipt.result as unknown as CreatorItemMappingDto),
        catalogRevision,
        replayed: true,
      };
    }

    if (['WITHDRAWN', 'REJECTED'].includes(current.status)) {
      throw new CreatorItemMappingError(
        'INVALID_STATE',
        409,
        `Cannot withdraw mapping in terminal status ${current.status}`,
      );
    }

    if (current.revision !== body.expectedRevision) {
      throw new CreatorItemMappingError(
        'REVISION_CONFLICT',
        409,
        `Mapping revision conflict: current ${current.revision}, expected ${body.expectedRevision}`,
      );
    }

    const currentCatalogRevision = await this.roadmapService.getCatalogRevision();
    if (currentCatalogRevision !== body.expectedCatalogRevision) {
      throw new CreatorItemMappingError(
        'REVISION_CONFLICT',
        409,
        `Catalog revision conflict: current ${currentCatalogRevision}, expected ${body.expectedCatalogRevision}`,
      );
    }

    return await runCreatorWorkflowCommand(
      this.prisma,
      {
        actorId,
        commandId: body.commandId,
        operation: 'WITHDRAW_ITEM_MAPPING',
        subjectType: 'ITEM_MAPPING',
        subjectId: id,
        courseId: current.courseId,
        payload: {
          expectedRevision: body.expectedRevision,
          expectedCatalogRevision: body.expectedCatalogRevision,
          reason: body.reason ?? null,
        },
        reason: body.reason,
        traceId,
      },
      async (tx: Prisma.TransactionClient) => {
        await tx.$queryRaw`SELECT id FROM courses WHERE id = ${current.courseId} FOR UPDATE`;
        await tx.$queryRaw`SELECT id FROM knowledge_resource_mappings WHERE id = ${id} FOR UPDATE`;

        // C03: Re-read mapping under lock and enforce revisions/state
        const lockedMapping = await tx.knowledgeResourceMapping.findUnique({
          where: { id },
        });
        if (!lockedMapping || lockedMapping.targetKind !== 'ITEM') {
          throw new CreatorItemMappingError('MAPPING_NOT_FOUND', 404, 'Item mapping not found');
        }
        if (!isAdmin && lockedMapping.creatorId !== actorId) {
          throw new CreatorItemMappingError('FORBIDDEN', 403, 'Only proposal creator or admin can withdraw mapping');
        }
        if (['WITHDRAWN', 'REJECTED'].includes(lockedMapping.status)) {
          throw new CreatorItemMappingError(
            'INVALID_STATE',
            409,
            `Cannot withdraw mapping in terminal status ${lockedMapping.status}`,
          );
        }
        if (lockedMapping.revision !== body.expectedRevision) {
          throw new CreatorItemMappingError(
            'REVISION_CONFLICT',
            409,
            `Mapping revision conflict: current ${lockedMapping.revision}, expected ${body.expectedRevision}`,
          );
        }

        const freshCatalogRevision = await this.roadmapService.getCatalogRevision();
        if (freshCatalogRevision !== body.expectedCatalogRevision) {
          throw new CreatorItemMappingError(
            'REVISION_CONFLICT',
            409,
            `Catalog revision conflict: current ${freshCatalogRevision}, expected ${body.expectedCatalogRevision}`,
          );
        }

        let nextCatalogRevision = freshCatalogRevision;
        if (lockedMapping.status === 'APPROVED' && lockedMapping.targetItemId) {
          const resId = creatorResourceId(lockedMapping.sourceKey);
          const unmat = await this.roadmapService.unmaterializeMapping(
            tx,
            body.expectedCatalogRevision,
            actorId,
            { itemId: lockedMapping.targetItemId, resourceId: resId },
          );
          nextCatalogRevision = unmat.newCatalogRevision;
        }

        const updated = await tx.knowledgeResourceMapping.update({
          where: { id },
          data: {
            status: 'WITHDRAWN',
            reviewReason: body.reason?.trim() || lockedMapping.reviewReason,
            revision: { increment: 1 },
          },
        });

        const dtoObj = toDto({ ...lockedMapping, ...updated });
        const resObj = {
          ...dtoObj,
          catalogRevision: nextCatalogRevision,
          result: dtoObj,
        };
        return {
          result: resObj as any,
          fromState: { status: lockedMapping.status, revision: lockedMapping.revision },
          toState: { status: 'WITHDRAWN', revision: updated.revision, catalogRevision: nextCatalogRevision },
        };
      },
    );
  }

  async listAdmin(status?: string): Promise<{ catalogRevision: number; items: CreatorItemMappingDto[]; mappings: CreatorItemMappingDto[] }> {
    const rows = await this.prisma.knowledgeResourceMapping.findMany({
      where: {
        targetKind: 'ITEM',
        ...(status ? { status } : {}),
      },
      orderBy: [{ status: 'asc' }, { createdAt: 'desc' }, { id: 'asc' }],
    });
    const catalogRevision = await this.roadmapService.getCatalogRevision();
    const dtos = rows.map(toDto);
    return {
      catalogRevision,
      items: dtos,
      mappings: dtos,
    };
  }

  async reviewProposal(
    adminId: string,
    id: string,
    rawInput: unknown,
    traceId?: string,
  ): Promise<CreatorItemMappingDto & { catalogRevision: number; replayed: boolean }> {
    const body = rawInput as ReviewCreatorItemMappingInput | null;
    if (!body || typeof body.commandId !== 'string' || !UUID_REGEX.test(body.commandId)) {
      throw new CreatorItemMappingError('INVALID_COMMAND_ID', 400, 'Valid UUID commandId is required');
    }
    if (!Number.isSafeInteger(body.expectedRevision) || body.expectedRevision < 1) {
      throw new CreatorItemMappingError('INVALID_REVISION', 400, 'expectedRevision is required');
    }
    if (!Number.isSafeInteger(body.expectedCatalogRevision) || body.expectedCatalogRevision < 0) {
      throw new CreatorItemMappingError('INVALID_CATALOG_REVISION', 400, 'expectedCatalogRevision is required');
    }
    if (!['APPROVE', 'REQUEST_CHANGES', 'REJECT'].includes(body.decision)) {
      throw new CreatorItemMappingError('INVALID_DECISION', 400, 'decision must be APPROVE, REQUEST_CHANGES, or REJECT');
    }
    if (
      ['REQUEST_CHANGES', 'REJECT'].includes(body.decision) &&
      (typeof body.reason !== 'string' || body.reason.trim().length < 5 || body.reason.trim().length > 2000)
    ) {
      throw new CreatorItemMappingError(
        'INVALID_REASON',
        400,
        'Reason between 5 and 2000 characters is required for REQUEST_CHANGES and REJECT',
      );
    }

    const current = await this.prisma.knowledgeResourceMapping.findUnique({
      where: { id },
    });
    if (!current || current.targetKind !== 'ITEM') {
      throw new CreatorItemMappingError('MAPPING_NOT_FOUND', 404, 'Item mapping not found');
    }

    const existingReceipt = await findExistingCreatorCommandReceipt(
      this.prisma,
      adminId,
      body.commandId,
      {
        operation: 'REVIEW_ITEM_MAPPING',
        subjectType: 'ITEM_MAPPING',
        subjectId: id,
        payload: {
          expectedRevision: body.expectedRevision,
          expectedCatalogRevision: body.expectedCatalogRevision,
          decision: body.decision,
          reason: body.reason?.trim() || null,
        },
      },
    );
    if (existingReceipt) {
      const catalogRevision = await this.roadmapService.getCatalogRevision();
      return {
        ...(existingReceipt.result as unknown as CreatorItemMappingDto),
        catalogRevision,
        replayed: true,
      };
    }

    // Separation of Duties: Admin cannot be creator or editor
    const editors = Array.isArray(current.editorIds) ? (current.editorIds as string[]) : [];
    if (adminId === current.creatorId || editors.includes(adminId)) {
      throw new CreatorItemMappingError(
        'FORBIDDEN_SELF_REVIEW',
        403,
        'Separation of duties: Reviewer cannot be the proposal creator or editor',
      );
    }

    if (current.status !== 'PROPOSED') {
      throw new CreatorItemMappingError(
        'INVALID_STATE',
        409,
        `Cannot review mapping in status ${current.status}; must be PROPOSED`,
      );
    }

    if (current.revision !== body.expectedRevision) {
      throw new CreatorItemMappingError(
        'REVISION_CONFLICT',
        409,
        `Mapping revision conflict: current ${current.revision}, expected ${body.expectedRevision}`,
      );
    }

    const currentCatalogRevision = await this.roadmapService.getCatalogRevision();
    if (currentCatalogRevision !== body.expectedCatalogRevision) {
      throw new CreatorItemMappingError(
        'REVISION_CONFLICT',
        409,
        `Catalog revision conflict: current ${currentCatalogRevision}, expected ${body.expectedCatalogRevision}`,
      );
    }

    return await runCreatorWorkflowCommand(
      this.prisma,
      {
        actorId: adminId,
        commandId: body.commandId,
        operation: 'REVIEW_ITEM_MAPPING',
        subjectType: 'ITEM_MAPPING',
        subjectId: id,
        courseId: current.courseId,
        payload: {
          expectedRevision: body.expectedRevision,
          expectedCatalogRevision: body.expectedCatalogRevision,
          decision: body.decision,
          reason: body.reason?.trim() || null,
        },
        reason: body.reason,
        traceId,
      },
      async (tx: Prisma.TransactionClient) => {
        await tx.$queryRaw`SELECT id FROM courses WHERE id = ${current.courseId} FOR UPDATE`;
        await tx.$queryRaw`SELECT id FROM knowledge_resource_mappings WHERE id = ${id} FOR UPDATE`;

        // C03: Re-read mapping under lock and enforce revisions/state/separation of duties
        const lockedMapping = await tx.knowledgeResourceMapping.findUnique({
          where: { id },
        });
        if (!lockedMapping || lockedMapping.targetKind !== 'ITEM') {
          throw new CreatorItemMappingError('MAPPING_NOT_FOUND', 404, 'Item mapping not found');
        }

        const lockedEditors = Array.isArray(lockedMapping.editorIds) ? (lockedMapping.editorIds as string[]) : [];
        if (adminId === lockedMapping.creatorId || lockedEditors.includes(adminId)) {
          throw new CreatorItemMappingError(
            'FORBIDDEN_SELF_REVIEW',
            403,
            'Separation of duties: Reviewer cannot be the proposal creator or editor',
          );
        }

        if (lockedMapping.status !== 'PROPOSED') {
          throw new CreatorItemMappingError(
            'INVALID_STATE',
            409,
            `Cannot review mapping in status ${lockedMapping.status}; must be PROPOSED`,
          );
        }

        if (lockedMapping.revision !== body.expectedRevision) {
          throw new CreatorItemMappingError(
            'REVISION_CONFLICT',
            409,
            `Mapping revision conflict: current ${lockedMapping.revision}, expected ${body.expectedRevision}`,
          );
        }

        const freshCatalogRevision = await this.roadmapService.getCatalogRevision();
        if (freshCatalogRevision !== body.expectedCatalogRevision) {
          throw new CreatorItemMappingError(
            'REVISION_CONFLICT',
            409,
            `Catalog revision conflict: current ${freshCatalogRevision}, expected ${body.expectedCatalogRevision}`,
          );
        }

        let nextCatalogRevision = freshCatalogRevision;

        if (body.decision === 'APPROVE') {
          const version = await tx.courseVersion.findUnique({
            where: { id: lockedMapping.courseVersionId },
            include: {
              course: true,
              sections: { include: { lessons: true } },
            },
          });
          if (!version || version.status !== 'PUBLISHED' || version.course.status !== 'PUBLISHED') {
            throw new CreatorItemMappingError(
              'SOURCE_NOT_PUBLISHED',
              409,
              'Only a currently published CourseVersion can be approved for catalog materialization',
            );
          }

          const sourceKey = lockedMapping.sourceKey;
          const sourceId = creatorSourceId(sourceKey);
          const resourceId = creatorResourceId(sourceKey);

          let isFree = Number(version.price ?? 0) === 0;
          let resKind: RoadmapResource['kind'] = 'COURSE';
          let resTitle = version.title;

          if (lockedMapping.sourceKind === 'LESSON') {
            const lesson = version.sections.flatMap((s) => s.lessons).find((l) => l.id === lockedMapping.lessonVersionId);
            if (lesson) {
              isFree = isFree || lesson.isFree;
              resKind = lesson.type === 'ARTICLE' ? 'ARTICLE' : 'VIDEO';
              resTitle = lesson.title;
            }
          } else if (lockedMapping.sourceKind === 'SECTION') {
            const section = version.sections.find((s) => s.id === lockedMapping.sectionVersionId);
            if (section) {
              resTitle = section.title;
              resKind = 'COURSE';
            }
          } else if (lockedMapping.sourceKind === 'RESOURCE') {
            const content = CreatorContentSnapshotSchema.safeParse(version.creatorContent);
            const res = content.success ? content.data.resources.find((r) => r.key === lockedMapping.resourceKey) : null;
            if (res) {
              resTitle = res.title;
              resKind = ['ARTICLE', 'VIDEO', 'TUTORIAL', 'DOCUMENTATION', 'COURSE'].includes(res.kind)
                ? (res.kind as any)
                : 'DOCUMENTATION';
            }
          }

          const selector: CreatorResourceSelector =
            lockedMapping.sourceKind === 'SECTION'
              ? { kind: 'SECTION', courseVersionId: version.id, sectionVersionId: lockedMapping.sectionVersionId! }
              : lockedMapping.sourceKind === 'LESSON'
                ? { kind: 'LESSON', courseVersionId: version.id, lessonVersionId: lockedMapping.lessonVersionId! }
                : { kind: 'RESOURCE', courseVersionId: version.id, resourceKey: lockedMapping.resourceKey! };

          // C10: Derive language & level from version snapshot, check shared source useBasis
          const effectiveLanguage = version.language || 'vi';
          const rawLevel = (version.level || '').toUpperCase();
          const effectiveLevel: RoadmapResource['level'] =
            ['BEGINNER', 'INTERMEDIATE', 'ADVANCED'].includes(rawLevel)
              ? (rawLevel as any)
              : 'ALL_LEVELS';

          const currentDraftDataset = await this.roadmapService.getDraftDataset();
          const existingSource = currentDraftDataset.sources.find((s) => s.id === sourceId);
          const proposedUseBasis = lockedMapping.rightsBasis || 'CREATOR_SUBMISSION';
          if (
            existingSource?.useBasis
            && normalizeRightsBasis(existingSource.useBasis) !== normalizeRightsBasis(proposedUseBasis)
          ) {
            throw new CreatorItemMappingError(
              'RIGHTS_BASIS_CONFLICT',
              409,
              `Shared source ${sourceId} already materialized with useBasis "${existingSource.useBasis}", conflicting with proposed "${proposedUseBasis}".`,
            );
          }

          const roadmapSource: RoadmapSource = {
            id: sourceId,
            title: version.title,
            publisher: version.course.title || 'Creator Course',
            url: `/courses/${version.course.slug}`,
            version: String(version.versionNumber ?? 1),
            accessedAt: new Date().toISOString().slice(0, 10),
            useBasis: existingSource?.useBasis || proposedUseBasis,
            language: effectiveLanguage,
            courseReference: {
              courseId: version.courseId,
              courseVersionId: version.id,
              creatorId: lockedMapping.creatorId,
            },
          };

          const roadmapResource: RoadmapResource = isFree
            ? {
                id: resourceId,
                sourceId,
                title: resTitle,
                origin: 'CREATOR',
                kind: resKind,
                language: effectiveLanguage,
                level: effectiveLevel,
                reviewStatus: 'REVIEWED',
                access: 'FREE',
                courseSelector: selector,
                creatorId: lockedMapping.creatorId,
              }
            : {
                id: resourceId,
                sourceId,
                title: resTitle,
                origin: 'CREATOR',
                kind: resKind,
                language: effectiveLanguage,
                level: effectiveLevel,
                reviewStatus: 'REVIEWED',
                access: 'PREMIUM',
                premiumSelector: selector,
                creatorId: lockedMapping.creatorId,
              };

          const itemResourceMapping: RoadmapItemResourceMapping = {
            itemId: lockedMapping.targetItemId!,
            resourceId,
            supports: lockedMapping.context,
            outcomeIds: (lockedMapping.outcomeIds as string[]) || [],
            status: 'REVIEWED',
            ...(lockedMapping.additionalValue ? { additionalValue: lockedMapping.additionalValue } : {}),
          };

          const mat = await this.roadmapService.materializeApprovedMapping(
            tx,
            body.expectedCatalogRevision,
            adminId,
            {
              source: roadmapSource,
              resource: roadmapResource,
              itemResourceMapping,
            },
          );
          nextCatalogRevision = mat.newCatalogRevision;

          const updated = await tx.knowledgeResourceMapping.update({
            where: { id },
            data: {
              status: 'APPROVED',
              reviewReason: body.reason?.trim() || null,
              reviewedBy: adminId,
              reviewedAt: new Date(),
              revision: { increment: 1 },
            },
          });

          const dtoObj = toDto({ ...lockedMapping, ...updated });
          const resObj = {
            ...dtoObj,
            catalogRevision: nextCatalogRevision,
            result: dtoObj,
          };
          return {
            result: resObj as any,
            fromState: { status: lockedMapping.status, revision: lockedMapping.revision },
            toState: { status: 'APPROVED', revision: updated.revision, catalogRevision: nextCatalogRevision },
          };
        }

        const nextStatus = body.decision === 'REQUEST_CHANGES' ? 'CHANGES_REQUESTED' : 'REJECTED';
        const updated = await tx.knowledgeResourceMapping.update({
          where: { id },
          data: {
            status: nextStatus,
            reviewReason: body.reason?.trim() || null,
            reviewedBy: adminId,
            reviewedAt: new Date(),
            revision: { increment: 1 },
          },
        });

        const dtoObj = toDto({ ...lockedMapping, ...updated });
        const resObj = {
          ...dtoObj,
          catalogRevision: nextCatalogRevision,
          result: dtoObj,
        };
        return {
          result: resObj as any,
          fromState: { status: lockedMapping.status, revision: lockedMapping.revision },
          toState: { status: nextStatus, revision: updated.revision, catalogRevision: nextCatalogRevision },
        };
      },
    );
  }
}

import { ConflictException, ForbiddenException, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/index.js';
import { z } from 'zod';
import { checkCreatorMutationEligibility } from '../lib/auth-client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { runCreatorWorkflowCommand, stableJsonStringify } from './creator-workflow-command.js';
import { computeEffectiveCourseMetadata, withCourseDraftLock } from './course-authoring-command.js';
import {
  buildDeterministicMockPatch,
  canonicalMetadataTargets,
  CREATOR_METADATA_MOCK_MODEL,
  CREATOR_METADATA_PROMPT_VERSION,
  CREATOR_METADATA_SCHEMA_VERSION,
  metadataTargetsSchema,
  metadataTextPatchSchema,
  metadataSourceHash,
  metadataTargetKey,
  readMetadataAssistanceConfig,
  type CreatorMetadataTarget,
  type MetadataAssistanceConfig,
} from './creator-metadata-assistance.contract.js';

export interface MetadataAssistanceActor {
  userId: string;
  userRole: string;
  traceId?: string;
}

type ProposalRow = {
  id: string;
  courseId: string;
  actorId: string;
  baseDraftRevision: number;
  sourceHash: string;
  sourceContext: string;
  targets: unknown;
  baseValues: unknown;
  patch: unknown;
  mode: string;
  model: string;
  promptVersion: string;
  schemaVersion: string;
  usage: unknown;
  status: string;
  selectedTargets: unknown;
  appliedDraftRevision: number | null;
  appliedAt: Date | null;
  rejectedAt: Date | null;
  createdAt: Date;
};

function asInputJson(value: unknown): Prisma.InputJsonValue {
  return value as Prisma.InputJsonValue;
}

function asRecord(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
}

function storedTargets(value: unknown): CreatorMetadataTarget[] {
  const targets = metadataTargetsSchema.safeParse(value);
  if (!targets.success) {
    throw new ConflictException('Metadata proposal targets are no longer valid.');
  }
  return canonicalMetadataTargets(targets.data);
}

function storedBaseValues(value: unknown, targets: CreatorMetadataTarget[]): Record<string, string> {
  const parsed = z.record(z.string()).safeParse(value);
  if (!parsed.success) throw new ConflictException('Metadata proposal baseline is no longer valid.');
  const expectedKeys = canonicalMetadataTargets(targets).map(metadataTargetKey);
  if (stableJsonStringify(Object.keys(parsed.data).sort()) !== stableJsonStringify([...expectedKeys].sort())) {
    throw new ConflictException('Metadata proposal baseline does not match its selected fields.');
  }
  return parsed.data;
}

function storedPatch(value: unknown, targets: CreatorMetadataTarget[]) {
  const parsed = metadataTextPatchSchema.safeParse(value);
  if (!parsed.success) throw new ConflictException('Metadata proposal output is no longer valid.');
  const outputTargets: CreatorMetadataTarget[] = [];
  if (parsed.data.courseTitle !== undefined) outputTargets.push({ field: 'courseTitle' });
  if (parsed.data.courseDescription !== undefined) outputTargets.push({ field: 'courseDescription' });
  for (const section of parsed.data.sectionTitles ?? []) {
    outputTargets.push({ field: 'sectionTitle', sectionId: section.sectionId });
  }
  if (stableJsonStringify(canonicalMetadataTargets(outputTargets)) !== stableJsonStringify(canonicalMetadataTargets(targets))) {
    throw new ConflictException('Metadata proposal output does not match its selected fields.');
  }
  return parsed.data;
}

function existingDraftValue(
  metadata: { title: string; description: string | null },
  target: CreatorMetadataTarget,
  chapterTitles: Map<string, string>,
): string {
  if (target.field === 'courseTitle') return metadata.title;
  if (target.field === 'courseDescription') return metadata.description ?? '';
  return chapterTitles.get(target.sectionId) ?? '';
}

function proposedValue(patch: z.infer<typeof metadataTextPatchSchema>, target: CreatorMetadataTarget): string {
  if (target.field === 'courseTitle') return patch.courseTitle ?? '';
  if (target.field === 'courseDescription') return patch.courseDescription ?? '';
  return patch.sectionTitles?.find((section) => section.sectionId === target.sectionId)?.title ?? '';
}

function proposalDto(row: ProposalRow, currentRevision: number) {
  return {
    id: row.id,
    courseId: row.courseId,
    baseDraftRevision: row.baseDraftRevision,
    sourceHash: row.sourceHash,
    context: row.sourceContext,
    targets: row.targets,
    baseValues: row.baseValues,
    patch: row.patch,
    mode: row.mode,
    model: row.model,
    promptVersion: row.promptVersion,
    schemaVersion: row.schemaVersion,
    usage: row.usage,
    status: row.status,
    selectedTargets: row.selectedTargets,
    appliedDraftRevision: row.appliedDraftRevision,
    appliedAt: row.appliedAt,
    rejectedAt: row.rejectedAt,
    createdAt: row.createdAt,
    stale: currentRevision !== row.baseDraftRevision,
    currentRevision,
  };
}

@Injectable()
export class CreatorMetadataAssistanceService {
  constructor(private readonly prisma: PrismaService) {}

  private async authorize(actor: MetadataAssistanceActor): Promise<void> {
    if (!actor.userId || actor.userRole.trim().toUpperCase() !== 'CREATOR') {
      throw new ForbiddenException('Creator metadata assistance requires an active Creator credential.');
    }
    const decision = await checkCreatorMutationEligibility(actor.userId, 'CREATOR', actor.traceId);
    const eligibility = decision.allowed ? decision.eligibility : undefined;
    if (!decision.allowed) {
      if (decision.statusCode === 503) throw new ServiceUnavailableException('Creator eligibility is currently unavailable.');
      throw new ForbiddenException('Creator account or credential is not eligible for metadata assistance.');
    }
    if (
      eligibility?.role !== 'CREATOR'
      || eligibility.accountStatus !== 'ACTIVE'
      || eligibility.eligible !== true
      || eligibility.credentialStatus !== 'ACTIVE'
      || eligibility.credential?.status !== 'ACTIVE'
    ) {
      throw new ForbiddenException('Creator account or credential is not eligible for metadata assistance.');
    }
  }

  private async assertOwnedCourse(courseId: string, actorId: string): Promise<void> {
    const course = await this.prisma.course.findFirst({
      where: { id: courseId, instructorId: actorId },
      select: { id: true },
    });
    if (!course) throw new NotFoundException('Course metadata proposal not found.');
  }

  private assertEnabled(config: MetadataAssistanceConfig): void {
    if (config.invalid) throw new ServiceUnavailableException('Course metadata assistance configuration is invalid.');
    if (!config.available) throw new ServiceUnavailableException('Course metadata assistance is disabled. Manual authoring is still available.');
  }

  async capability(courseId: string, actor: MetadataAssistanceActor) {
    await this.authorize(actor);
    await this.assertOwnedCourse(courseId, actor.userId);
    const config = readMetadataAssistanceConfig();
    return {
      enabled: config.available,
      mode: config.available ? 'mock' as const : 'disabled' as const,
      mockOnly: true,
      message: config.invalid ? 'Metadata assistance configuration is unavailable.'
        : config.available ? 'Deterministic mock. No AI provider is called.'
          : 'Metadata assistance is off. Manual authoring remains available.',
    };
  }

  async list(courseId: string, actor: MetadataAssistanceActor) {
    await this.authorize(actor);
    await this.assertOwnedCourse(courseId, actor.userId);
    const [course, rows] = await Promise.all([
      this.prisma.course.findFirst({ where: { id: courseId, instructorId: actor.userId }, select: { draftRevision: true } }),
      this.prisma.courseMetadataProposal.findMany({
        where: { courseId, actorId: actor.userId },
        orderBy: { createdAt: 'desc' },
        take: 20,
      }),
    ]);
    if (!course) throw new NotFoundException('Course metadata proposal not found.');
    return rows.map((row) => proposalDto(row as ProposalRow, course.draftRevision));
  }

  async read(courseId: string, proposalId: string, actor: MetadataAssistanceActor) {
    await this.authorize(actor);
    await this.assertOwnedCourse(courseId, actor.userId);
    const row = await this.prisma.courseMetadataProposal.findFirst({
      where: { id: proposalId, courseId, actorId: actor.userId },
    }) as ProposalRow | null;
    if (!row) throw new NotFoundException('Course metadata proposal not found.');
    const course = await this.prisma.course.findFirst({
      where: { id: courseId, instructorId: actor.userId },
      select: { draftRevision: true },
    });
    if (!course) throw new NotFoundException('Course metadata proposal not found.');
    return proposalDto(row, course.draftRevision);
  }

  async create(courseId: string, input: {
    commandId: string;
    expectedRevision: number;
    context: string;
    targets: CreatorMetadataTarget[];
  }, actor: MetadataAssistanceActor) {
    await this.authorize(actor);
    await this.assertOwnedCourse(courseId, actor.userId);

    const targets = canonicalMetadataTargets(input.targets);
    const sourceContext = input.context.trim();
    const proposalId = crypto.randomUUID();
    return runCreatorWorkflowCommand(this.prisma, {
      actorId: actor.userId,
      commandId: input.commandId,
      operation: 'COURSE_METADATA_PROPOSAL_CREATE',
      subjectType: 'COURSE_METADATA_PROPOSAL',
      subjectId: courseId,
      courseId,
      payload: { courseId, expectedRevision: input.expectedRevision, sourceContext, targets },
      traceId: actor.traceId,
    }, async (tx) => {
      this.assertEnabled(readMetadataAssistanceConfig());
      const locked = await withCourseDraftLock(tx, courseId, input.expectedRevision, { userId: actor.userId, userRole: actor.userRole });
      if (locked.course.status === 'ARCHIVED') throw new ConflictException('Archived Course drafts cannot receive metadata proposals.');
      const previouslyPublished = locked.course.status === 'PUBLISHED' || (await tx.courseVersion.count({
        where: { courseId, publishedAt: { not: null } },
      })) > 0;
      const effectiveMetadata = computeEffectiveCourseMetadata({
        title: locked.course.title,
        description: locked.course.description,
        thumbnail: locked.course.thumbnail,
        level: locked.course.level,
        categoryId: locked.course.categoryId,
        price: locked.course.price,
        draftPrice: locked.course.draftPrice,
        authoringDraft: locked.course.authoringDraft,
      }, previouslyPublished);
      const requestedSectionIds = targets.flatMap((target) => target.field === 'sectionTitle' ? [target.sectionId] : []);
      const chapters = requestedSectionIds.length
        ? await tx.chapter.findMany({
          where: { id: { in: requestedSectionIds }, courseId, draftRemovedAt: null },
          select: { id: true, title: true },
        })
        : [];
      if (chapters.length !== requestedSectionIds.length) throw new NotFoundException('One or more selected Course sections are unavailable.');
      const titles = new Map(chapters.map(({ id, title }) => [id, title]));
      const baseValues = Object.fromEntries(targets.map((target) => [
        metadataTargetKey(target), existingDraftValue(effectiveMetadata, target, titles),
      ]));
      const sourceHash = metadataSourceHash({
        actorId: actor.userId, courseId, revision: locked.currentRevision, targets, baseValues, context: sourceContext,
      });
      const patch = buildDeterministicMockPatch({ targets, context: sourceContext, baseValues });
      const row = await tx.courseMetadataProposal.create({
        data: {
          id: proposalId,
          courseId,
          actorId: actor.userId,
          baseDraftRevision: locked.currentRevision,
          sourceHash,
          sourceContext,
          targets: asInputJson(targets),
          baseValues: asInputJson(baseValues),
          patch: asInputJson(patch),
          mode: 'mock',
          model: CREATOR_METADATA_MOCK_MODEL,
          promptVersion: CREATOR_METADATA_PROMPT_VERSION,
          schemaVersion: CREATOR_METADATA_SCHEMA_VERSION,
          usage: asInputJson({ providerCalls: 0, inputTokens: 0, outputTokens: 0, cost: 0, mocked: true }),
          status: 'PROPOSED',
        },
      });
      const result = { proposalId: row.id, courseId, status: row.status, draftRevision: locked.currentRevision };
      return {
        result,
        fromState: { revision: locked.currentRevision },
        toState: { revision: locked.currentRevision, proposalStatus: 'PROPOSED', proposalId: row.id },
      };
    });
  }

  async reject(courseId: string, proposalId: string, commandId: string, actor: MetadataAssistanceActor) {
    await this.authorize(actor);
    await this.assertOwnedCourse(courseId, actor.userId);
    await this.assertOwnedProposal(courseId, proposalId, actor.userId);
    return runCreatorWorkflowCommand(this.prisma, {
      actorId: actor.userId,
      commandId,
      operation: 'COURSE_METADATA_PROPOSAL_REJECT',
      subjectType: 'COURSE_METADATA_PROPOSAL',
      subjectId: proposalId,
      courseId,
      payload: { courseId, proposalId, operation: 'REJECT' },
      traceId: actor.traceId,
    }, async (tx) => {
      const proposal = await tx.courseMetadataProposal.findFirst({ where: { id: proposalId, courseId, actorId: actor.userId } });
      if (!proposal) throw new NotFoundException('Course metadata proposal not found.');
      if (proposal.status !== 'PROPOSED') throw new ConflictException('Metadata proposal is already closed.');
      const rejected = await tx.courseMetadataProposal.update({
        where: { id: proposalId },
        data: { status: 'REJECTED', rejectedAt: new Date() },
      });
      const result = { proposalId, courseId, status: rejected.status };
      return { result, fromState: { proposalStatus: proposal.status }, toState: { proposalStatus: rejected.status } };
    });
  }

  async apply(courseId: string, proposalId: string, input: {
    commandId: string;
    expectedRevision: number;
    targets: CreatorMetadataTarget[];
  }, actor: MetadataAssistanceActor) {
    await this.authorize(actor);
    await this.assertOwnedCourse(courseId, actor.userId);
    await this.assertOwnedProposal(courseId, proposalId, actor.userId);
    const targets = canonicalMetadataTargets(input.targets);
    return runCreatorWorkflowCommand(this.prisma, {
      actorId: actor.userId,
      commandId: input.commandId,
      operation: 'COURSE_METADATA_PROPOSAL_APPLY',
      subjectType: 'COURSE_METADATA_PROPOSAL',
      subjectId: proposalId,
      courseId,
      payload: { courseId, proposalId, expectedRevision: input.expectedRevision, targets },
      sourceFingerprint: undefined,
      traceId: actor.traceId,
    }, async (tx) => {
      this.assertEnabled(readMetadataAssistanceConfig());
      const proposal = await tx.courseMetadataProposal.findFirst({ where: { id: proposalId, courseId, actorId: actor.userId } }) as ProposalRow | null;
      if (!proposal) throw new NotFoundException('Course metadata proposal not found.');
      if (proposal.status !== 'PROPOSED') throw new ConflictException('Metadata proposal is already closed.');
      const locked = await withCourseDraftLock(tx, courseId, input.expectedRevision, { userId: actor.userId, userRole: actor.userRole });
      if (locked.course.status === 'ARCHIVED') throw new ConflictException('Archived Course drafts cannot receive metadata proposals.');
      if (input.expectedRevision !== proposal.baseDraftRevision) throw new ConflictException('Metadata proposal was created from an older Course revision. Review the current draft and create a new proposal.');

      const proposalTargets = storedTargets(proposal.targets);
      const targetKeys = new Set(proposalTargets.map(metadataTargetKey));
      if (targets.some((target) => !targetKeys.has(metadataTargetKey(target)))) throw new ConflictException('Apply selection must be a subset of this proposal.');
      const baseValues = storedBaseValues(proposal.baseValues, proposalTargets);
      const patch = storedPatch(proposal.patch, proposalTargets);
      const allSectionIds = proposalTargets.flatMap((target) => target.field === 'sectionTitle' ? [target.sectionId] : []);
      const chapters = allSectionIds.length
        ? await tx.chapter.findMany({ where: { id: { in: allSectionIds }, courseId, draftRemovedAt: null }, select: { id: true, title: true } })
        : [];
      if (chapters.length !== allSectionIds.length) throw new ConflictException('One or more proposed Course sections changed. Create a new proposal from the current draft.');
      const previouslyPublished = locked.course.status === 'PUBLISHED' || (await tx.courseVersion.count({ where: { courseId, publishedAt: { not: null } } })) > 0;
      const effectiveMetadata = computeEffectiveCourseMetadata({
        title: locked.course.title,
        description: locked.course.description,
        thumbnail: locked.course.thumbnail,
        level: locked.course.level,
        categoryId: locked.course.categoryId,
        price: locked.course.price,
        draftPrice: locked.course.draftPrice,
        authoringDraft: locked.course.authoringDraft,
      }, previouslyPublished);
      const chapterTitles = new Map(chapters.map(({ id, title }) => [id, title]));
      const currentTargets = Object.fromEntries(proposalTargets.map((target) => [
        metadataTargetKey(target), existingDraftValue(effectiveMetadata, target, chapterTitles),
      ]));
      const expectedSourceHash = metadataSourceHash({
        actorId: actor.userId,
        courseId,
        revision: proposal.baseDraftRevision,
        targets: proposalTargets,
        baseValues,
        context: proposal.sourceContext,
      });
      if (
        locked.currentRevision !== proposal.baseDraftRevision
        || proposal.sourceHash !== expectedSourceHash
        || stableJsonStringify(currentTargets) !== stableJsonStringify(baseValues)
      ) {
        throw new ConflictException('Course draft changed after this proposal. Compare the latest revision and create a new proposal.');
      }
      if (!targets.some((target) => currentTargets[metadataTargetKey(target)] !== proposedValue(patch, target))) {
        throw new ConflictException('Select at least one proposed field that differs from the saved draft.');
      }

      const sectionPatch = patch.sectionTitles ?? [];
      const nextAuthoringDraft = { ...(locked.course.authoringDraft ?? {}) };
      const selectedCourseTitle = targets.some((target) => target.field === 'courseTitle');
      const selectedCourseDescription = targets.some((target) => target.field === 'courseDescription');
      const selectedSectionIds = new Set(targets.flatMap((target) => target.field === 'sectionTitle' ? [target.sectionId] : []));
      const selectedSectionPatch = sectionPatch.filter(({ sectionId }) => selectedSectionIds.has(sectionId));
      const updateCourse: Prisma.CourseUpdateInput = {
        draftRevision: locked.nextRevision,
        draftEditorIds: locked.editorIds,
      };
      if (selectedCourseTitle || selectedCourseDescription) {
        const proposedTitle = patch.courseTitle;
        const proposedDescription = patch.courseDescription;
        if (previouslyPublished) {
          const previousMetadata = asRecord(nextAuthoringDraft.metadata);
          nextAuthoringDraft.metadata = {
            ...previousMetadata,
            ...(selectedCourseTitle && proposedTitle !== undefined ? { title: proposedTitle } : {}),
            ...(selectedCourseDescription && proposedDescription !== undefined ? { description: proposedDescription } : {}),
          };
          updateCourse.authoringDraft = asInputJson(nextAuthoringDraft);
        } else {
          if (selectedCourseTitle && proposedTitle !== undefined) updateCourse.title = proposedTitle;
          if (selectedCourseDescription && proposedDescription !== undefined) updateCourse.description = proposedDescription;
        }
      }
      await tx.course.update({ where: { id: courseId }, data: updateCourse });
      for (const section of selectedSectionPatch) {
        await tx.chapter.update({ where: { id: section.sectionId }, data: { title: section.title } });
      }
      const updatedProposal = await tx.courseMetadataProposal.update({
        where: { id: proposalId },
        data: {
          status: 'APPLIED',
          selectedTargets: asInputJson(targets),
          appliedDraftRevision: locked.nextRevision,
          appliedAt: new Date(),
        },
      });
      const result = {
        proposalId,
        courseId,
        status: updatedProposal.status,
        appliedDraftRevision: locked.nextRevision,
        selectedTargets: targets,
      };
      return {
        result,
        fromState: { revision: locked.currentRevision, proposalStatus: proposal.status },
        toState: { revision: locked.nextRevision, proposalStatus: updatedProposal.status, selectedTargets: targets },
      };
    });
  }

  private async assertOwnedProposal(courseId: string, proposalId: string, actorId: string): Promise<void> {
    const proposal = await this.prisma.courseMetadataProposal.findFirst({ where: { id: proposalId, courseId, actorId }, select: { id: true } });
    if (!proposal) throw new NotFoundException('Course metadata proposal not found.');
  }
}

import { Controller, Delete, Get, Patch, Post, Put, Req, ServiceUnavailableException, UseGuards } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import type {
  ApiResponse,
  CreatorContentDocument,
  CreatorContentLearningDocument,
  CreatorPathQaContextDto,
  CreatorQaQuestionNoteDto,
  CreatorQaReplyTemplateDto,
  CreatorQaInboxDto,
  QaBusinessState,
  QaHistoryItemDto,
  QaPermissions,
  QaQuestionDto,
  QaQuestionListDto,
  LearnerActivityEventDto,
  LearnerActivityFeedDto,
} from '@lms/types';
import { creatorAllowsDedicatedQa, parseCreatorContentDocument } from '@lms/types';
import { logger } from '@lms/logger';
import { PrismaService } from '../../prisma/prisma.service.js';
import { getCourseById, getLessonById, getCourseVersionById, getCreatorPathPurchaseManifest, getCreatorPathQaContext, getCreatorContentCatalog, getCreatorCourseCatalog, type CourseVersionInfo } from '../../infrastructure/clients/course-client.js';
import { checkCreatorMutationEligibility, getUserDisplayName, getUsersBatch } from '../../infrastructure/clients/auth-client.js';
import { AdminGuard, AuthGuard, InternalGuard, InternalScopes, hashEvidence, readSupportTicketStatus } from '@lms/nestjs-common';
import { type Request, createResponseAdapter } from '../../common/http.js';
import { CompletionService } from './completion.service.js';
import { generateCertificateNumber } from './completion-evaluator.js';
import { computeEvidenceHash, validateLessonCompletionEvidence } from './lesson-evidence.js';
import { enqueueCertificateIssuedOutbox, enqueueQaAnswerCreatedOutbox, enqueueQaFollowUpCreatedOutbox, enqueueQaQuestionCreatedOutbox } from '../../infrastructure/messaging/outbox.js';
import {
  deriveLearnerReportStatus,
  getLearnerAttention,
  matchesLearnerReportFilter,
  normalizeLearnerReportQuery,
} from './learner-report.js';
import { recordLearningJourneyEvent } from '../measurement/learning-journey.js';
import { getPaymentCreatorPathOrderTitle, getPaymentEntitlementEvidence, type PaymentEntitlementEvidence } from '../../infrastructure/clients/payment-client.js';
import { ActiveAccountGuard } from '../../common/auth/active-account.guard.js';
import type { Prisma } from '../../generated/prisma/index.js';
import { canTransitionQaState, getQaPermissions, stateAfterOfficialAnswerChange, stateAfterPublicAnswer } from './qa-lifecycle.js';
import { getCreatorContentDailySeries } from './creator-content-analytics-series.js';

type RestoreEnrollmentRequest = {
  userId: string;
  courseId: string;
  courseVersionId: string;
  expectedRevokedAt: string;
  reason: string;
  idempotencyKey: string;
};

type CreatorPathGrantEntry = { lineId: string; contentId: string; courseVersionId: string };
type CreatorPathGrantRequest = {
  requestKey: string;
  requestHash: string;
  userId: string;
  pathId: string;
  pathRevision: number;
  pathFingerprint: string;
  sourceOrderId: string | null;
  learningMode: 'FREE' | 'SEQUENTIAL';
  contentOrder: string[];
  pathTitle?: string;
  pathSlug?: string;
  manifest: { entries: Array<Record<string, unknown>> };
};
type CreatorPathLearningContext = { pathId: string; pathRevision: number; pathTitle: string | null; sourceOrderId: string | null };

type RestoreEnrollmentEvidence =
  | { type: 'FREE_ORDER'; orderId: string; courseVersionPrice: number }
  | ({ type: 'PAYMENT' } & PaymentEntitlementEvidence);

class RestoreEnrollmentConflictError extends Error {}
class CourseFaqConflictError extends Error {}
class QaQuestionLockedError extends Error {}
class QaQuestionClosedError extends Error {}
class QaQuestionReadOnlyError extends Error {}
class QaStateTransitionConflictError extends Error {}
class QaContextConflictError extends Error {}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isIsoDateTime(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.exec(value);
  if (!match) return false;
  const [, year, month, day, hour, minute, second] = match.map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year
    && date.getUTCMonth() === month - 1
    && date.getUTCDate() === day
    && hour <= 23
    && minute <= 59
    && second <= 59
    && Number.isFinite(Date.parse(value));
}

function parseCreatorQaDateRange(value: unknown): { from: Date; to: Date } | null | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== 'string') return null;

  const yearMatch = /^(\d{4})$/.exec(value);
  const monthMatch = /^(\d{4})-(\d{2})$/.exec(value);
  const dayMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  const match = yearMatch ?? monthMatch ?? dayMatch;
  if (!match) return null;

  const year = Number(match[1]);
  if (year < 1000) return null;

  let startUtc: number;
  let endUtc: number;
  if (yearMatch) {
    startUtc = Date.UTC(year, 0, 1);
    endUtc = Date.UTC(year + 1, 0, 1);
  } else if (monthMatch) {
    const month = Number(match[2]);
    if (month < 1 || month > 12) return null;
    startUtc = Date.UTC(year, month - 1, 1);
    endUtc = Date.UTC(year, month, 1);
  } else {
    const month = Number(match[2]);
    const day = Number(match[3]);
    const localDay = new Date(Date.UTC(year, month - 1, day));
    if (month < 1 || month > 12 || day < 1
      || localDay.getUTCFullYear() !== year
      || localDay.getUTCMonth() !== month - 1
      || localDay.getUTCDate() !== day) return null;
    startUtc = Date.UTC(year, month - 1, day);
    endUtc = Date.UTC(year, month - 1, day + 1);
  }

  const vietnamOffset = 7 * 60 * 60 * 1000;
  startUtc -= vietnamOffset;
  endUtc -= vietnamOffset;
  return { from: new Date(startUtc), to: new Date(endUtc) };
}

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function matchesRestoreEnrollmentAudit(
  audit: unknown,
  actorId: string,
  request: RestoreEnrollmentRequest,
): audit is { result: Record<string, unknown> } {
  if (
    !isRecord(audit)
    || audit.action !== 'RESTORE_ENROLLMENT'
    || audit.resourceType !== 'ENROLLMENT'
    || audit.actorId !== actorId
    || !isRecord(audit.request)
    || !isRecord(audit.result)
    || audit.result.outcome !== 'RESTORED'
    || audit.result.userId !== request.userId
    || audit.result.courseId !== request.courseId
    || audit.result.courseVersionId !== request.courseVersionId
    || typeof audit.result.enrollmentId !== 'string'
    || audit.resourceId !== audit.result.enrollmentId
  ) {
    return false;
  }
  const stored = audit.request;
  const fields = Object.keys(request) as Array<keyof RestoreEnrollmentRequest>;
  return Object.keys(stored).length === fields.length
    && fields.every((field) => stored[field] === request[field]);
}

function isPrismaUniqueConflict(error: unknown): boolean {
  return isRecord(error) && error.code === 'P2002';
}

function isLegacyQaPolicy(version: CourseVersionInfo | null | undefined): boolean {
  return Boolean(version
    && (version.creatorContent === null || version.creatorContent === undefined)
    && (version.completionPolicy?.supportPromise === null || version.completionPolicy?.supportPromise === undefined));
}

function versionContainsLesson(version: CourseVersionInfo, lessonId: string): boolean {
  return version.sections.some((section) => section.lessons.some((lesson) =>
    lesson.id === lessonId || lesson.stableLessonKey === lessonId || lesson.stableLessonKey === `lesson:${lessonId}`,
  ));
}

type CreatorPracticeState = { lessonVersionId: string; practiceKey: string; selfChecked: boolean; solutionViewedAt: Date | null };

function creatorContentDocumentForLesson(version: CourseVersionInfo, lesson: { stableLessonKey: string }): CreatorContentDocument | null {
  const direct = version.creatorContentDocument;
  if (direct?.lesson.stableLessonKey === lesson.stableLessonKey) return direct;
  const imported = version.creatorComposition?.imports.find((entry) =>
    entry.sourceKind === 'CONTENT' && entry.targetLessonKeys.includes(lesson.stableLessonKey) && entry.sourceContentDocument,
  );
  if (!imported?.sourceContentDocument) return null;
  const document = parseCreatorContentDocument(imported.sourceContentDocument);
  return { ...document, lesson: { ...document.lesson, stableLessonKey: lesson.stableLessonKey } };
}

function toCreatorContentLearningDocument(
  document: CreatorContentDocument,
  stableLessonKey: string,
  lessonVersionId: string | undefined,
  practiceStateByKey: Map<string, CreatorPracticeState>,
): CreatorContentLearningDocument {
  return {
    ...document,
    lesson: { ...document.lesson, stableLessonKey },
    practice: document.practice.map(({ solution, ...practice }) => {
      const state = lessonVersionId ? practiceStateByKey.get(`${lessonVersionId}:${practice.key}`) : undefined;
      return {
        ...practice,
        solutionAvailable: Boolean(solution),
        selfChecked: state?.selfChecked ?? false,
        solutionViewed: Boolean(state?.solutionViewedAt),
      };
    }),
  };
}

function maskPublicName(name: string | null): string | null {
  if (!name) return null;
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length < 2) return parts[0] ? `${parts[0][0]}***` : null;
  return `${parts[0]} ${parts.slice(1).map((part) => `${part[0]}.`).join(' ')}`;
}

@Controller()
export class LearningController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly completionService: CompletionService,
  ) {}

  private async creatorPathLearningState(userId: string, pathId: string, pathRevision?: number) {
    const registration = await this.prisma.creatorPathEnrollmentManifest.findFirst({
      where: { userId, pathId, ...(pathRevision === undefined ? {} : { pathRevision }) },
      orderBy: { createdAt: 'desc' },
      select: { id: true, pathId: true, pathRevision: true, pathFingerprint: true, sourceOrderId: true, manifest: true, createdAt: true },
    });
    if (!registration || !isRecord(registration.manifest)) return null;
    const snapshot = registration.manifest;
    const rawEntries: unknown = snapshot.entries;
    const entries: Array<Record<string, unknown>> | null = Array.isArray(rawEntries) ? rawEntries.filter(isRecord) : null;
    const learningMode = snapshot.learningMode === undefined
      ? 'FREE'
      : snapshot.learningMode === 'SEQUENTIAL' ? 'SEQUENTIAL' : snapshot.learningMode === 'FREE' ? 'FREE' : null;
    const rawContentOrder: unknown = snapshot.contentOrder;
    const contentOrderCandidate: unknown[] | null = Array.isArray(rawContentOrder)
      ? rawContentOrder
      : entries?.flatMap((entry) => typeof entry.contentId === 'string' ? [entry.contentId] : []) ?? null;
    if (!learningMode || !contentOrderCandidate || !entries || contentOrderCandidate.length < 1 || contentOrderCandidate.length > 200
      || contentOrderCandidate.some((id) => typeof id !== 'string' || !isUuid(id))
      || new Set(contentOrderCandidate).size !== contentOrderCandidate.length) return null;
    const contentOrder = contentOrderCandidate as string[];
    const entryByContent = new Map(entries.flatMap((entry) =>
      typeof entry.contentId === 'string' && typeof entry.learnedCourseVersionId === 'string'
        ? [[entry.contentId, entry] as const]
        : [],
    ));
    if (contentOrder.some((contentId) => !entryByContent.has(contentId))) return null;

    const enrollments = await this.prisma.enrollment.findMany({
      where: { userId, courseId: { in: contentOrder }, revokedAt: null },
      select: { id: true, courseId: true, courseVersionId: true },
    });
    const enrollmentByCourse = new Map(enrollments.map((enrollment) => [enrollment.courseId, enrollment]));
    const decisions = enrollments.length === 0 ? [] : await this.prisma.completionDecision.findMany({
      where: { enrollmentId: { in: enrollments.map((enrollment) => enrollment.id) } },
      orderBy: { evaluatedAt: 'desc' },
      distinct: ['enrollmentId'],
      select: { enrollmentId: true, courseVersionId: true, outcome: true, decisionFingerprint: true, evaluatedAt: true },
    });
    const decisionByEnrollment = new Map(decisions.map((decision) => [decision.enrollmentId, decision]));
    const completionEvidence = contentOrder.flatMap((contentId) => {
      const enrollment = enrollmentByCourse.get(contentId);
      const expectedVersionId = entryByContent.get(contentId)?.learnedCourseVersionId;
      const decision = enrollment ? decisionByEnrollment.get(enrollment.id) : null;
      return enrollment && enrollment.courseVersionId === expectedVersionId
        && decision?.outcome === 'COMPLETED' && decision.courseVersionId === expectedVersionId
        ? [{ contentId, courseVersionId: expectedVersionId, decisionFingerprint: decision.decisionFingerprint, evaluatedAt: decision.evaluatedAt }]
        : [];
    });
    const completedContentIds = completionEvidence.map((item) => item.contentId);
    const entitledContentIds = contentOrder.filter((contentId) => {
      const enrollment = enrollmentByCourse.get(contentId);
      const expectedVersionId = entryByContent.get(contentId)?.learnedCourseVersionId;
      return Boolean(enrollment && expectedVersionId && enrollment.courseVersionId === expectedVersionId);
    });
    const firstIncompleteIndex = contentOrder.findIndex((contentId) => !completedContentIds.includes(contentId));
    const unlockedContentIds = learningMode === 'FREE'
      ? contentOrder
      : contentOrder.slice(0, firstIncompleteIndex < 0 ? contentOrder.length : firstIncompleteIndex + 1);

    return { registration, snapshot, learningMode, contentOrder, entries, entryByContent, completedContentIds, completionEvidence, unlockedContentIds, entitledContentIds };
  }

  private async ensureCreatorPathCertificate(
    userId: string,
    traceId: string,
    state: {
      registration: { id: string; pathId: string; pathRevision: number; pathFingerprint: string; sourceOrderId: string | null };
      snapshot: Record<string, unknown>;
      contentOrder: string[];
      completedContentIds: string[];
      completionEvidence: Array<{ contentId: string; courseVersionId: string; decisionFingerprint: string; evaluatedAt: Date }>;
    },
  ) {
    const uniquePathRevision = {
      userId,
      creatorPathId: state.registration.pathId,
      creatorPathRevision: state.registration.pathRevision,
    };
    const existing = await this.prisma.certificate.findUnique({ where: { userId_creatorPathId_creatorPathRevision: uniquePathRevision } });
    const hasCompletionEvidence = state.contentOrder.length > 0
      && state.completedContentIds.length === state.contentOrder.length
      && state.completionEvidence.length === state.contentOrder.length;
    if (!existing && !hasCompletionEvidence) return null;

    const legacyFallbackPathTitle = 'Lộ trình Creator';
    const fallbackPathTitle = `${legacyFallbackPathTitle} · ${state.registration.pathId.slice(0, 8)}`;
    const snapshotTitle = typeof state.snapshot.pathTitle === 'string' && state.snapshot.pathTitle.trim()
      ? state.snapshot.pathTitle.trim().slice(0, 300)
      : null;
    const snapshotSlug = typeof state.snapshot.pathSlug === 'string' && /^[A-Za-z0-9._~-]{1,160}$/.test(state.snapshot.pathSlug)
      ? state.snapshot.pathSlug
      : null;
    const preservedTitle = existing?.courseTitle && existing.courseTitle !== legacyFallbackPathTitle
      ? existing.courseTitle
      : null;
    const paymentTitle = !snapshotTitle && !preservedTitle && state.registration.sourceOrderId
      ? await getPaymentCreatorPathOrderTitle({
        orderId: state.registration.sourceOrderId,
        userId,
        creatorPathId: state.registration.pathId,
        traceId,
      })
      : null;
    const needsCatalog = (!snapshotTitle && !paymentTitle && !preservedTitle)
      || (!snapshotSlug && !existing?.creatorPathSlug);
    const catalog = needsCatalog ? await getCreatorPathPurchaseManifest(state.registration.pathId) : null;
    const pathTitle = snapshotTitle
      ?? paymentTitle
      ?? preservedTitle
      ?? catalog?.title
      ?? fallbackPathTitle;
    const pathSlug = snapshotSlug ?? existing?.creatorPathSlug ?? catalog?.pathSlug ?? null;
    if (existing) {
      if (existing.courseTitle === pathTitle && existing.creatorPathSlug === pathSlug) return existing;
      return this.prisma.certificate.update({
        where: { id: existing.id },
        data: { courseTitle: pathTitle, creatorPathSlug: pathSlug },
      });
    }

    const evidence = state.contentOrder.map((contentId) => state.completionEvidence.find((item) => item.contentId === contentId)!).map((item) => ({
      contentId: item.contentId,
      courseVersionId: item.courseVersionId,
      decisionFingerprint: item.decisionFingerprint,
      completedAt: item.evaluatedAt.toISOString(),
    }));
    const completionEvidenceHash = hashEvidence({
      schemaVersion: 1,
      userId,
      pathId: state.registration.pathId,
      pathRevision: state.registration.pathRevision,
      pathFingerprint: state.registration.pathFingerprint,
      entries: evidence,
    });
    const completedAt = new Date(Math.max(...state.completionEvidence.map((item) => item.evaluatedAt.getTime())));
    const recipientName = await getUserDisplayName(userId);

    try {
      return await this.prisma.$transaction(async (tx) => {
        const certificate = await tx.certificate.create({
          data: {
            certificateNumber: generateCertificateNumber(
              state.registration.pathId,
              userId,
              `${state.registration.pathFingerprint}:${state.registration.id}:${randomUUID()}`,
            ),
            certificateType: 'CREATOR_PATH',
            userId,
            creatorPathEnrollmentManifestId: state.registration.id,
            creatorPathId: state.registration.pathId,
            creatorPathRevision: state.registration.pathRevision,
            creatorPathFingerprint: state.registration.pathFingerprint,
            creatorPathSlug: pathSlug,
            completionEvidenceHash,
            completionEvidence: evidence as unknown as Prisma.InputJsonValue,
            recipientName: recipientName ?? 'Học viên NexEdu',
            courseTitle: pathTitle,
            completedAt,
          },
        });

        await enqueueCertificateIssuedOutbox(tx, {
          certificate_type: 'CREATOR_PATH',
          certificate_number: certificate.certificateNumber,
          user_id: userId,
          creator_path_id: state.registration.pathId,
          creator_path_revision: state.registration.pathRevision,
          creator_path_title: pathTitle,
          creator_path_enrollment_manifest_id: state.registration.id,
          completion_evidence_hash: completionEvidenceHash,
          issued_at: certificate.issuedAt.toISOString(),
        }, traceId);

        return certificate;
      });
    } catch (error) {
      if (isRecord(error) && error.code === 'P2002') {
        return this.prisma.certificate.findUnique({ where: { userId_creatorPathId_creatorPathRevision: uniquePathRevision } });
      }
      throw error;
    }
  }

  private async ensureCreatorPathCertificatesForContent(userId: string, courseId: string, courseVersionId: string | null, traceId: string) {
    if (!courseVersionId) return;
    const registrations = await this.prisma.creatorPathEnrollmentManifest.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      select: { pathId: true, pathRevision: true, manifest: true },
    });
    const latestByRevision = new Map<string, (typeof registrations)[number]>();
    for (const registration of registrations) {
      const key = `${registration.pathId}:${registration.pathRevision}`;
      if (!latestByRevision.has(key)) latestByRevision.set(key, registration);
    }

    for (const registration of latestByRevision.values()) {
      if (!isRecord(registration.manifest) || !Array.isArray(registration.manifest.entries)) continue;
      const matchesPinnedContent = registration.manifest.entries.some((value) => isRecord(value)
        && value.contentId === courseId
        && value.learnedCourseVersionId === courseVersionId);
      if (!matchesPinnedContent) continue;

      const state = await this.creatorPathLearningState(userId, registration.pathId, registration.pathRevision);
      if (!state) continue;
      try {
        await this.ensureCreatorPathCertificate(userId, traceId, state);
      } catch {
        logger.warn({ event: 'creator_path_certificate.issue_failed', traceId }, 'Creator Path certificate could not be issued');
      }
    }
  }

  private async ensureCompletedCreatorPathCertificatesForUser(userId: string, traceId: string) {
    const registrations = await this.prisma.creatorPathEnrollmentManifest.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      select: { pathId: true, pathRevision: true },
    });
    const latestByRevision = new Map<string, (typeof registrations)[number]>();
    for (const registration of registrations) {
      const key = `${registration.pathId}:${registration.pathRevision}`;
      if (!latestByRevision.has(key)) latestByRevision.set(key, registration);
    }

    for (const registration of latestByRevision.values()) {
      const state = await this.creatorPathLearningState(userId, registration.pathId, registration.pathRevision);
      if (!state) continue;
      try {
        await this.ensureCreatorPathCertificate(userId, traceId, state);
      } catch {
        logger.warn({ event: 'creator_path_certificate.issue_failed', traceId }, 'Creator Path certificate could not be issued');
      }
    }
  }

  private async authorizeCreatorPathContent(
    userId: string,
    courseId: string,
    courseVersionId: string,
    pathId: string,
    pathRevision?: number,
  ): Promise<{ allowed: true; context: CreatorPathLearningContext } | { allowed: false; code: 400 | 403 | 409; message: string }> {
    if (!isUuid(pathId) || (pathRevision !== undefined && (!Number.isSafeInteger(pathRevision) || pathRevision < 0))) {
      return { allowed: false, code: 400, message: 'Thông tin lộ trình không hợp lệ. Hãy mở lại lộ trình đã ghi danh.' };
    }
    const state = await this.creatorPathLearningState(userId, pathId, pathRevision);
    const entry = state?.entryByContent.get(courseId);
    if (!state || !entry || entry.learnedCourseVersionId !== courseVersionId) {
      return { allowed: false, code: 403, message: 'Content này không thuộc phiên bản lộ trình đã ghi danh.' };
    }
    if (state.learningMode === 'SEQUENTIAL' && !state.unlockedContentIds.includes(courseId)) {
      return { allowed: false, code: 409, message: 'Hoàn thành Content đứng trước trong lộ trình để mở bài này.' };
    }
    const title = typeof state.snapshot.pathTitle === 'string' ? state.snapshot.pathTitle.trim().slice(0, 300) : '';
    return {
      allowed: true,
      context: {
        pathId,
        pathRevision: state.registration.pathRevision,
        pathTitle: title || null,
        sourceOrderId: state.registration.sourceOrderId,
      },
    };
  }

  private async recordCreatorPathContentStarted(
    userId: string,
    courseId: string,
    courseVersionId: string,
    context: CreatorPathLearningContext,
    traceId: string,
  ) {
    if (!(this.prisma as any).learningJourneyEvent) return;
    const dedupeKey = `${userId}:CREATOR_PATH_CONTENT_STARTED:${context.pathId}:${context.pathRevision}`;
    const existing = await this.prisma.learningJourneyEvent.findUnique({ where: { dedupeKey }, select: { id: true } });
    if (existing) return;

    let pathTitle = context.pathTitle;
    if (!pathTitle && context.sourceOrderId) {
      try {
        pathTitle = await getPaymentCreatorPathOrderTitle({
          orderId: context.sourceOrderId,
          userId,
          creatorPathId: context.pathId,
          traceId,
        });
      } catch { /* Analytics titles are best effort; learning progress remains the source of truth. */ }
    }
    await recordLearningJourneyEvent(this.prisma, {
      userId,
      eventType: 'CREATOR_PATH_CONTENT_STARTED',
      entityType: 'CREATOR_CONTENT',
      entityId: courseId,
      dedupeKey,
      metadata: {
        creatorPathId: context.pathId,
        creatorPathRevision: context.pathRevision,
        ...(pathTitle ? { pathTitle: pathTitle.trim().slice(0, 300) } : {}),
        courseId,
        courseVersionId,
      },
    });
  }

  private async applyCreatorPathGrant(
    normalized: CreatorPathGrantRequest,
    entries: CreatorPathGrantEntry[],
  ): Promise<{ status: 200 | 201 | 409; message: string; data: unknown }> {
    const entryContentIds = new Set(entries.map((entry) => entry.contentId));
    if (normalized.contentOrder.length !== entryContentIds.size
      || new Set(normalized.contentOrder).size !== normalized.contentOrder.length
      || normalized.contentOrder.some((contentId) => !entryContentIds.has(contentId))) {
      return { status: 409, message: 'Creator Path learning order does not match its Content manifest', data: null };
    }
    const existing = await this.prisma.creatorPathEnrollmentManifest.findUnique({ where: { requestKey: normalized.requestKey } });
    if (existing) {
      if (existing.requestHash !== normalized.requestHash) {
        return { status: 409, message: 'This grant request key was already used for a different manifest', data: null };
      }
      return { status: 200, message: 'Creator Path entitlement already granted', data: existing.manifest };
    }

    const versions: Array<CourseVersionInfo | null> = [];
    // A Path may contain 200 Contents; stay within the existing owner-read bulkhead.
    for (let index = 0; index < entries.length; index += 4) {
      versions.push(...await Promise.all(entries.slice(index, index + 4).map(entry => getCourseVersionById(entry.courseVersionId))));
    }
    const versionsValid = versions.every((version, index) => {
      if (!version || version.courseId !== entries[index].contentId || !['PUBLISHED', 'RETIRED'].includes(version.status)) return false;
      try {
        parseCreatorContentDocument(version.creatorContentDocument);
        return true;
      } catch {
        return false;
      }
    });
    if (!versionsValid) {
      return { status: 409, message: 'A Content version in the path manifest is no longer available', data: null };
    }

    try {
      const manifest = await this.prisma.$transaction(async (tx) => {
        const manifestEntries: Array<Record<string, unknown>> = [];
        const sourceType = normalized.sourceOrderId ? 'PATH_ORDER' : 'FREE_PATH';
        const sourceId = normalized.sourceOrderId ?? normalized.requestKey;
        for (const entry of entries) {
          await tx.$queryRaw`SELECT id FROM "enrollments" WHERE user_id = ${normalized.userId} AND course_id = ${entry.contentId} FOR UPDATE`;
          const current = await tx.enrollment.findUnique({ where: { userId_courseId: { userId: normalized.userId, courseId: entry.contentId } } });
          if (current && !current.revokedAt) {
            manifestEntries.push({
              contentId: entry.contentId, requestedCourseVersionId: entry.courseVersionId,
              learnedCourseVersionId: current.courseVersionId ?? entry.courseVersionId, accessAtPurchase: 'ALREADY_OWNED',
              source: current.orderId ? { kind: 'LEGACY_ORDER', id: current.orderId } : { kind: 'EXISTING_GRANT' },
            });
            continue;
          }

          const enrollment = current
            ? await tx.enrollment.update({
              where: { id: current.id },
              data: { orderId: null, courseVersionId: entry.courseVersionId, enrolledAt: new Date(), revokedAt: null, revocationReason: null },
            })
            : await tx.enrollment.create({ data: { userId: normalized.userId, courseId: entry.contentId, courseVersionId: entry.courseVersionId, orderId: null } });
          await tx.enrollmentEntitlementSource.create({
            data: {
              enrollmentId: enrollment.id, sourceType, sourceId, sourceLineId: entry.lineId,
              courseVersionId: entry.courseVersionId,
            },
          });
          manifestEntries.push({
            contentId: entry.contentId, requestedCourseVersionId: entry.courseVersionId,
            learnedCourseVersionId: enrollment.courseVersionId, accessAtPurchase: 'GRANTED',
            source: { kind: sourceType, id: sourceId, lineId: entry.lineId },
          });
        }
        const result = {
          pathId: normalized.pathId, pathRevision: normalized.pathRevision, pathFingerprint: normalized.pathFingerprint,
          sourceOrderId: normalized.sourceOrderId, learningMode: normalized.learningMode,
          contentOrder: normalized.contentOrder,
          ...(normalized.pathTitle ? { pathTitle: normalized.pathTitle } : {}),
          ...(normalized.pathSlug ? { pathSlug: normalized.pathSlug } : {}),
          entries: manifestEntries,
        };
        await tx.creatorPathEnrollmentManifest.create({
          data: {
            requestKey: normalized.requestKey, requestHash: normalized.requestHash, userId: normalized.userId, pathId: normalized.pathId,
            pathRevision: normalized.pathRevision, pathFingerprint: normalized.pathFingerprint, sourceOrderId: normalized.sourceOrderId,
            manifest: result as unknown as Prisma.InputJsonValue,
          },
        });
        return result;
      });
      return { status: 201, message: 'Creator Path entitlement manifest recorded', data: manifest };
    } catch (error) {
      if (isPrismaUniqueConflict(error)) {
        const raced = await this.prisma.creatorPathEnrollmentManifest.findUnique({ where: { requestKey: normalized.requestKey } });
        if (raced?.requestHash === normalized.requestHash) {
          return { status: 200, message: 'Creator Path entitlement already granted', data: raced.manifest };
        }
      }
      throw error;
    }
  }

  private async authorizeCourseFaqMutation(courseId: string, userId: string, userRole: string, traceId: string): Promise<{
    allowed: boolean;
    statusCode: number;
    message: string;
    isAdmin: boolean;
    course?: Awaited<ReturnType<typeof getCourseById>>;
  }> {
    if (userRole === 'ADMIN') return { allowed: true, statusCode: 200, message: 'Admin', isAdmin: true };
    if (userRole !== 'CREATOR') {
      return { allowed: false, statusCode: 403, message: 'Chỉ Creator sở hữu Course hoặc Admin được biên tập FAQ', isAdmin: false };
    }

    let course;
    try {
      course = await getCourseById(courseId, { throwOnUnavailable: true });
    } catch {
      return { allowed: false, statusCode: 503, message: 'Course owner is unavailable; retry FAQ editing', isAdmin: false };
    }
    if (!course) return { allowed: false, statusCode: 404, message: 'Course not found', isAdmin: false };
    if (course.instructorId !== userId) {
      return { allowed: false, statusCode: 403, message: 'Bạn không sở hữu Course này', isAdmin: false, course };
    }

    const eligibility = await checkCreatorMutationEligibility(userId, userRole, traceId);
    if (!eligibility.allowed) {
      return { allowed: false, statusCode: eligibility.statusCode, message: eligibility.message, isAdmin: false, course };
    }
    return { allowed: true, statusCode: 200, message: 'Owner', isAdmin: false, course };
  }

  private async resolveFaqCourseVersion(courseId: string, courseVersionId: string, traceId: string): Promise<{
    version?: CourseVersionInfo;
    error?: { statusCode: number; message: string };
  }> {
    let version: CourseVersionInfo | null;
    try {
      version = await getCourseVersionById(courseVersionId, { throwOnUnavailable: true });
    } catch {
      return { error: { statusCode: 503, message: 'CourseVersion owner is unavailable; retry FAQ editing' } };
    }
    if (!version || version.courseId !== courseId) {
      return { error: { statusCode: 404, message: 'CourseVersion not found' } };
    }
    return { version };
  }

  private async validateCourseFaqSource(params: {
    courseId: string;
    courseVersionId: string;
    sourceQuestionId?: string | null;
    sourceAnswerId?: string | null;
  }): Promise<boolean> {
    const { courseId, courseVersionId, sourceQuestionId, sourceAnswerId } = params;
    if (!sourceQuestionId && !sourceAnswerId) return true;
    if (!sourceQuestionId || !sourceAnswerId) return false;

    const question = await this.prisma.question.findFirst({
      where: {
        id: sourceQuestionId,
        courseId,
        courseVersionId,
        visibility: 'COURSE',
        isHidden: false,
        deletedAt: null,
      },
      select: { id: true },
    });
    if (!question) return false;
    const answer = await this.prisma.answer.findFirst({
      where: {
        id: sourceAnswerId,
        questionId: sourceQuestionId,
        isOfficialAnswer: true,
        isHidden: false,
        deletedAt: null,
      },
      select: { id: true },
    });
    return Boolean(answer);
  }

  private async annotateCourseFaqSources(faqs: Array<Record<string, any>>): Promise<Array<Record<string, any>>> {
    const sourcedFaqs = faqs.filter((faq) => faq.sourceQuestionId || faq.sourceAnswerId);
    if (sourcedFaqs.length === 0) return faqs.map((faq) => ({ ...faq, sourceAvailable: true }));
    const questionIds = Array.from(new Set(sourcedFaqs.flatMap((faq) => faq.sourceQuestionId ? [faq.sourceQuestionId] : [])));
    const answerIds = Array.from(new Set(sourcedFaqs.flatMap((faq) => faq.sourceAnswerId ? [faq.sourceAnswerId] : [])));
    const [questions, answers] = await Promise.all([
      this.prisma.question.findMany({
        where: { id: { in: questionIds }, visibility: 'COURSE', isHidden: false, deletedAt: null },
        select: { id: true, courseId: true, courseVersionId: true },
      }),
      this.prisma.answer.findMany({
        where: { id: { in: answerIds }, isOfficialAnswer: true, isHidden: false, deletedAt: null },
        select: { id: true, questionId: true },
      }),
    ]);
    const questionById = new Map(questions.map((question: any) => [question.id, question]));
    const answerById = new Map(answers.map((answer: any) => [answer.id, answer]));
    return faqs.map((faq) => {
      if (!faq.sourceQuestionId && !faq.sourceAnswerId) return { ...faq, sourceAvailable: true };
      const question = questionById.get(faq.sourceQuestionId);
      const answer = answerById.get(faq.sourceAnswerId);
      const sourceAvailable = Boolean(question && answer
        && question.courseId === faq.courseId
        && question.courseVersionId === faq.courseVersionId
        && answer.questionId === faq.sourceQuestionId);
      return { ...faq, sourceAvailable };
    });
  }

  private toCourseFaqDto(faq: Record<string, any>, editorView: boolean) {
    return {
      id: faq.id,
      courseId: faq.courseId,
      courseVersionId: faq.courseVersionId,
      lessonId: faq.lessonId ?? null,
      question: faq.question,
      answer: faq.answer,
      revision: faq.revision,
      displayOrder: faq.displayOrder,
      isPublished: faq.isPublished,
      isHidden: Boolean(faq.hiddenAt),
      updatedAt: faq.updatedAt instanceof Date ? faq.updatedAt.toISOString() : faq.updatedAt,
      ...(editorView ? {
        sourceAvailable: faq.sourceAvailable ?? true,
        sourceQuestionId: faq.sourceQuestionId ?? null,
        sourceAnswerId: faq.sourceAnswerId ?? null,
      } : {}),
    };
  }

  // ─── Helpers ─────────────────────────────────────────────────────────────────

  private async issueCertificateIfEligible(params: {
    userId: string;
    courseId: string;
    enrollmentId: string;
    totalLessons: number;
    courseVersionId?: string | null;
  }) {
    const { enrollmentId, totalLessons, courseVersionId } = params;
    if (!courseVersionId) {
      return {
        issued: false,
        certificates: [],
        completion: { totalLessons, completedLessons: 0, progressPercent: 0, isCompleted: false },
        reason: 'ENROLLMENT_VERSION_NOT_PINNED',
        quizResult: null,
      };
    }
    const result = await this.completionService.reconcileEnrollment(enrollmentId);
    const evidence = result.decision.evidenceSummary as {
      completedLessonKeys?: string[];
    };
    const completedLessons = evidence.completedLessonKeys?.length ?? 0;
    const isCompleted = result.decision.outcome === 'COMPLETED';
    return {
      issued: Boolean(result.certificate),
      certificates: result.certificate ? [result.certificate] : [],
      completion: {
        totalLessons,
        completedLessons,
        progressPercent: totalLessons > 0 ? Math.min(100, Math.round((completedLessons / totalLessons) * 100)) : 0,
        isCompleted,
      },
      reason: isCompleted ? 'COMPLETED' : 'MISSING_REQUIREMENTS',
      quizResult: null,
      decision: result.decision,
    };
  }

  // ─── Controllers ─────────────────────────────────────────────────────────────

  @Get('api/learn/:courseId')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async getLearnData(@Req() req: Request) {
    const res = createResponseAdapter(req);
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const userId = req.user?.userId || '';
    const { courseId } = req.params;
    const creatorPathId = typeof req.query.creatorPathId === 'string' ? req.query.creatorPathId : undefined;
    const rawCreatorPathRevision = req.query.creatorPathRevision;
    const creatorPathRevision = typeof rawCreatorPathRevision === 'string' ? Number(rawCreatorPathRevision) : undefined;
    if ((req.query.creatorPathId !== undefined && !creatorPathId)
      || (rawCreatorPathRevision !== undefined && (creatorPathRevision === undefined || !Number.isSafeInteger(creatorPathRevision) || creatorPathRevision < 0))) {
      return res.status(400).json({ success: false, code: 400, message: 'Thông tin lộ trình không hợp lệ.', data: null, trace_id: traceId });
    }

    try {
      const [enrollment, course] = await Promise.all([
        this.prisma.enrollment.findUnique({
          where: { userId_courseId: { userId, courseId } },
        }),
        getCourseById(courseId, { throwOnUnavailable: true }),
      ]);

      if (!course) {
        const response: ApiResponse<null> = {
          success: false, code: 404, message: 'Không tìm thấy khóa học', data: null, trace_id: traceId,
        };
        return res.status(404).json(response);
      }

      if (course.servingStatus !== 'AVAILABLE' && course.servingStatus !== 'UNAVAILABLE') {
        throw new ServiceUnavailableException('Course serving status is unavailable');
      }

      const actorRole = String(req.user?.userRole || req.headers['x-user-role'] || '').toUpperCase();
      const hasActiveLearnerPin = Boolean(enrollment && !enrollment.revokedAt && enrollment.courseVersionId && course.servingStatus === 'AVAILABLE');
      let canPreviewAsOwnerOrAdmin = actorRole === 'ADMIN';
      if (!canPreviewAsOwnerOrAdmin
        && !hasActiveLearnerPin
        && course.instructorId === userId
        && actorRole === 'CREATOR') {
        const eligibility = await checkCreatorMutationEligibility(userId, actorRole, traceId);
        if (!eligibility.allowed && eligibility.statusCode === 503) {
          throw new ServiceUnavailableException(eligibility.message);
        }
        canPreviewAsOwnerOrAdmin = eligibility.allowed;
      }
      if (!enrollment && !canPreviewAsOwnerOrAdmin) {
        const response: ApiResponse<null> = {
          success: false, code: 403, message: 'Bạn chưa được ghi danh khóa học này', data: null, trace_id: traceId,
        };
        return res.status(403).json(response);
      }
      if (enrollment?.revokedAt && !canPreviewAsOwnerOrAdmin) {
        const response: ApiResponse<null> = {
          success: false, code: 403, message: 'Quyền truy cập khóa học đã bị thu hồi', data: null, trace_id: traceId,
        };
        return res.status(403).json(response);
      }
      if (!canPreviewAsOwnerOrAdmin && course.servingStatus === 'UNAVAILABLE') {
        const response: ApiResponse<null> = {
          success: false, code: 403, message: 'Course content is temporarily unavailable', data: null, trace_id: traceId,
        };
        return res.status(403).json(response);
      }

      const versionId = enrollment?.courseVersionId ?? (canPreviewAsOwnerOrAdmin ? course.activeVersionId : null);
      if (!versionId) {
        return res.status(409).json({
          success: false, code: 409, message: 'Khóa học chưa có CourseVersion khả dụng', data: null, trace_id: traceId,
        });
      }
      const version = await getCourseVersionById(versionId, { throwOnUnavailable: true });
      if (!version || version.courseId !== courseId) {
        return res.status(409).json({
          success: false, code: 409, message: 'Không thể tải phiên bản đã ghi danh', data: null, trace_id: traceId,
        });
      }
      if (creatorPathId) {
        const access = await this.authorizeCreatorPathContent(userId, courseId, version.id, creatorPathId, creatorPathRevision);
        if (!access.allowed) {
          return res.status(access.code).json({ success: false, code: access.code, message: access.message, data: null, trace_id: traceId });
        }
      }
      const [resumeStates, completionEvidence, latestDecision, practiceStates] = enrollment
        ? await Promise.all([
            this.prisma.lessonResumeState.findMany({ where: { enrollmentId: enrollment.id } }),
            this.prisma.lessonCompletionEvidence.findMany({ where: { enrollmentId: enrollment.id } }),
            this.prisma.completionDecision.findFirst({
              where: { enrollmentId: enrollment.id, courseVersionId: version.id },
              orderBy: { evaluatedAt: 'desc' },
            }),
            this.prisma.creatorPracticeSelfCheck?.findMany?.({
              where: { enrollmentId: enrollment.id, lessonVersionId: { in: version.sections.flatMap((section) => section.lessons.map((lesson) => lesson.id)) } },
            }) ?? Promise.resolve([]),
          ])
        : [[], [], null, []];

      const versionLessons = version.sections.flatMap((section) => section.lessons);
      const versionLessonIds = new Set(versionLessons.map((lesson) => lesson.id));
      const requiredLessonKeys = new Set(version.completionPolicy.requiredLessonKeys);
      const currentEvidence = completionEvidence.filter((evidence) => versionLessonIds.has(evidence.lessonVersionId));
      const completedRequiredEvidence = currentEvidence.filter((evidence) => requiredLessonKeys.has(evidence.stableLessonKey));
      const resumeMap = new Map(
        resumeStates
          .filter((state) => versionLessonIds.has(state.lessonVersionId))
          .map((state) => [state.lessonVersionId, state]),
      );
      const evidenceMap = new Map(currentEvidence.map((evidence) => [evidence.lessonVersionId, evidence]));
      const practiceStateByKey = new Map((practiceStates as CreatorPracticeState[])
        .map((state) => [`${state.lessonVersionId}:${state.practiceKey}`, state]));
      const completedCount = new Set(completedRequiredEvidence.map((evidence) => evidence.stableLessonKey)).size;
      const totalLessons = version.completionPolicy.requiredLessonKeys.length;
      const progressPercent = totalLessons > 0 ? Math.round((completedCount / totalLessons) * 100) : 0;

      const chapters = version.sections.map((chapter) => ({
        id: chapter.id,
        stableSectionKey: chapter.stableSectionKey,
        title: chapter.title,
        order: chapter.order,
        lessons: chapter.lessons.map((lesson) => {
          const resume = resumeMap.get(lesson.id);
          const evidence = evidenceMap.get(lesson.id);
          const legacyLessonId = lesson.stableLessonKey.startsWith('lesson:')
            ? lesson.stableLessonKey.slice('lesson:'.length)
            : lesson.stableLessonKey;
          const contentType = lesson.type === 'ARTICLE'
            ? 'TEXT' as const
            : lesson.videoSource === 'YOUTUBE' ? 'YOUTUBE' as const : 'VIDEO' as const;
          let lessonCreatorDocument: CreatorContentLearningDocument | null = null;
          try {
            const document = creatorContentDocumentForLesson(version, lesson);
            if (document) lessonCreatorDocument = toCreatorContentLearningDocument(document, lesson.stableLessonKey, lesson.id, practiceStateByKey);
          } catch {
            throw new ServiceUnavailableException('Creator Content snapshot is invalid; retry the learning request');
          }
          return {
            id: legacyLessonId,
            lessonVersionId: lesson.id,
            stableLessonKey: lesson.stableLessonKey,
            title: lesson.title,
            order: lesson.order,
            content: lesson.content,
            contentType,
            mediaAssetId: lesson.mediaAssetId,
            videoUrl: lesson.videoUrl,
            sourceType: lesson.videoSource,
            duration: lesson.duration,
            isFree: lesson.isFree,
            isRequired: lesson.isRequired,
            completionRule: lesson.completionRule,
            ...(lessonCreatorDocument ? { creatorContentDocument: lessonCreatorDocument } : {}),
            progress: resume || evidence
              ? {
                  lessonId: legacyLessonId,
                  lessonVersionId: lesson.id,
                  isCompleted: Boolean(evidence),
                  lastWatched: resume?.positionSec ?? 0,
                  revision: resume?.revision ?? 0,
                  updatedAt: resume?.updatedAt ?? evidence?.completedAt,
                }
              : null,
          };
        }),
      }));

      let creatorContentDocument: CreatorContentLearningDocument | null = null;
      if (version.creatorContentDocument) {
        try {
          const document = parseCreatorContentDocument(version.creatorContentDocument as CreatorContentDocument);
          const lessonVersion = versionLessons.find((lesson) => lesson.stableLessonKey === document.lesson.stableLessonKey);
          creatorContentDocument = toCreatorContentLearningDocument(document, document.lesson.stableLessonKey, lessonVersion?.id, practiceStateByKey);
        } catch {
          throw new ServiceUnavailableException('Creator Content snapshot is invalid; retry the learning request');
        }
      }
      const data = {
        course: {
          ...course,
          title: version.title,
          description: version.description,
          courseVersionId: version.id,
          courseVersionNumber: version.versionNumber,
          effectiveQaEnabled: course.qaEnabled ?? creatorAllowsDedicatedQa(version.creatorContent, version.completionPolicy?.supportPromise),
          completionPolicy: version.completionPolicy,
          creatorContent: version.creatorContent ?? null,
          creatorContentDocument,
        },
        enrolled: !!enrollment,
        chapters,
        progressPercent,
        completedLessons: completedCount,
        totalLessons,
        completionDecision: latestDecision
          ? {
              outcome: latestDecision.outcome,
              missingRequirements: latestDecision.missingRequirements,
              evaluatedAt: latestDecision.evaluatedAt,
            }
          : null,
      };

      const response: ApiResponse<typeof data> = {
        success: true, code: 200, message: 'OK', data, trace_id: traceId,
      };
      return res.status(200).json(response);
    } catch (err) {
      if (err instanceof ServiceUnavailableException) {
        logger.warn({ err, userId, courseId, traceId }, 'getLearnData owner dependency unavailable');
        const response: ApiResponse<null> = {
          success: false,
          code: 503,
          message: 'Course service is temporarily unavailable; retry the learning request',
          data: null,
          trace_id: traceId,
        };
        return res.status(503).json(response);
      }
      logger.error({ err, userId, courseId, traceId }, 'getLearnData failed');
      const response: ApiResponse<null> = {
        success: false, code: 500, message: 'Lỗi hệ thống', data: null, trace_id: traceId,
      };
      return res.status(500).json(response);
    }
  }

  @Put('api/learn/:courseId/practices/:practiceKey/self-check')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async updateCreatorPracticeSelfCheck(@Req() req: Request) {
    const res = createResponseAdapter(req);
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const userId = req.user?.userId || '';
    const { courseId, practiceKey } = req.params;
    const body = isRecord(req.body) ? req.body : {};
    const courseVersionId = typeof body.courseVersionId === 'string' ? body.courseVersionId : '';
    const lessonVersionId = typeof body.lessonVersionId === 'string' ? body.lessonVersionId : '';
    if (!courseVersionId || !lessonVersionId || typeof body.selfChecked !== 'boolean') {
      return res.status(400).json({ success: false, code: 400, message: 'Course version, lesson version and self-check state are required', data: null, trace_id: traceId });
    }

    const enrollment = await this.prisma.enrollment.findUnique({ where: { userId_courseId: { userId, courseId } } });
    if (!enrollment || enrollment.revokedAt || enrollment.courseVersionId !== courseVersionId) {
      return res.status(403).json({ success: false, code: 403, message: 'Active enrollment in this Content version is required', data: null, trace_id: traceId });
    }
    const version = await getCourseVersionById(courseVersionId, { throwOnUnavailable: true });
    if (!version || version.courseId !== courseId || !version.sections.some((section) => section.lessons.some((lesson) => lesson.id === lessonVersionId))) {
      return res.status(404).json({ success: false, code: 404, message: 'Pinned Content practice was not found', data: null, trace_id: traceId });
    }
    const lesson = version.sections.flatMap((section) => section.lessons).find((item) => item.id === lessonVersionId);
    let document: CreatorContentDocument | null;
    try { document = lesson ? creatorContentDocumentForLesson(version, lesson) : null; }
    catch { return res.status(404).json({ success: false, code: 404, message: 'Creator Content practice was not found', data: null, trace_id: traceId }); }
    if (!document || !document.practice.some((item) => item.key === practiceKey)) {
      return res.status(404).json({ success: false, code: 404, message: 'Practice is not part of this pinned Content version', data: null, trace_id: traceId });
    }
    const state = await this.prisma.creatorPracticeSelfCheck.upsert({
      where: { enrollmentId_lessonVersionId_practiceKey: { enrollmentId: enrollment.id, lessonVersionId, practiceKey } },
      create: { enrollmentId: enrollment.id, lessonVersionId, practiceKey, selfChecked: body.selfChecked },
      update: { selfChecked: body.selfChecked },
      select: { selfChecked: true, solutionViewedAt: true, updatedAt: true },
    });
    return res.status(200).json({ success: true, code: 200, message: 'Practice self-check saved', data: { ...state, solutionViewed: Boolean(state.solutionViewedAt) }, trace_id: traceId });
  }

  @Get('api/learn/:courseId/practices/:practiceKey/solution')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async getCreatorPracticeSolution(@Req() req: Request) {
    const res = createResponseAdapter(req);
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const userId = req.user?.userId || '';
    const { courseId, practiceKey } = req.params;
    const courseVersionId = typeof req.query.courseVersionId === 'string' ? req.query.courseVersionId : '';
    const lessonVersionId = typeof req.query.lessonVersionId === 'string' ? req.query.lessonVersionId : '';
    if (!courseVersionId || !lessonVersionId) {
      return res.status(400).json({ success: false, code: 400, message: 'Course and lesson version are required', data: null, trace_id: traceId });
    }
    const enrollment = await this.prisma.enrollment.findUnique({ where: { userId_courseId: { userId, courseId } } });
    if (!enrollment || enrollment.revokedAt || enrollment.courseVersionId !== courseVersionId) {
      return res.status(403).json({ success: false, code: 403, message: 'Active enrollment in this Content version is required', data: null, trace_id: traceId });
    }
    const version = await getCourseVersionById(courseVersionId, { throwOnUnavailable: true });
    if (!version || version.courseId !== courseId || !version.sections.some((section) => section.lessons.some((lesson) => lesson.id === lessonVersionId))) {
      return res.status(404).json({ success: false, code: 404, message: 'Pinned Content practice was not found', data: null, trace_id: traceId });
    }
    const lesson = version.sections.flatMap((section) => section.lessons).find((item) => item.id === lessonVersionId);
    let document: CreatorContentDocument | null;
    try { document = lesson ? creatorContentDocumentForLesson(version, lesson) : null; }
    catch { return res.status(404).json({ success: false, code: 404, message: 'Creator Content practice was not found', data: null, trace_id: traceId }); }
    const practice = document?.practice.find((item) => item.key === practiceKey);
    if (!practice?.solution) {
      return res.status(404).json({ success: false, code: 404, message: 'This practice has no saved solution', data: null, trace_id: traceId });
    }
    const viewedAt = new Date();
    await this.prisma.creatorPracticeSelfCheck.upsert({
      where: { enrollmentId_lessonVersionId_practiceKey: { enrollmentId: enrollment.id, lessonVersionId, practiceKey } },
      create: { enrollmentId: enrollment.id, lessonVersionId, practiceKey, selfChecked: false, solutionViewedAt: viewedAt },
      update: { solutionViewedAt: viewedAt },
      select: { id: true },
    });
    return res.status(200).json({ success: true, code: 200, message: 'Practice solution fetched', data: { solution: practice.solution }, trace_id: traceId });
  }

  @Get('api/courses/:courseId/progress')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async getCourseProgress(@Req() req: Request) {
    const res = createResponseAdapter(req);
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const userId = req.user?.userId || '';
    const { courseId } = req.params;

    try {
      const enrollment = await this.prisma.enrollment.findUnique({
        where: { userId_courseId: { userId, courseId } },
      });

      if (!enrollment) {
        const response: ApiResponse<null> = {
          success: false,
          code: 403,
          message: 'Bạn chưa ghi danh khóa học này',
          data: null,
          trace_id: traceId,
        };
        return res.status(403).json(response);
      }

      if (enrollment.revokedAt) {
        const response: ApiResponse<null> = {
          success: false,
          code: 403,
          message: 'Quyền truy cập khóa học đã bị thu hồi',
          data: null,
          trace_id: traceId,
        };
        return res.status(403).json(response);
      }

      const version = enrollment.courseVersionId ? await getCourseVersionById(enrollment.courseVersionId) : null;
      if (enrollment.courseVersionId && (!version || version.courseId !== courseId)) {
        const response: ApiResponse<null> = {
          success: false,
          code: 409,
          message: 'Không thể tải phiên bản đã ghi danh',
          data: null,
          trace_id: traceId,
        };
        return res.status(409).json(response);
      }
      const versionLessonIds = version
        ? new Set(version.sections.flatMap((section) => section.lessons).map((lesson) => lesson.id))
        : null;

      const [resumeStates, evidence, legacyProgress, latestDecision] = await Promise.all([
        this.prisma.lessonResumeState.findMany({
          where: { enrollmentId: enrollment.id },
          orderBy: { updatedAt: 'desc' },
        }),
        this.prisma.lessonCompletionEvidence.findMany({ where: { enrollmentId: enrollment.id } }),
        enrollment.courseVersionId
          ? Promise.resolve([])
          : this.prisma.lessonProgress.findMany({
              where: { userId, courseId },
              orderBy: { updatedAt: 'desc' },
            }),
        enrollment.courseVersionId
          ? this.prisma.completionDecision.findFirst({
              where: { enrollmentId: enrollment.id, courseVersionId: enrollment.courseVersionId },
              orderBy: { evaluatedAt: 'desc' },
              select: { outcome: true, missingRequirements: true, evaluatedAt: true },
            })
          : Promise.resolve(null),
      ]);
      const visibleResumeStates = versionLessonIds
        ? resumeStates.filter((state) => versionLessonIds.has(state.lessonVersionId))
        : [];
      const visibleEvidence = versionLessonIds
        ? evidence.filter((item) => versionLessonIds.has(item.lessonVersionId))
        : [];
      type ProgressRow = {
        lessonId: string;
        lessonVersionId?: string;
        stableLessonKey: string;
        isCompleted: boolean;
        lastWatched: number;
        revision: number;
        updatedAt: Date;
        source: 'LEGACY' | 'VERSIONED_RESUME' | 'VERSIONED_EVIDENCE';
      };
      const progressByLessonVersion = new Map<string, ProgressRow>();

      for (const state of visibleResumeStates) {
        progressByLessonVersion.set(state.lessonVersionId, {
          lessonId: state.stableLessonKey.replace(/^lesson:/, ''),
          lessonVersionId: state.lessonVersionId,
          stableLessonKey: state.stableLessonKey,
          isCompleted: false,
          lastWatched: state.positionSec,
          revision: state.revision,
          updatedAt: state.updatedAt,
          source: 'VERSIONED_RESUME',
        });
      }

      for (const item of visibleEvidence) {
        const existing = progressByLessonVersion.get(item.lessonVersionId);
        progressByLessonVersion.set(item.lessonVersionId, {
          lessonId: item.stableLessonKey.replace(/^lesson:/, ''),
          lessonVersionId: item.lessonVersionId,
          stableLessonKey: item.stableLessonKey,
          isCompleted: true,
          lastWatched: existing?.lastWatched ?? 0,
          revision: existing?.revision ?? 0,
          updatedAt: item.completedAt,
          source: 'VERSIONED_EVIDENCE',
        });
      }

      // Legacy rows are read-only transition data. They are exposed only for
      // unpinned enrollments and are explicitly labelled so consumers cannot
      // mistake them for version-bound evidence.
      if (!enrollment.courseVersionId) {
        for (const item of legacyProgress) {
          const key = `legacy:${item.lessonId}`;
          progressByLessonVersion.set(key, {
            lessonId: item.lessonId,
            stableLessonKey: `lesson:${item.lessonId}`,
            isCompleted: item.isCompleted,
            lastWatched: item.lastWatched,
            revision: 0,
            updatedAt: item.updatedAt,
            source: 'LEGACY',
          });
        }
      }

      const progressList = [...progressByLessonVersion.values()].sort(
        (left, right) => right.updatedAt.getTime() - left.updatedAt.getTime(),
      );

      const responseData = {
        lessons: progressList,
        completionDecision: latestDecision ?? null,
      };

      const response: ApiResponse<typeof responseData> = {
        success: true,
        code: 200,
        message: 'OK',
        data: responseData,
        trace_id: traceId,
      };
      return res.status(200).json(response);
    } catch (err) {
      logger.error({ err, userId, courseId, traceId }, 'getCourseProgress failed');
      const response: ApiResponse<null> = {
        success: false,
        code: 500,
        message: 'Lỗi hệ thống',
        data: null,
        trace_id: traceId,
      };
      return res.status(500).json(response);
    }
  }

  @Get('api/learner-activity')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async getLearnerActivity(@Req() req: Request) {
    const res = createResponseAdapter(req);
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const userId = req.user?.userId || '';
    const daysValue = typeof req.query.days === 'string' ? Number(req.query.days) : 30;
    const days = ([7, 30, 90] as const).find((value) => value === daysValue) ?? null;
    const limitValue = typeof req.query.limit === 'string' ? Number(req.query.limit) : 100;
    const categoryValue = typeof req.query.category === 'string' ? req.query.category : 'ALL';
    if (!days) {
      return res.status(400).json({ success: false, code: 400, message: 'Chọn khoảng thời gian 7, 30 hoặc 90 ngày.', data: null, trace_id: traceId });
    }
    if (!Number.isSafeInteger(limitValue) || limitValue < 1 || limitValue > 1000) {
      return res.status(400).json({ success: false, code: 400, message: 'Số hoạt động yêu cầu không hợp lệ.', data: null, trace_id: traceId });
    }
    if (categoryValue !== 'ALL' && categoryValue !== 'CREATOR') {
      return res.status(400).json({ success: false, code: 400, message: 'Bộ lọc hoạt động không hợp lệ.', data: null, trace_id: traceId });
    }

    const now = new Date();
    const from90Days = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);
    const selectedFrom = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
    const eventTypes = [
      'COURSE_COMPLETED',
      'CREATOR_CONTENT_STARTED',
      'CREATOR_CONTENT_COMPLETED',
      'CREATOR_PATH_CONTENT_STARTED',
    ];

    try {
      const [journeyRows, completionRows, progressRows, pathRegistrations] = await Promise.all([
        this.prisma.learningJourneyEvent.findMany({
          where: { userId, eventType: { in: eventTypes }, occurredAt: { gte: from90Days, lte: now } },
          orderBy: { occurredAt: 'desc' },
          select: { id: true, eventType: true, entityId: true, occurredAt: true, metadata: true },
        }),
        this.prisma.lessonCompletionEvidence.findMany({
          where: { enrollment: { userId }, completedAt: { gte: from90Days, lte: now } },
          orderBy: { completedAt: 'desc' },
          select: {
            id: true,
            lessonVersionId: true,
            stableLessonKey: true,
            completedAt: true,
            enrollment: { select: { courseId: true, courseVersionId: true } },
          },
        }),
        this.prisma.lessonProgress.findMany({
          where: { userId, enrollmentId: { not: null }, createdAt: { gte: from90Days, lte: now } },
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            lessonId: true,
            createdAt: true,
            enrollment: { select: { userId: true, courseId: true, courseVersionId: true } },
          },
        }),
        this.prisma.creatorPathEnrollmentManifest.findMany({ where: { userId }, select: { manifest: true } }),
      ]);

      type ActivityCandidate = {
        id: string;
        type: LearnerActivityEventDto['type'];
        occurredAt: Date;
        courseId: string;
        courseVersionId: string | null;
        lessonVersionId: string | null;
        stableLessonKey: string | null;
        courseTitle: string | null;
        lessonTitle: string | null;
        pathTitle: string | null;
        pathId: string | null;
        pathRevision: number | null;
      };
      const readText = (value: unknown, key: string) => {
        if (!isRecord(value)) return null;
        const candidate = value[key];
        return typeof candidate === 'string' && candidate.trim() ? candidate.trim().slice(0, 300) : null;
      };

      const creatorCourseIds = new Set(journeyRows.flatMap((row) =>
        ['CREATOR_CONTENT_STARTED', 'CREATOR_CONTENT_COMPLETED', 'CREATOR_PATH_CONTENT_STARTED'].includes(row.eventType)
          && typeof row.entityId === 'string' ? [row.entityId] : [],
      ));
      for (const registration of pathRegistrations) {
        if (!isRecord(registration.manifest)) continue;
        const contentOrder = registration.manifest.contentOrder;
        if (Array.isArray(contentOrder)) {
          for (const contentId of contentOrder) if (typeof contentId === 'string') creatorCourseIds.add(contentId);
        }
        const entries = registration.manifest.entries;
        if (Array.isArray(entries)) {
          for (const entry of entries) {
            if (isRecord(entry) && typeof entry.contentId === 'string') creatorCourseIds.add(entry.contentId);
          }
        }
      }
      const candidates: ActivityCandidate[] = [];
      for (const row of journeyRows) {
        if (!row.entityId) continue;
        const metadata = isRecord(row.metadata) ? row.metadata : {};
        const courseId = readText(metadata, 'courseId') ?? (
          row.eventType === 'COURSE_COMPLETED' ? null : row.entityId
        );
        if (!courseId) continue;
        if (row.eventType === 'COURSE_COMPLETED' && creatorCourseIds.has(courseId)) continue;
        if (!['COURSE_COMPLETED', 'CREATOR_CONTENT_STARTED', 'CREATOR_CONTENT_COMPLETED', 'CREATOR_PATH_CONTENT_STARTED'].includes(row.eventType)) continue;
        candidates.push({
          id: `journey:${row.id}`,
          type: row.eventType as LearnerActivityEventDto['type'],
          occurredAt: row.occurredAt,
          courseId,
          courseVersionId: readText(metadata, 'courseVersionId'),
          lessonVersionId: null,
          stableLessonKey: null,
          courseTitle: readText(metadata, 'courseTitle'),
          lessonTitle: readText(metadata, 'lessonTitle'),
          pathTitle: readText(metadata, 'pathTitle'),
          pathId: readText(metadata, 'creatorPathId'),
          pathRevision: isRecord(metadata) && Number.isSafeInteger(metadata.creatorPathRevision)
            ? Number(metadata.creatorPathRevision)
            : null,
        });
      }

      for (const row of completionRows) {
        const enrollment = row.enrollment;
        if (!enrollment?.courseId) continue;
        candidates.push({
          id: `lesson:${row.id}`,
          type: 'LESSON_COMPLETED',
          occurredAt: row.completedAt,
          courseId: enrollment.courseId,
          courseVersionId: enrollment.courseVersionId,
          lessonVersionId: row.lessonVersionId,
          stableLessonKey: row.stableLessonKey,
          courseTitle: null,
          lessonTitle: null,
          pathTitle: null,
          pathId: null,
          pathRevision: null,
        });
      }

      for (const row of progressRows) {
        const enrollment = row.enrollment;
        if (!enrollment || enrollment.userId !== userId || !enrollment.courseId || !enrollment.courseVersionId) continue;
        candidates.push({
          id: `lesson-start:${row.id}`,
          type: 'LESSON_STARTED',
          occurredAt: row.createdAt,
          courseId: enrollment.courseId,
          courseVersionId: enrollment.courseVersionId,
          lessonVersionId: row.lessonId,
          stableLessonKey: row.lessonId,
          courseTitle: null,
          lessonTitle: null,
          pathTitle: null,
          pathId: null,
          pathRevision: null,
        });
      }

      const deduplicatedStarts = candidates.filter((candidate) => {
        if (candidate.type === 'CREATOR_CONTENT_STARTED') {
          return !candidates.some((other) => other.type === 'CREATOR_PATH_CONTENT_STARTED'
            && other.courseId === candidate.courseId
            && other.courseVersionId === candidate.courseVersionId
            && Math.abs(other.occurredAt.getTime() - candidate.occurredAt.getTime()) <= 5_000);
        }
        if (candidate.type !== 'LESSON_STARTED') return true;
        const normalizeLessonKey = (value: string | null) => value
          ? value.startsWith('lesson:') ? value : `lesson:${value}`
          : null;
        const sameLesson = (other: ActivityCandidate) => other.courseId === candidate.courseId
          && other.courseVersionId === candidate.courseVersionId
          && (other.lessonVersionId === candidate.lessonVersionId
            || normalizeLessonKey(other.stableLessonKey) === normalizeLessonKey(candidate.stableLessonKey)
            || normalizeLessonKey(other.stableLessonKey) === normalizeLessonKey(candidate.lessonVersionId)
            || normalizeLessonKey(other.lessonVersionId) === normalizeLessonKey(candidate.stableLessonKey));
        const nearCompletion = candidates.some((other) => other.type === 'LESSON_COMPLETED'
          && sameLesson(other)
          && Math.abs(other.occurredAt.getTime() - candidate.occurredAt.getTime()) <= 5_000);
        const nearCreatorStart = candidates.some((other) =>
          (other.type === 'CREATOR_CONTENT_STARTED' || other.type === 'CREATOR_PATH_CONTENT_STARTED')
          && other.courseId === candidate.courseId
          && other.courseVersionId === candidate.courseVersionId
          && Math.abs(other.occurredAt.getTime() - candidate.occurredAt.getTime()) <= 5_000);
        return !nearCompletion && !nearCreatorStart;
      });
      const ordered = deduplicatedStarts.sort((left, right) => right.occurredAt.getTime() - left.occurredAt.getTime());
      const categorized = ordered.map((candidate) => ({
        ...candidate,
        category: candidate.type.startsWith('CREATOR_') || creatorCourseIds.has(candidate.courseId) ? 'CREATOR' as const : 'LEARNING' as const,
      }));
      const inRange = categorized.filter((candidate) => candidate.occurredAt >= selectedFrom && candidate.occurredAt <= now);
      const filtered = categoryValue === 'CREATOR' ? inRange.filter((candidate) => candidate.category === 'CREATOR') : inRange;
      const selected = filtered.slice(0, limitValue);
      const versionIds = [...new Set(selected.flatMap((candidate) => candidate.courseVersionId
        && (!candidate.courseTitle || candidate.lessonVersionId) ? [candidate.courseVersionId] : []))];
      const versions = new Map<string, CourseVersionInfo | null>(await Promise.all(versionIds.map(async (versionId) => [
        versionId,
        await getCourseVersionById(versionId),
      ] as const)));

      const events: LearnerActivityEventDto[] = selected.map((candidate) => {
        const version = candidate.courseVersionId ? versions.get(candidate.courseVersionId) ?? null : null;
        const lesson = candidate.lessonVersionId
          ? version?.sections.flatMap((section) => section.lessons).find((item) => item.id === candidate.lessonVersionId
            || item.stableLessonKey === candidate.stableLessonKey
            || item.stableLessonKey === `lesson:${candidate.lessonVersionId}`
            || item.id === candidate.stableLessonKey?.replace(/^lesson:/, ''))
          : undefined;
        const courseTitle = candidate.courseTitle || version?.title || (candidate.category === 'CREATOR' ? 'Creator Content' : 'Khóa học');
        const lessonTitle = candidate.lessonTitle || lesson?.title || 'Bài học';
        const detail = candidate.type === 'LESSON_STARTED' || candidate.type === 'LESSON_COMPLETED'
          ? `Trong ${courseTitle}`
          : candidate.type === 'CREATOR_PATH_CONTENT_STARTED'
            ? candidate.pathTitle ? `Lộ trình ${candidate.pathTitle}` : 'Lộ trình Creator'
            : null;
        const labels: Record<LearnerActivityEventDto['type'], string> = {
          LESSON_STARTED: 'Bắt đầu bài học',
          LESSON_COMPLETED: 'Hoàn thành bài học',
          ROADMAP_CHECKPOINT: 'Vị trí đã lưu',
          COURSE_COMPLETED: 'Hoàn thành khóa học',
          CREATOR_CONTENT_STARTED: 'Bắt đầu Creator Content',
          CREATOR_CONTENT_COMPLETED: 'Hoàn thành Creator Content',
          CREATOR_PATH_CONTENT_STARTED: 'Bắt đầu học trong lộ trình Creator',
        };
        const params = new URLSearchParams({ returnTo: '/dashboard/activity' });
        if (candidate.pathId) params.set('creatorPathId', candidate.pathId);
        if (candidate.pathRevision !== null) params.set('creatorPathRevision', String(candidate.pathRevision));
        return {
          id: candidate.id,
          type: candidate.type,
          category: candidate.category,
          occurredAt: candidate.occurredAt.toISOString(),
          label: labels[candidate.type],
          title: candidate.type === 'LESSON_STARTED' || candidate.type === 'LESSON_COMPLETED' ? lessonTitle : courseTitle,
          detail,
          href: lesson
            ? `/learn/${encodeURIComponent(candidate.courseId)}/lesson/${encodeURIComponent(lesson.id)}?${params.toString()}`
            : `/learn/${encodeURIComponent(candidate.courseId)}?${params.toString()}`,
        };
      });

      const countSince = (daysBack: number) => categorized.filter((candidate) =>
        candidate.occurredAt.getTime() >= now.getTime() - daysBack * 24 * 60 * 60 * 1000,
      ).length;
      const data: LearnerActivityFeedDto = {
        days,
        events,
        total: filtered.length,
        hasMore: filtered.length > events.length,
        summary: { last7Days: countSince(7), last30Days: countSince(30) },
      };
      return res.status(200).json({ success: true, code: 200, message: 'Đã tải hoạt động học tập.', data, trace_id: traceId });
    } catch {
      logger.error({ event: 'learner_activity.load_failed', userId, traceId }, 'Learner activity could not be loaded');
      return res.status(503).json({ success: false, code: 503, message: 'Chưa thể tải hoạt động học tập. Vui lòng thử lại.', data: null, trace_id: traceId });
    }
  }

  @Post('api/lessons/:lessonId/complete')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async completeLesson(@Req() req: Request) {
    const res = createResponseAdapter(req);
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const userId = req.user?.userId || '';
    const { lessonId } = req.params;
    const body = (req.body ?? {}) as { courseId?: string; acknowledged?: boolean; mediaDurationSec?: number; creatorPathId?: string; creatorPathRevision?: number };
    if ((body.creatorPathId !== undefined && (typeof body.creatorPathId !== 'string' || !body.creatorPathId.trim()))
      || (body.creatorPathRevision !== undefined && (!body.creatorPathId || !Number.isSafeInteger(body.creatorPathRevision) || body.creatorPathRevision < 0))) {
      return res.status(400).json({ success: false, code: 400, message: 'Thông tin lộ trình không hợp lệ.', data: null, trace_id: traceId });
    }

    try {
      const legacyLesson = body.courseId ? null : await getLessonById(lessonId);
      const courseId = body.courseId ?? legacyLesson?.courseId;
      if (!courseId) {
        const response: ApiResponse<null> = {
          success: false, code: 404, message: 'Không tìm thấy bài học', data: null, trace_id: traceId,
        };
        return res.status(404).json(response);
      }

      // Verify enrollment
      const enrollment = await this.prisma.enrollment.findUnique({
        where: { userId_courseId: { userId, courseId } },
      });
      if (!enrollment) {
        const response: ApiResponse<null> = {
          success: false, code: 403, message: 'Bạn chưa ghi danh khóa học này', data: null, trace_id: traceId,
        };
        return res.status(403).json(response);
      }
      if (enrollment.revokedAt) {
        return res.status(403).json({
          success: false, code: 403, message: 'Quyền truy cập khóa học đã bị thu hồi', data: null, trace_id: traceId,
        });
      }
      if (!enrollment.courseVersionId) {
        return res.status(409).json({
          success: false, code: 409, message: 'Enrollment chưa được pin vào CourseVersion', data: null, trace_id: traceId,
        });
      }

      const version = await getCourseVersionById(enrollment.courseVersionId);
      const versionLesson = version?.sections.flatMap((section) => section.lessons).find((lesson) =>
        lesson.id === lessonId || lesson.stableLessonKey === lessonId || lesson.stableLessonKey === `lesson:${lessonId}`,
      );
      if (!version || !versionLesson || version.courseId !== courseId) {
        return res.status(409).json({
          success: false, code: 409, message: 'Bài học không thuộc phiên bản đã ghi danh', data: null, trace_id: traceId,
        });
      }
      let pathContext: CreatorPathLearningContext | null = null;
      if (body.creatorPathId) {
        const access = await this.authorizeCreatorPathContent(userId, courseId, version.id, body.creatorPathId, body.creatorPathRevision);
        if (!access.allowed) {
          return res.status(access.code).json({ success: false, code: access.code, message: access.message, data: null, trace_id: traceId });
        }
        pathContext = access.context;
      }

      const resume = await this.prisma.lessonResumeState.findUnique({
        where: { enrollmentId_lessonVersionId: { enrollmentId: enrollment.id, lessonVersionId: versionLesson.id } },
      });
      if (body.mediaDurationSec !== undefined && (
        typeof body.mediaDurationSec !== 'number'
        || !Number.isFinite(body.mediaDurationSec)
        || body.mediaDurationSec < 1
        || body.mediaDurationSec > 86_400
      )) {
        return res.status(400).json({
          success: false, code: 400, message: 'mediaDurationSec must be between 1 and 86400 seconds', data: null, trace_id: traceId,
        });
      }
      const evidenceDuration = body.mediaDurationSec !== undefined && versionLesson.type === 'VIDEO'
        ? Math.floor(body.mediaDurationSec)
        : versionLesson.duration;
      const evidencePayload = versionLesson.completionRule.type === 'WATCH_THRESHOLD'
        ? { watchedSeconds: resume?.positionSec ?? 0, totalDuration: evidenceDuration }
        : { acknowledged: body.acknowledged === true };
      const qualification = validateLessonCompletionEvidence(versionLesson.completionRule, evidencePayload);
      if (!qualification.isSatisfied) {
        return res.status(422).json({
          success: false, code: 422, message: qualification.reason ?? 'Completion evidence is insufficient', data: null, trace_id: traceId,
        });
      }

      const evidenceHash = computeEvidenceHash(
        enrollment.id,
        versionLesson.id,
        versionLesson.completionRule.type,
        evidencePayload,
      );
      const progressResult = await this.prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM "enrollments" WHERE id = ${enrollment.id} FOR UPDATE`;
        const currentEnrollment = await tx.enrollment.findUnique({
          where: { id: enrollment.id },
          select: { revokedAt: true, courseVersionId: true },
        });
        if (!currentEnrollment || currentEnrollment.revokedAt) return { kind: 'FORBIDDEN' as const };
        if (currentEnrollment.courseVersionId !== version.id) return { kind: 'VERSION_CHANGED' as const };

        // A completion acknowledgement is itself learner progress. Persist a
        // resume row even when the learner never emitted a separate heartbeat
        // (for example, an article lesson completed with one click), so the
        // progress endpoint and resume state have the same source of truth.
        await tx.lessonResumeState.upsert({
          where: { enrollmentId_lessonVersionId: { enrollmentId: enrollment.id, lessonVersionId: versionLesson.id } },
          create: {
            enrollmentId: enrollment.id,
            lessonVersionId: versionLesson.id,
            stableLessonKey: versionLesson.stableLessonKey,
            positionSec: resume?.positionSec ?? 0,
            revision: 1,
          },
          update: { positionSec: resume?.positionSec ?? 0, revision: { increment: 1 } },
        });
        const existingEvidence = await tx.lessonCompletionEvidence.findUnique({
          where: { enrollmentId_lessonVersionId: { enrollmentId: enrollment.id, lessonVersionId: versionLesson.id } },
        });
        if (!existingEvidence) {
          await tx.lessonCompletionEvidence.create({
            data: {
              enrollmentId: enrollment.id,
              lessonVersionId: versionLesson.id,
              stableLessonKey: versionLesson.stableLessonKey,
              ruleType: versionLesson.completionRule.type,
              evidenceSnapshot: evidencePayload,
              evidenceHash,
            },
          });
        }
        const lessonProgress = await tx.lessonProgress.upsert({
          where: { userId_lessonId: { userId, lessonId } },
          create: { userId, lessonId, courseId, enrollmentId: enrollment.id, isCompleted: true, lastWatched: resume?.positionSec ?? 0 },
          update: { isCompleted: true, lastWatched: resume?.positionSec ?? 0 },
        });
        if ((tx as any).learningJourneyEvent) {
          const dayKey = new Date().toISOString().slice(0, 10);
          await recordLearningJourneyEvent(tx, {
            userId,
            eventType: 'LEARNING_DAY_ACTIVE',
            entityType: 'ENROLLMENT',
            entityId: enrollment.id,
            dedupeKey: `${enrollment.id}:LEARNING_DAY_ACTIVE:${dayKey}`,
            occurredAt: new Date(),
            metadata: { courseId, lessonId, dayKey },
          });
        }
        return { kind: 'COMPLETED' as const, progress: lessonProgress };
      });
      if (progressResult.kind === 'FORBIDDEN') {
        return res.status(403).json({ success: false, code: 403, message: 'Enrollment access has been revoked', data: null, trace_id: traceId });
      }
      if (progressResult.kind === 'VERSION_CHANGED') {
        return res.status(409).json({ success: false, code: 409, message: 'Enrollment course version changed', data: null, trace_id: traceId });
      }
      const progress = progressResult.progress;

      if (pathContext) {
        try {
          await this.recordCreatorPathContentStarted(userId, courseId, enrollment.courseVersionId, pathContext, traceId);
        } catch {
          logger.warn({ event: 'creator_path.analytics_start_failed', traceId, creatorPathId: pathContext.pathId }, 'Creator Path start analytics event could not be recorded');
        }
      }

      const totalLessons = version.sections.flatMap((section) => section.lessons).filter((lesson) => lesson.isRequired).length;

      const certResult = await this.issueCertificateIfEligible({
        userId,
        courseId,
        enrollmentId: enrollment.id,
        courseVersionId: enrollment.courseVersionId,
        totalLessons,
      });

      if (certResult.completion.isCompleted && (this.prisma as any).learningJourneyEvent) {
        await recordLearningJourneyEvent(this.prisma, {
          userId,
          eventType: 'COURSE_COMPLETED',
          entityType: 'ENROLLMENT',
          entityId: enrollment.id,
          dedupeKey: `${enrollment.id}:COURSE_COMPLETED`,
          metadata: { courseId, courseVersionId: enrollment.courseVersionId, courseTitle: version.title },
        });
      }

      if (certResult.completion.isCompleted) {
        try {
          const course = await getCourseById(courseId, { throwOnUnavailable: true });
          if (course?.creatorResourceKind === 'CONTENT') {
            await this.ensureCreatorPathCertificatesForContent(userId, courseId, enrollment.courseVersionId, traceId);
            // An ARTICLE may complete on its first interaction without a progress heartbeat.
            if ((this.prisma as any).learningJourneyEvent) {
              await recordLearningJourneyEvent(this.prisma, {
                userId,
                eventType: 'CREATOR_CONTENT_STARTED',
                entityType: 'CREATOR_CONTENT',
                entityId: courseId,
                dedupeKey: `${enrollment.id}:CREATOR_CONTENT_STARTED:${enrollment.courseVersionId}`,
                metadata: { courseId, courseVersionId: enrollment.courseVersionId, courseTitle: version.title },
              });
              await recordLearningJourneyEvent(this.prisma, {
                userId,
                eventType: 'CREATOR_CONTENT_COMPLETED',
                entityType: 'CREATOR_CONTENT',
                entityId: courseId,
                dedupeKey: `${enrollment.id}:CREATOR_CONTENT_COMPLETED:${enrollment.courseVersionId}`,
                metadata: { courseId, courseVersionId: enrollment.courseVersionId, courseTitle: version.title },
              });
            }
          }
        } catch {
          logger.warn({ event: 'creator_path_certificate.issue_failed', traceId }, 'Creator Path certificate could not be issued');
        }
      }

      const response: ApiResponse<{
        progress: typeof progress;
        courseCompleted: boolean;
        progressPercent: number;
        certificate: any;
      }> = {
        success: true,
        code: 200,
        message: 'Hoàn thành bài học',
        data: {
          progress,
          courseCompleted: certResult.completion.isCompleted,
          progressPercent: certResult.completion.progressPercent,
          certificate: certResult.certificates[0] ?? null,
        },
        trace_id: traceId,
      };
      return res.status(200).json(response);
    } catch {
      logger.error({ event: 'learning.lesson_completion.failed', traceId }, 'Lesson completion failed');
      const response: ApiResponse<null> = {
        success: false, code: 500, message: 'Lỗi hệ thống', data: null, trace_id: traceId,
      };
      return res.status(500).json(response);
    }
  }

  @Post('api/lessons/:lessonId/progress')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async updateLessonProgress(@Req() req: Request) {
    const res = createResponseAdapter(req);
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const userId = req.user?.userId || '';
    const { lessonId } = req.params;
    const progressBody = (req.body ?? {}) as {
      lastWatched?: number;
      courseId?: string;
      revision?: number;
      mediaDurationSec?: number;
      creatorPathId?: string;
      creatorPathRevision?: number;
    };
    const { lastWatched, courseId: requestedCourseId, revision, mediaDurationSec, creatorPathId, creatorPathRevision } = progressBody;
    if ((creatorPathId !== undefined && (typeof creatorPathId !== 'string' || !creatorPathId.trim()))
      || (creatorPathRevision !== undefined && (!creatorPathId || !Number.isSafeInteger(creatorPathRevision) || creatorPathRevision < 0))) {
      return res.status(400).json({ success: false, code: 400, message: 'Thông tin lộ trình không hợp lệ.', data: null, trace_id: traceId });
    }

    try {
      const legacyLesson = requestedCourseId ? null : await getLessonById(lessonId);
      const courseId = requestedCourseId ?? legacyLesson?.courseId;
      if (!courseId) {
        const response: ApiResponse<null> = {
          success: false, code: 404, message: 'Không tìm thấy bài học', data: null, trace_id: traceId,
        };
        return res.status(404).json(response);
      }

      const enrollment = await this.prisma.enrollment.findUnique({
        where: { userId_courseId: { userId, courseId } },
      });
      if (!enrollment) {
        const response: ApiResponse<null> = {
          success: false, code: 403, message: 'Chưa ghi danh khóa học', data: null, trace_id: traceId,
        };
        return res.status(403).json(response);
      }
      if (enrollment.revokedAt) {
        return res.status(403).json({
          success: false, code: 403, message: 'Quyền truy cập khóa học đã bị thu hồi', data: null, trace_id: traceId,
        });
      }
      if (!enrollment.courseVersionId) {
        return res.status(409).json({ success: false, code: 409, message: 'Enrollment chưa được pin vào CourseVersion', data: null, trace_id: traceId });
      }
      const version = await getCourseVersionById(enrollment.courseVersionId);
      const versionLesson = version?.sections.flatMap((section) => section.lessons).find((lesson) =>
        lesson.id === lessonId || lesson.stableLessonKey === lessonId || lesson.stableLessonKey === `lesson:${lessonId}`,
      );
      if (!version || !versionLesson || version.courseId !== courseId) {
        return res.status(409).json({ success: false, code: 409, message: 'Bài học không thuộc phiên bản đã ghi danh', data: null, trace_id: traceId });
      }
      let pathContext: CreatorPathLearningContext | null = null;
      if (creatorPathId) {
        const access = await this.authorizeCreatorPathContent(userId, courseId, version.id, creatorPathId, creatorPathRevision);
        if (!access.allowed) {
          return res.status(access.code).json({ success: false, code: access.code, message: access.message, data: null, trace_id: traceId });
        }
        pathContext = access.context;
      }
      if (mediaDurationSec !== undefined && (
        typeof mediaDurationSec !== 'number'
        || !Number.isFinite(mediaDurationSec)
        || mediaDurationSec < 1
        || mediaDurationSec > 86_400
      )) {
        return res.status(400).json({
          success: false, code: 400, message: 'mediaDurationSec must be between 1 and 86400 seconds', data: null, trace_id: traceId,
        });
      }
      const progressDuration = versionLesson.type === 'VIDEO' && mediaDurationSec !== undefined
        ? Math.floor(mediaDurationSec)
        : versionLesson.duration;
      const nextPosition = Math.min(
        Math.max(0, Number.isFinite(lastWatched) ? Math.floor(lastWatched ?? 0) : 0),
        Math.max(0, progressDuration),
      );
      const existingResume = await this.prisma.lessonResumeState.findUnique({
        where: { enrollmentId_lessonVersionId: { enrollmentId: enrollment.id, lessonVersionId: versionLesson.id } },
      });
      if (revision !== undefined && existingResume && revision !== existingResume.revision) {
        return res.status(409).json({ success: false, code: 409, message: 'Progress revision conflict', data: existingResume, trace_id: traceId });
      }

      const resumeState = await this.prisma.lessonResumeState.upsert({
        where: { enrollmentId_lessonVersionId: { enrollmentId: enrollment.id, lessonVersionId: versionLesson.id } },
        create: {
          enrollmentId: enrollment.id,
          lessonVersionId: versionLesson.id,
          stableLessonKey: versionLesson.stableLessonKey,
          positionSec: nextPosition,
          revision: 1,
        },
        update: { positionSec: nextPosition, revision: { increment: 1 } },
      });
      await this.prisma.lessonProgress.upsert({
        where: { userId_lessonId: { userId, lessonId } },
        create: { userId, lessonId, courseId, enrollmentId: enrollment.id, lastWatched: nextPosition },
        update: { lastWatched: nextPosition },
      });
      if (pathContext) {
        try {
          await this.recordCreatorPathContentStarted(userId, courseId, enrollment.courseVersionId, pathContext, traceId);
        } catch {
          logger.warn({ event: 'creator_path.analytics_start_failed', traceId, creatorPathId: pathContext.pathId }, 'Creator Path start analytics event could not be recorded');
        }
      }
      if (!existingResume) {
        try {
          const course = await getCourseById(courseId, { throwOnUnavailable: true });
          if (course?.creatorResourceKind === 'CONTENT' && enrollment.courseVersionId) {
            await recordLearningJourneyEvent(this.prisma, {
              userId,
              eventType: 'CREATOR_CONTENT_STARTED',
              entityType: 'CREATOR_CONTENT',
              entityId: courseId,
              dedupeKey: `${enrollment.id}:CREATOR_CONTENT_STARTED:${enrollment.courseVersionId}`,
              metadata: { courseId, courseVersionId: enrollment.courseVersionId, courseTitle: version.title },
            });
          }
        } catch {
          logger.warn({ event: 'creator_content.analytics_start_failed', courseId, userId, traceId }, 'Creator Content start analytics event could not be recorded');
        }
      }

      const response: ApiResponse<typeof resumeState> = {
        success: true, code: 200, message: 'Đã lưu tiến độ', data: resumeState, trace_id: traceId,
      };
      return res.status(200).json(response);
    } catch {
      logger.error({ event: 'learning.lesson_progress.failed', userId, lessonId, traceId }, 'Lesson progress update failed');
      const response: ApiResponse<null> = {
        success: false, code: 500, message: 'Lỗi hệ thống', data: null, trace_id: traceId,
      };
      return res.status(500).json(response);
    }
  }

  @Get('api/creator/content-analytics')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async getCreatorContentAnalytics(@Req() req: Request) {
    const res = createResponseAdapter(req);
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const userId = req.user?.userId || '';
    const userRole = String(req.user?.userRole || req.headers['x-user-role'] || '').toUpperCase();
    if (userRole !== 'CREATOR') {
      return res.status(403).json({ success: false, code: 403, message: 'Chỉ Creator được xem analytics Content', data: null, trace_id: traceId });
    }
    const rawDays = typeof req.query.days === 'string' ? Number(req.query.days) : 30;
    const days = ([7, 30, 90] as const).find((value) => value === rawDays) ?? null;
    if (!days) return res.status(400).json({ success: false, code: 400, message: 'days phải là 7, 30 hoặc 90', data: null, trace_id: traceId });

    try {
      const eligibility = await checkCreatorMutationEligibility(userId, 'CREATOR', traceId);
      if (!eligibility.allowed) {
        return res.status(eligibility.statusCode).json({ success: false, code: eligibility.statusCode, message: eligibility.message, data: null, trace_id: traceId });
      }
      const [catalog, contentCatalog] = await Promise.all([
        getCreatorContentCatalog(userId, traceId, true),
        getCreatorContentCatalog(userId, traceId),
      ]);
      const contentIds = catalog.map((content) => content.id);
      const dailyContentIds = contentCatalog.map((content) => content.id);
      const now = new Date();
      const from = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
      const [events, questions, dailyAnalytics] = await Promise.all([
        contentIds.length === 0 ? Promise.resolve([]) : this.prisma.learningJourneyEvent.findMany({
          where: {
            entityType: 'CREATOR_CONTENT', entityId: { in: contentIds },
            eventType: { in: ['CREATOR_CONTENT_STARTED', 'CREATOR_CONTENT_COMPLETED'] },
            occurredAt: { gte: from, lte: now },
          },
          select: { userId: true, eventType: true, entityId: true, metadata: true },
        }),
        contentIds.length === 0 ? Promise.resolve([]) : this.prisma.question.findMany({
          where: {
            courseId: { in: contentIds }, courseVersionId: { not: null }, visibility: 'COURSE',
            isHidden: false, deletedAt: null, createdAt: { gte: from, lte: now },
          },
          orderBy: { createdAt: 'desc' }, take: 2_000,
          select: {
            id: true, courseId: true, courseVersionId: true, title: true, topicKey: true,
            tags: true, isAnswered: true, createdAt: true,
            answers: { where: { isInstructor: true, isHidden: false, deletedAt: null }, orderBy: { createdAt: 'asc' }, take: 1, select: { id: true } },
          },
        }),
        getCreatorContentDailySeries(this.prisma, dailyContentIds, days, now),
      ]);
      const questionIds = questions.map((question) => question.id);
      const notes = questionIds.length === 0 ? [] : await this.prisma.creatorQuestionNote.findMany({
        where: { creatorId: userId, questionId: { in: questionIds } },
        select: { questionId: true, note: true },
      });
      const noteByQuestionId = new Map(notes.map((note) => [note.questionId, note.note]));
      const courseById = new Map(catalog.map((content) => [content.id, content]));
      const versionRows = new Map<string, {
        contentId: string; courseVersionId: string; started: Set<string>; completed: Set<string>;
        questionCount: number; unansweredQuestionCount: number;
      }>();
      const getVersion = (contentId: string, courseVersionId: string) => {
        const key = `${contentId}:${courseVersionId}`;
        let row = versionRows.get(key);
        if (!row) {
          row = { contentId, courseVersionId, started: new Set(), completed: new Set(), questionCount: 0, unansweredQuestionCount: 0 };
          versionRows.set(key, row);
        }
        return row;
      };
      for (const content of catalog) if (content.activeVersionId) getVersion(content.id, content.activeVersionId);
      for (const event of events) {
        if (!event.entityId || !courseById.has(event.entityId) || !isRecord(event.metadata)) continue;
        const courseVersionId = event.metadata.courseVersionId;
        if (typeof courseVersionId !== 'string') continue;
        const row = getVersion(event.entityId, courseVersionId);
        (event.eventType === 'CREATOR_CONTENT_STARTED' ? row.started : row.completed).add(event.userId);
      }
      const topicCounts = new Map<string, { questionCount: number; unansweredQuestionCount: number }>();
      const questionDtos = questions.flatMap((question) => {
        if (!question.courseId || !question.courseVersionId || !courseById.has(question.courseId)) return [];
        const tags = Array.isArray(question.tags) ? question.tags.filter((tag): tag is string => typeof tag === 'string').slice(0, 10) : [];
        const topic = question.topicKey?.trim() || tags[0] || 'Chưa gắn chủ đề';
        const row = getVersion(question.courseId, question.courseVersionId);
        row.questionCount += 1;
        const creatorAnswerId = question.answers[0]?.id ?? null;
        if (!creatorAnswerId) row.unansweredQuestionCount += 1;
        const topicCount = topicCounts.get(topic) ?? { questionCount: 0, unansweredQuestionCount: 0 };
        topicCount.questionCount += 1;
        if (!creatorAnswerId) topicCount.unansweredQuestionCount += 1;
        topicCounts.set(topic, topicCount);
        return [{
          id: question.id,
          contentId: question.courseId,
          courseVersionId: question.courseVersionId,
          title: question.title,
          topic,
          tags,
          isAnswered: Boolean(creatorAnswerId),
          answerCount: creatorAnswerId ? 1 : 0,
          creatorAnswerId,
          createdAt: question.createdAt.toISOString(),
          privateNote: noteByQuestionId.get(question.id) ?? null,
        }];
      });
      const contents = catalog.map((content) => ({
        contentId: content.id,
        title: content.title,
        slug: content.slug,
        versions: [...versionRows.values()].filter((row) => row.contentId === content.id)
          .sort((left, right) => left.courseVersionId === content.activeVersionId ? -1 : right.courseVersionId === content.activeVersionId ? 1 : 0)
          .map((row) => ({
            courseVersionId: row.courseVersionId,
            isCurrent: row.courseVersionId === content.activeVersionId,
            startedLearners: row.started.size,
            completedLearners: row.completed.size,
            questionCount: row.questionCount,
            unansweredQuestionCount: row.unansweredQuestionCount,
          })),
      })).sort((left, right) => {
        const leftStarts = left.versions.reduce((total, version) => total + version.startedLearners, 0);
        const rightStarts = right.versions.reduce((total, version) => total + version.startedLearners, 0);
        return rightStarts - leftStarts || left.title.localeCompare(right.title);
      });
      const data = {
        from: from.toISOString(), to: now.toISOString(), days,
        timeZone: dailyAnalytics.timeZone,
        dailySeries: dailyAnalytics.dailySeries,
        contents,
        topics: [...topicCounts.entries()].map(([topic, counts]) => ({ topic, ...counts }))
          .sort((left, right) => right.questionCount - left.questionCount).slice(0, 10),
        questions: questionDtos,
      };
      return res.status(200).json({ success: true, code: 200, message: 'Creator Content analytics loaded', data, trace_id: traceId });
    } catch {
      logger.error({ event: 'creator_content.analytics_failed', userId, traceId }, 'Creator Content analytics failed');
      return res.status(503).json({ success: false, code: 503, message: 'Chưa thể tải analytics Content; hãy thử lại', data: null, trace_id: traceId });
    }
  }

  @Get('api/creator/path-analytics')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async getCreatorPathAnalytics(@Req() req: Request) {
    const res = createResponseAdapter(req);
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const userId = req.user?.userId || '';
    const userRole = String(req.user?.userRole || req.headers['x-user-role'] || '').toUpperCase();
    if (userRole !== 'CREATOR') {
      return res.status(403).json({ success: false, code: 403, message: 'Chỉ Creator được xem hoạt động theo lộ trình', data: null, trace_id: traceId });
    }
    const rawDays = typeof req.query.days === 'string' ? Number(req.query.days) : 30;
    const days = ([7, 30, 90] as const).find((value) => value === rawDays) ?? null;
    if (!days) return res.status(400).json({ success: false, code: 400, message: 'days phải là 7, 30 hoặc 90', data: null, trace_id: traceId });

    try {
      const eligibility = await checkCreatorMutationEligibility(userId, 'CREATOR', traceId);
      if (!eligibility.allowed) {
        return res.status(eligibility.statusCode).json({ success: false, code: eligibility.statusCode, message: eligibility.message, data: null, trace_id: traceId });
      }
      const catalog = await getCreatorContentCatalog(userId, traceId);
      const contentIds = catalog.map((content) => content.id);
      const contentIdSet = new Set(contentIds);
      const now = new Date();
      const from = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
      const [events, certificates] = contentIds.length === 0 ? [[], []] : await Promise.all([
        this.prisma.learningJourneyEvent.findMany({
          where: {
            entityType: 'CREATOR_CONTENT', entityId: { in: contentIds }, eventType: 'CREATOR_PATH_CONTENT_STARTED',
            occurredAt: { gte: from, lte: now },
          },
          select: { userId: true, entityId: true, metadata: true },
        }),
        this.prisma.certificate.findMany({
          where: {
            certificateType: 'CREATOR_PATH', status: 'ISSUED', revokedAt: null,
            completedAt: { gte: from, lte: now }, creatorPathId: { not: null }, creatorPathRevision: { not: null },
          },
          select: { userId: true, creatorPathId: true, creatorPathRevision: true, courseTitle: true, completionEvidence: true },
        }),
      ]);

      const pathRows = new Map<string, {
        pathId: string;
        pathRevision: number;
        title: string;
        started: Set<string>;
        completed: Set<string>;
      }>();
      const getPath = (pathId: string, pathRevision: number, title?: string | null) => {
        const key = `${pathId}:${pathRevision}`;
        let row = pathRows.get(key);
        if (!row) {
          row = {
            pathId,
            pathRevision,
            title: title?.trim().slice(0, 300) || `Lộ trình · ${pathId.slice(0, 8)}`,
            started: new Set(),
            completed: new Set(),
          };
          pathRows.set(key, row);
        } else if (title?.trim()) {
          row.title = title.trim().slice(0, 300);
        }
        return row;
      };

      for (const event of events) {
        if (!event.entityId || !contentIdSet.has(event.entityId) || !isRecord(event.metadata)) continue;
        const pathId = event.metadata.creatorPathId;
        const pathRevision = event.metadata.creatorPathRevision;
        if (typeof pathId !== 'string' || !pathId || !Number.isSafeInteger(pathRevision) || Number(pathRevision) < 0) continue;
        getPath(pathId, Number(pathRevision), typeof event.metadata.pathTitle === 'string' ? event.metadata.pathTitle : null)
          .started.add(event.userId);
      }

      for (const certificate of certificates) {
        if (!certificate.creatorPathId || certificate.creatorPathRevision === null || !Array.isArray(certificate.completionEvidence)) continue;
        const includesOwnedContent = certificate.completionEvidence.some((entry) =>
          isRecord(entry) && typeof entry.contentId === 'string' && contentIdSet.has(entry.contentId),
        );
        if (!includesOwnedContent) continue;
        getPath(certificate.creatorPathId, certificate.creatorPathRevision, certificate.courseTitle)
          .completed.add(certificate.userId);
      }

      const paths = [...pathRows.values()].map((path) => ({
        pathId: path.pathId,
        pathRevision: path.pathRevision,
        title: path.title,
        startedLearners: path.started.size,
        completedLearners: path.completed.size,
      })).sort((left, right) => right.startedLearners - left.startedLearners
        || right.completedLearners - left.completedLearners
        || left.title.localeCompare(right.title));
      return res.status(200).json({
        success: true, code: 200, message: 'Creator Path analytics loaded',
        data: { from: from.toISOString(), to: now.toISOString(), days, paths }, trace_id: traceId,
      });
    } catch {
      logger.error({ event: 'creator_path.analytics_failed', userId, traceId }, 'Creator Path analytics failed');
      return res.status(503).json({ success: false, code: 503, message: 'Chưa thể tải hoạt động theo lộ trình; hãy thử lại', data: null, trace_id: traceId });
    }
  }

  @Get('api/creator/questions/:questionId/note')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async getCreatorQuestionNote(@Req() req: Request) {
    const res = createResponseAdapter(req);
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const userId = req.user?.userId || '';
    const userRole = String(req.user?.userRole || req.headers['x-user-role'] || '').toUpperCase();
    const questionId = req.params.questionId;
    if (userRole !== 'CREATOR') {
      return res.status(403).json({ success: false, code: 403, message: 'Chỉ Creator được xem ghi chú câu hỏi', data: null, trace_id: traceId });
    }
    try {
      const question = await this.prisma.question.findFirst({
        where: { id: questionId, visibility: 'COURSE', deletedAt: null },
      });
      if (!question) return res.status(404).json({ success: false, code: 404, message: 'Không tìm thấy câu hỏi này', data: null, trace_id: traceId });
      const access = await this.getQuestionQaAccess(question, userId, userRole);
      if (!access.canAccess || !access.permissions.canManagePrivateNotes) {
        return res.status(404).json({ success: false, code: 404, message: 'Không tìm thấy ghi chú câu hỏi', data: null, trace_id: traceId });
      }
      const note = await this.prisma.creatorQuestionNote.findUnique({
        where: { creatorId_questionId: { creatorId: userId, questionId } },
        select: { note: true, updatedAt: true },
      });
      const data: CreatorQaQuestionNoteDto = { questionId, note: note?.note ?? null, updatedAt: note?.updatedAt.toISOString() ?? null };
      return res.status(200).json({ success: true, code: 200, message: 'Đã tải ghi chú riêng.', data, trace_id: traceId });
    } catch {
      return res.status(503).json({ success: false, code: 503, message: 'Chưa thể tải ghi chú; hãy thử lại', data: null, trace_id: traceId });
    }
  }

  @Put('api/creator/questions/:questionId/note')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async saveCreatorQuestionNote(@Req() req: Request) {
    const res = createResponseAdapter(req);
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const userId = req.user?.userId || '';
    const userRole = String(req.user?.userRole || req.headers['x-user-role'] || '').toUpperCase();
    if (userRole !== 'CREATOR') {
      return res.status(403).json({ success: false, code: 403, message: 'Chỉ Creator được lưu ghi chú câu hỏi', data: null, trace_id: traceId });
    }
    const questionId = req.params.questionId;
    const rawNote = (req.body as { note?: unknown } | undefined)?.note;
    if (typeof rawNote !== 'string' || rawNote.length > 4_000) {
      return res.status(400).json({ success: false, code: 400, message: 'Ghi chú phải là văn bản tối đa 4.000 ký tự', data: null, trace_id: traceId });
    }
    const note = rawNote.trim();
    try {
      const question = await this.prisma.question.findFirst({
        where: { id: questionId, visibility: 'COURSE', deletedAt: null },
      });
      if (!question || !question.courseId || !question.courseVersionId) {
        return res.status(404).json({ success: false, code: 404, message: 'Không tìm thấy câu hỏi này', data: null, trace_id: traceId });
      }
      const access = await this.getQuestionQaAccess(question, userId, userRole);
      if (!access.canAccess || !access.permissions.canManagePrivateNotes) {
        return res.status(403).json({ success: false, code: 403, message: 'Bạn không có quyền ghi chú cho câu hỏi này', data: null, trace_id: traceId });
      }
      const eligibility = await checkCreatorMutationEligibility(userId, 'CREATOR', traceId);
      if (!eligibility.allowed) {
        return res.status(eligibility.statusCode).json({ success: false, code: eligibility.statusCode, message: eligibility.message, data: null, trace_id: traceId });
      }
      if (!note) {
        await this.prisma.creatorQuestionNote.deleteMany({ where: { creatorId: userId, questionId } });
      } else {
        await this.prisma.creatorQuestionNote.upsert({
          where: { creatorId_questionId: { creatorId: userId, questionId } },
          create: { creatorId: userId, questionId, courseId: question.courseId, courseVersionId: question.courseVersionId, note },
          update: { courseId: question.courseId, courseVersionId: question.courseVersionId, note },
        });
      }
      const savedNote = note ? await this.prisma.creatorQuestionNote.findUnique({
        where: { creatorId_questionId: { creatorId: userId, questionId } },
        select: { updatedAt: true },
      }) : null;
      const data: CreatorQaQuestionNoteDto = { questionId, note: note || null, updatedAt: savedNote?.updatedAt.toISOString() ?? null };
      return res.status(200).json({ success: true, code: 200, message: note ? 'Ghi chú riêng đã được lưu' : 'Ghi chú riêng đã được xóa', data, trace_id: traceId });
    } catch (error) {
      logger.error({ err: error, questionId, userId, traceId }, 'Creator Question note save failed');
      return res.status(503).json({ success: false, code: 503, message: 'Chưa thể lưu ghi chú; hãy thử lại', data: null, trace_id: traceId });
    }
  }

  @Post('api/creator/questions/:questionId/read')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async markCreatorQuestionRead(@Req() req: Request) {
    const res = createResponseAdapter(req);
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const userId = req.user?.userId || '';
    const userRole = String(req.user?.userRole || req.headers['x-user-role'] || '').toUpperCase();
    const questionId = req.params.questionId;
    if (userRole !== 'CREATOR') {
      return res.status(403).json({ success: false, code: 403, message: 'Chỉ Creator được cập nhật trạng thái đã đọc', data: null, trace_id: traceId });
    }
    try {
      const question = await this.prisma.question.findFirst({ where: { id: questionId, visibility: 'COURSE', deletedAt: null } });
      if (!question) return res.status(404).json({ success: false, code: 404, message: 'Không tìm thấy câu hỏi này', data: null, trace_id: traceId });
      const access = await this.getQuestionQaAccess(question, userId, userRole);
      if (!access.canAccess || !access.permissions.canManagePrivateNotes) {
        return res.status(404).json({ success: false, code: 404, message: 'Không tìm thấy câu hỏi này', data: null, trace_id: traceId });
      }
      const observed = isRecord(req.body) && typeof req.body.lastActivityAt === 'string' ? new Date(req.body.lastActivityAt) : question.lastActivityAt;
      if (!Number.isFinite(observed.getTime()) || observed > new Date()) return this.qaReply(req,400,null,'Thời điểm đọc chưa hợp lệ.');
      const readAt = observed;
      await this.prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM questions WHERE id=${questionId} FOR UPDATE`;
        const current = await tx.question.findUniqueOrThrow({where:{id:questionId}});
        const isUnread = current.lastActivityAt > observed;
        const previous = await tx.creatorQuestionRead.findUnique({where:{creatorId_questionId:{creatorId:userId,questionId}}});
        if (previous && previous.readAt > observed) return;
        await tx.creatorQuestionRead.upsert({where:{creatorId_questionId:{creatorId:userId,questionId}},create:{creatorId:userId,questionId,isUnread,readAt},update:{isUnread,readAt}});
      });
      return res.status(200).json({ success: true, code: 200, message: 'Câu hỏi đã được đánh dấu đã đọc.', data: { questionId, readAt: readAt.toISOString() }, trace_id: traceId });
    } catch {
      return res.status(503).json({ success: false, code: 503, message: 'Chưa thể cập nhật trạng thái đọc; hãy thử lại', data: null, trace_id: traceId });
    }
  }

  @Get('api/creator/questions/:questionId/history')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async getCreatorQuestionHistory(@Req() req: Request) {
    const res = createResponseAdapter(req);
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const userId = req.user?.userId || '';
    const userRole = String(req.user?.userRole || req.headers['x-user-role'] || '').toUpperCase();
    const questionId = req.params.questionId;
    const rawLimit = req.query.limit === undefined ? '50' : req.query.limit;
    const limit = typeof rawLimit === 'string' ? Number(rawLimit) : NaN;
    if (userRole !== 'CREATOR') {
      return res.status(403).json({ success: false, code: 403, message: 'Chỉ Creator được xem lịch sử câu hỏi', data: null, trace_id: traceId });
    }
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100) {
      return res.status(400).json({ success: false, code: 400, message: 'Số mục lịch sử chưa hợp lệ', data: null, trace_id: traceId });
    }
    try {
      const question = await this.prisma.question.findFirst({ where: { id: questionId, visibility: 'COURSE', deletedAt: null } });
      if (!question) return res.status(404).json({ success: false, code: 404, message: 'Không tìm thấy câu hỏi này', data: null, trace_id: traceId });
      const access = await this.getQuestionQaAccess(question, userId, userRole);
      if (!access.canAccess || !access.permissions.canReadHistory) {
        return res.status(404).json({ success: false, code: 404, message: 'Không tìm thấy lịch sử câu hỏi', data: null, trace_id: traceId });
      }
      const [activities, moderation] = await Promise.all([
        this.prisma.qaQuestionActivity.findMany({ where: { questionId }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: limit }),
        this.prisma.communityModerationAction.findMany({ where: { questionId }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: limit }),
      ]);
      const rows = [
        ...activities.map((item) => ({ id: item.id, eventType: item.eventType, actorId: item.actorId, fromState: item.fromState, toState: item.toState, createdAt: item.createdAt })),
        ...moderation.map((item) => ({ id: item.id, eventType: `MODERATION_${item.action}`, actorId: item.actorId, fromState: null, toState: null, createdAt: item.createdAt })),
      ].sort((left, right) => right.createdAt.getTime() - left.createdAt.getTime() || right.id.localeCompare(left.id)).slice(0, limit);
      const actorIds = [...new Set(rows.map((item) => item.actorId))];
      const actors = actorIds.length > 0 ? await getUsersBatch(actorIds) : {};
      const items: QaHistoryItemDto[] = rows.map((item) => ({
        id: item.id,
        eventType: item.eventType,
        actorId: item.actorId,
        actorName: (actors as Record<string, { name?: string }>)[item.actorId]?.name ?? null,
        fromState: item.fromState as QaBusinessState | null,
        toState: item.toState as QaBusinessState | null,
        createdAt: item.createdAt.toISOString(),
      }));
      return res.status(200).json({ success: true, code: 200, message: 'Đã tải lịch sử câu hỏi.', data: { questionId, items }, trace_id: traceId });
    } catch {
      return res.status(503).json({ success: false, code: 503, message: 'Chưa thể tải lịch sử câu hỏi; hãy thử lại', data: null, trace_id: traceId });
    }
  }

  @Get('api/creator/qa-templates')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async listCreatorQaTemplates(@Req() req: Request) {
    const res = createResponseAdapter(req);
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const userId = req.user?.userId || '';
    const userRole = String(req.user?.userRole || req.headers['x-user-role'] || '').toUpperCase();
    if (userRole !== 'CREATOR') return res.status(403).json({ success: false, code: 403, message: 'Chỉ Creator được quản lý mẫu trả lời', data: null, trace_id: traceId });
    try {
      const items = await this.prisma.creatorQaReplyTemplate.findMany({
        where: { creatorId: userId },
        orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
        take: 100,
      });
      const data: { items: CreatorQaReplyTemplateDto[] } = { items: items.map((item) => ({ ...item, createdAt: item.createdAt.toISOString(), updatedAt: item.updatedAt.toISOString() })) };
      return res.status(200).json({ success: true, code: 200, message: 'Đã tải mẫu trả lời.', data, trace_id: traceId });
    } catch {
      return res.status(503).json({ success: false, code: 503, message: 'Chưa thể tải mẫu trả lời; hãy thử lại', data: null, trace_id: traceId });
    }
  }

  @Post('api/creator/qa-templates')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async createCreatorQaTemplate(@Req() req: Request) {
    const res = createResponseAdapter(req);
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const userId = req.user?.userId || '';
    const userRole = String(req.user?.userRole || req.headers['x-user-role'] || '').toUpperCase();
    const input = (req.body ?? {}) as { title?: unknown; content?: unknown };
    const title = typeof input.title === 'string' ? input.title.trim() : '';
    const content = typeof input.content === 'string' ? input.content.trim() : '';
    if (userRole !== 'CREATOR') return res.status(403).json({ success: false, code: 403, message: 'Chỉ Creator được quản lý mẫu trả lời', data: null, trace_id: traceId });
    if (!title || title.length > 100 || !content || content.length > 5_000) return res.status(400).json({ success: false, code: 400, message: 'Tên và nội dung mẫu trả lời chưa hợp lệ', data: null, trace_id: traceId });
    try {
      const item = await this.prisma.creatorQaReplyTemplate.create({ data: { creatorId: userId, title, content } });
      const data: CreatorQaReplyTemplateDto = { ...item, createdAt: item.createdAt.toISOString(), updatedAt: item.updatedAt.toISOString() };
      return res.status(201).json({ success: true, code: 201, message: 'Đã tạo mẫu trả lời.', data, trace_id: traceId });
    } catch {
      return res.status(503).json({ success: false, code: 503, message: 'Chưa thể tạo mẫu trả lời; hãy thử lại', data: null, trace_id: traceId });
    }
  }

  @Put('api/creator/qa-templates/:templateId')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async updateCreatorQaTemplate(@Req() req: Request) {
    const res = createResponseAdapter(req);
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const userId = req.user?.userId || '';
    const userRole = String(req.user?.userRole || req.headers['x-user-role'] || '').toUpperCase();
    const input = (req.body ?? {}) as { title?: unknown; content?: unknown };
    const title = typeof input.title === 'string' ? input.title.trim() : '';
    const content = typeof input.content === 'string' ? input.content.trim() : '';
    if (userRole !== 'CREATOR') return res.status(403).json({ success: false, code: 403, message: 'Chỉ Creator được quản lý mẫu trả lời', data: null, trace_id: traceId });
    if (!title || title.length > 100 || !content || content.length > 5_000) return res.status(400).json({ success: false, code: 400, message: 'Tên và nội dung mẫu trả lời chưa hợp lệ', data: null, trace_id: traceId });
    try {
      const changed = await this.prisma.creatorQaReplyTemplate.updateMany({
        where: { id: req.params.templateId, creatorId: userId },
        data: { title, content },
      });
      if (changed.count !== 1) return res.status(404).json({ success: false, code: 404, message: 'Không tìm thấy mẫu trả lời', data: null, trace_id: traceId });
      const item = await this.prisma.creatorQaReplyTemplate.findUnique({ where: { id: req.params.templateId } });
      if (!item) return res.status(404).json({ success: false, code: 404, message: 'Không tìm thấy mẫu trả lời', data: null, trace_id: traceId });
      const data: CreatorQaReplyTemplateDto = { ...item, createdAt: item.createdAt.toISOString(), updatedAt: item.updatedAt.toISOString() };
      return res.status(200).json({ success: true, code: 200, message: 'Đã cập nhật mẫu trả lời.', data, trace_id: traceId });
    } catch {
      return res.status(503).json({ success: false, code: 503, message: 'Chưa thể cập nhật mẫu trả lời; hãy thử lại', data: null, trace_id: traceId });
    }
  }

  @Delete('api/creator/qa-templates/:templateId')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async deleteCreatorQaTemplate(@Req() req: Request) {
    const res = createResponseAdapter(req);
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const userId = req.user?.userId || '';
    const userRole = String(req.user?.userRole || req.headers['x-user-role'] || '').toUpperCase();
    if (userRole !== 'CREATOR') return res.status(403).json({ success: false, code: 403, message: 'Chỉ Creator được quản lý mẫu trả lời', data: null, trace_id: traceId });
    try {
      const deleted = await this.prisma.creatorQaReplyTemplate.deleteMany({ where: { id: req.params.templateId, creatorId: userId } });
      if (deleted.count !== 1) return res.status(404).json({ success: false, code: 404, message: 'Không tìm thấy mẫu trả lời', data: null, trace_id: traceId });
      return res.status(200).json({ success: true, code: 200, message: 'Đã xóa mẫu trả lời.', data: { id: req.params.templateId, deleted: true }, trace_id: traceId });
    } catch {
      return res.status(503).json({ success: false, code: 503, message: 'Chưa thể xóa mẫu trả lời; hãy thử lại', data: null, trace_id: traceId });
    }
  }

  @Get('api/certificates')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async getMyCertificates(@Req() req: Request) {
    const res = createResponseAdapter(req);
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const userId = req.user?.userId || '';

    try {
      try {
        await this.ensureCompletedCreatorPathCertificatesForUser(userId, traceId);
      } catch {
        // Path certificate backfill must not make existing Course certificates unavailable.
        logger.warn({ event: 'creator_path_certificate.backfill_failed', traceId }, 'Creator Path certificate backfill failed');
      }
      const certificates = await this.prisma.certificate.findMany({
        where: { userId },
        orderBy: { issuedAt: 'desc' },
      });

      // Lay course info cho tung chung chi (parallel, best-effort)
      const courseDetails: Record<string, any> = {};
      await Promise.allSettled(
        certificates.map(async (certificate) => {
          if (certificate.certificateType !== 'COURSE' || !certificate.courseId) return;
          const course = await getCourseById(certificate.courseId);
          if (course) courseDetails[certificate.courseId] = course;
        }),
      );

      const result = certificates.map((certificate) => {
        const isCreatorPath = certificate.certificateType === 'CREATOR_PATH';
        return {
          ...certificate,
          course: isCreatorPath
            ? {
              id: certificate.creatorPathId || certificate.id,
              title: certificate.courseTitle || 'Lộ trình Creator hoàn thành',
              ...(certificate.creatorPathSlug ? { slug: certificate.creatorPathSlug } : {}),
            }
            : courseDetails[certificate.courseId || ''] || {
              id: certificate.courseId || certificate.id,
              title: certificate.courseTitle || 'Khóa học hoàn thành',
            },
        };
      });

      const response: ApiResponse<typeof result> = {
        success: true, code: 200, message: 'Danh sách chứng chỉ', data: result, trace_id: traceId,
      };
      return res.status(200).json(response);
    } catch {
      logger.error({ event: 'learning.certificate_list.failed', traceId }, 'Certificate list request failed');
      const response: ApiResponse<null> = {
        success: false, code: 500, message: 'Lỗi hệ thống', data: null, trace_id: traceId,
      };
      return res.status(500).json(response);
    }
  }

  @Get('api/certificates/:certificateNumber')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async getCertificateByNumber(@Req() req: Request) {
    const res = createResponseAdapter(req);
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const userId = req.user?.userId || '';
    const { certificateNumber } = req.params;

    try {
      const cert = await this.prisma.certificate.findFirst({
        where: { certificateNumber },
      });

      if (!cert) {
        const response: ApiResponse<null> = {
          success: false, code: 404, message: 'Không tìm thấy chứng chỉ', data: null, trace_id: traceId,
        };
        return res.status(404).json(response);
      }

      if (cert.userId !== userId) {
        const response: ApiResponse<null> = {
          success: false, code: 403, message: 'Forbidden', data: null, trace_id: traceId,
        };
        return res.status(403).json(response);
      }

      const course = cert.certificateType === 'COURSE' && cert.courseId
        ? await getCourseById(cert.courseId)
        : cert.certificateType === 'CREATOR_PATH'
          ? {
            id: cert.creatorPathId || cert.id,
            title: cert.courseTitle || 'Lộ trình Creator hoàn thành',
            slug: cert.creatorPathSlug || undefined,
          }
          : null;

      const response: ApiResponse<typeof cert & { course: typeof course }> = {
        success: true, code: 200, message: 'OK', data: { ...cert, course }, trace_id: traceId,
      };
      return res.status(200).json(response);
    } catch {
      logger.error({ event: 'learning.certificate_detail.failed', traceId }, 'Certificate detail request failed');
      const response: ApiResponse<null> = {
        success: false, code: 500, message: 'Lỗi hệ thống', data: null, trace_id: traceId,
      };
      return res.status(500).json(response);
    }
  }

  // ─── Internal APIs ─────────────────────────────────────────────────────────

  @Get('public/certificates/:certificateNumber/verify')
  async verifyCertificate(@Req() req: Request) {
    const res = createResponseAdapter(req);
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const { certificateNumber } = req.params;
    try {
      const certificate = await this.prisma.certificate.findUnique({
        where: { certificateNumber },
        select: {
          certificateNumber: true,
          certificateType: true,
          status: true,
          recipientName: true,
          courseId: true,
          courseVersionId: true,
          courseTitle: true,
          creatorPathRevision: true,
          issuedAt: true,
          completedAt: true,
          revokedAt: true,
        },
      });
      if (!certificate) {
        return res.status(404).json({ success: false, code: 404, message: 'Certificate not found', data: null, trace_id: traceId });
      }
      return res.status(200).json({
        success: true,
        code: 200,
        message: 'Certificate verification result',
        data: { ...certificate, recipientName: maskPublicName(certificate.recipientName), valid: certificate.status === 'ISSUED' },
        trace_id: traceId,
      });
    } catch {
      logger.error({ event: 'learning.certificate_verification.failed', traceId }, 'Certificate verification failed');
      return res.status(500).json({ success: false, code: 500, message: 'Internal Server Error', data: null, trace_id: traceId });
    }
  }

  @Post('internal/certificates/:certificateNumber/revoke')
  @UseGuards(InternalGuard)
  @InternalScopes('learning:certificate:revoke')
  async revokeCertificate(@Req() req: Request) {
    const res = createResponseAdapter(req);
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const { certificateNumber } = req.params;
    const reason = String((req.body as { reason?: unknown } | undefined)?.reason || '').trim();
    if (reason.length < 3) {
      return res.status(400).json({ success: false, code: 400, message: 'A revoke reason is required', data: null, trace_id: traceId });
    }
    const existing = await this.prisma.certificate.findUnique({ where: { certificateNumber } });
    if (!existing) return res.status(404).json({ success: false, code: 404, message: 'Certificate not found', data: null, trace_id: traceId });
    if (existing.status === 'REVOKED') {
      return res.status(200).json({ success: true, code: 200, message: 'Certificate already revoked', data: existing, trace_id: traceId });
    }
    const certificate = await this.prisma.certificate.update({
      where: { certificateNumber },
      data: { status: 'REVOKED', revokedAt: new Date(), revokeReason: reason },
    });
    return res.status(200).json({ success: true, code: 200, message: 'Certificate revoked', data: certificate, trace_id: traceId });
  }

  @Get('internal/enrollment/check')
  @UseGuards(InternalGuard)
  @InternalScopes('learning:enrollment:check')
  async internalCheckEnrollment(@Req() req: Request) {
    const res = createResponseAdapter(req);
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const { userId, courseId } = req.query;
    const requestedVersionId = typeof req.query.courseVersionId === 'string' ? req.query.courseVersionId : undefined;
    if (!userId || !courseId) {
      return res.status(400).json({ success: false, code: 400, message: 'Missing userId or courseId', data: null, trace_id: traceId });
    }

    try {
      const enrollment = await this.prisma.enrollment.findUnique({
        where: { userId_courseId: { userId: userId as string, courseId: courseId as string } },
        select: { id: true, courseVersionId: true, revokedAt: true },
      });
      const active = Boolean(enrollment && !enrollment.revokedAt);
      const versionMatches = !requestedVersionId || enrollment?.courseVersionId === requestedVersionId;
      const reason = !enrollment ? 'NOT_ENROLLED' : enrollment.revokedAt ? 'REVOKED' : !versionMatches ? 'COURSE_VERSION_MISMATCH' : 'ACTIVE';

      return res.status(200).json({ success: true, code: 200, message: 'Enrollment status fetched', data: { enrolled: active && versionMatches, courseVersionId: enrollment?.courseVersionId ?? null, reason }, trace_id: traceId });
    } catch (err) {
      return res.status(500).json({ success: false, code: 500, message: 'Internal error', data: null, trace_id: traceId });
    }
  }

  @Post('internal/creator-paths/:pathId/grants')
  @UseGuards(InternalGuard)
  @InternalScopes('learning:creator-path:grant')
  async grantCreatorPathEntitlements(@Req() req: Request) {
    const res = createResponseAdapter(req);
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const { pathId } = req.params;
    const body = isRecord(req.body) ? req.body : {};
    const requestKey = typeof body.requestKey === 'string' ? body.requestKey.trim() : '';
    const userId = typeof body.userId === 'string' ? body.userId.trim() : '';
    const pathRevision = body.pathRevision;
    const pathFingerprint = typeof body.pathFingerprint === 'string' ? body.pathFingerprint.trim() : '';
    const sourceOrderId = body.sourceOrderId === null || body.sourceOrderId === undefined
      ? null
      : typeof body.sourceOrderId === 'string' ? body.sourceOrderId.trim() : '';
    const rawEntries = body.entries;
    const learningMode = body.learningMode === undefined ? 'FREE' : body.learningMode;
    const contentOrder = body.contentOrder === undefined && Array.isArray(rawEntries)
      ? rawEntries.flatMap((entry) => isRecord(entry) && typeof entry.contentId === 'string' ? [entry.contentId] : [])
      : body.contentOrder;
    if (!isUuid(pathId) || !requestKey || requestKey.length > 160 || !userId || userId.length > 160
      || !Number.isInteger(pathRevision) || Number(pathRevision) < 0 || !pathFingerprint || pathFingerprint.length > 128
      || sourceOrderId === '' || (sourceOrderId && (sourceOrderId.length > 160 || sourceOrderId !== requestKey))
      || (learningMode !== 'FREE' && learningMode !== 'SEQUENTIAL')
      || !Array.isArray(contentOrder) || contentOrder.length < 1 || contentOrder.length > 200
      || contentOrder.some((id) => typeof id !== 'string' || !isUuid(id))
      || !Array.isArray(rawEntries) || rawEntries.length < 1 || rawEntries.length > 200) {
      return res.status(400).json({ success: false, code: 400, message: 'A path revision, fingerprint, request key, user, and Content manifest are required', data: null, trace_id: traceId });
    }

    const entries: CreatorPathGrantEntry[] = [];
    const lineIds = new Set<string>();
    const contentIds = new Set<string>();
    for (const value of rawEntries) {
      if (!isRecord(value) || typeof value.lineId !== 'string' || !value.lineId.trim() || value.lineId.length > 160
        || typeof value.contentId !== 'string' || !isUuid(value.contentId)
        || typeof value.courseVersionId !== 'string' || !isUuid(value.courseVersionId)) {
        return res.status(400).json({ success: false, code: 400, message: 'Each manifest line must identify a Content and CourseVersion', data: null, trace_id: traceId });
      }
      if (lineIds.has(value.lineId) || contentIds.has(value.contentId)) {
        return res.status(400).json({ success: false, code: 400, message: 'A Content may appear only once in a path manifest', data: null, trace_id: traceId });
      }
      lineIds.add(value.lineId);
      contentIds.add(value.contentId);
      entries.push({ lineId: value.lineId.trim(), contentId: value.contentId, courseVersionId: value.courseVersionId });
    }

    const normalized: CreatorPathGrantRequest = {
      requestKey, requestHash: '', userId, pathId, pathRevision: Number(pathRevision), pathFingerprint,
      sourceOrderId, learningMode, contentOrder: contentOrder as string[], manifest: { entries: [] },
    };
    const requestPayload = { ...normalized, requestHash: undefined };
    normalized.requestHash = hashEvidence({ ...requestPayload, entries });
    try {
      const result = await this.applyCreatorPathGrant(normalized, entries);
      return res.status(result.status).json({ success: result.status < 400, code: result.status, message: result.message, data: result.data, trace_id: traceId });
    } catch (error) {
      logger.error({ err: error, pathId, traceId }, 'Creator Path entitlement grant failed');
      return res.status(503).json({ success: false, code: 503, message: 'Creator Path entitlement grant could not be confirmed; retry with the same request key', data: null, trace_id: traceId });
    }
  }

  @Post('api/creator-paths/:pathId/register')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async registerFreeCreatorPath(@Req() req: Request) {
    const res = createResponseAdapter(req);
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const userId = req.user?.userId || '';
    const { pathId } = req.params;
    const body = isRecord(req.body) ? req.body : {};
    const requestKey = typeof body.requestKey === 'string' ? body.requestKey.trim() : '';
    if (!userId || !isUuid(pathId) || !isUuid(requestKey)) {
      return res.status(400).json({ success: false, code: 400, message: 'A Creator Path and UUID request key are required', data: null, trace_id: traceId });
    }

    try {
      const pathManifest = await getCreatorPathPurchaseManifest(pathId, { throwOnUnavailable: true });
      if (!pathManifest) return res.status(404).json({ success: false, code: 404, message: 'Creator Path not found', data: null, trace_id: traceId });
      if (pathManifest.contents.some((content) => !content.available || !content.courseVersionId || content.priceVnd === null)) {
        return res.status(409).json({ success: false, code: 409, message: 'A Content in this path is not currently available for registration', data: null, trace_id: traceId });
      }

      const contentIds = pathManifest.contents.map((content) => content.contentId);
      const activeEnrollments = await this.prisma.enrollment.findMany({
        where: { userId, courseId: { in: contentIds }, revokedAt: null },
        select: { courseId: true },
      });
      const owned = new Set(activeEnrollments.map((enrollment) => enrollment.courseId));
      const paidNotOwned = pathManifest.contents.filter((content) => !owned.has(content.contentId) && (content.priceVnd ?? 0) > 0);
      if (paidNotOwned.length > 0) {
        return res.status(402).json({
          success: false, code: 402, message: 'This path has paid Content that is not yet owned',
          data: { paidContentIds: paidNotOwned.map((content) => content.contentId) }, trace_id: traceId,
        });
      }

      const entries = pathManifest.contents.map((content) => ({
        lineId: content.contentId, contentId: content.contentId, courseVersionId: content.courseVersionId!,
      }));
      const normalized: CreatorPathGrantRequest = {
        requestKey, requestHash: '', userId, pathId,
        pathRevision: pathManifest.pathRevision, pathFingerprint: pathManifest.pathFingerprint,
        sourceOrderId: null, learningMode: pathManifest.learningMode ?? 'FREE',
        contentOrder: pathManifest.contentOrder ?? pathManifest.contents.map((content) => content.contentId),
        pathTitle: pathManifest.title, pathSlug: pathManifest.pathSlug, manifest: { entries: [] },
      };
      normalized.requestHash = hashEvidence({ ...normalized, requestHash: undefined, entries });
      const result = await this.applyCreatorPathGrant(normalized, entries);
      return res.status(result.status).json({ success: result.status < 400, code: result.status, message: result.message, data: result.data, trace_id: traceId });
    } catch (error) {
      logger.warn({ errorCode: 'CREATOR_PATH_REGISTRATION_FAILED', pathId, userId, traceId }, 'Creator Path free registration failed');
      const status = error instanceof ServiceUnavailableException ? 503 : 409;
      return res.status(status).json({ success: false, code: status, message: 'Creator Path registration could not be confirmed; retry with the same request key', data: null, trace_id: traceId });
    }
  }

  @Get('api/creator-paths/my/manifests')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async getMyCreatorPathManifests(@Req() req: Request) {
    const res = createResponseAdapter(req);
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const userId = req.user?.userId || '';
    if (!userId) {
      return res.status(401).json({ success: false, code: 401, message: 'Vui lòng đăng nhập để xem lộ trình đã mở khóa.', data: null, trace_id: traceId });
    }

    const registrations = await this.prisma.creatorPathEnrollmentManifest.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      select: { id: true, pathId: true, pathRevision: true, pathFingerprint: true, sourceOrderId: true, manifest: true, createdAt: true },
    });
    const latestByRevision = new Map<string, (typeof registrations)[number]>();
    for (const registration of registrations) {
      const key = `${registration.pathId}:${registration.pathRevision}`;
      if (!latestByRevision.has(key)) latestByRevision.set(key, registration);
    }

    const uniqueRegistrations = [...latestByRevision.values()];
    const data: Array<Record<string, unknown>> = [];
    for (let index = 0; index < uniqueRegistrations.length; index += 8) {
      const states = await Promise.all(uniqueRegistrations.slice(index, index + 8).map((registration) =>
        this.creatorPathLearningState(userId, registration.pathId, registration.pathRevision),
      ));
      const titledStates = await Promise.all(states.map(async (state) => {
        if (!state || state.entitledContentIds.length === 0) return null;
        const savedTitle = typeof state.snapshot.pathTitle === 'string' ? state.snapshot.pathTitle : undefined;
        const savedSlug = typeof state.snapshot.pathSlug === 'string' ? state.snapshot.pathSlug : undefined;
        const catalog = savedTitle && savedSlug ? null : await getCreatorPathPurchaseManifest(state.registration.pathId);
        return { state, pathTitle: savedTitle ?? catalog?.title, pathSlug: savedSlug ?? catalog?.pathSlug };
      }));
      for (const titledState of titledStates) {
        if (!titledState) continue;
        const { state, pathTitle, pathSlug } = titledState;
        data.push({
          ...state.registration,
          ...(pathTitle ? { pathTitle } : {}),
          ...(pathSlug ? { pathSlug } : {}),
          learningMode: state.learningMode,
          contentOrder: state.contentOrder,
          completedContentIds: state.completedContentIds,
          unlockedContentIds: state.unlockedContentIds,
          entitledContentIds: state.entitledContentIds,
        });
      }
    }

    return res.status(200).json({
      success: true, code: 200, message: 'Đã tải lộ trình đã mở khóa.', data, trace_id: traceId,
    });
  }

  @Get('api/creator-paths/:pathId/manifest')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async getLearnerCreatorPathManifest(@Req() req: Request) {
    const res = createResponseAdapter(req);
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const userId = req.user?.userId || '';
    const { pathId } = req.params;
    const rawPathRevision = req.query.pathRevision;
    const pathRevision = rawPathRevision === undefined
      ? undefined
      : typeof rawPathRevision === 'string' && /^\d{1,10}$/.test(rawPathRevision) ? Number(rawPathRevision) : Number.NaN;
    if (!userId || !isUuid(pathId)) {
      return res.status(400).json({ success: false, code: 400, message: 'A Creator Path is required', data: null, trace_id: traceId });
    }
    if (pathRevision !== undefined && (!Number.isSafeInteger(pathRevision) || pathRevision < 0)) {
      return res.status(400).json({ success: false, code: 400, message: 'Creator Path revision is invalid', data: null, trace_id: traceId });
    }
    const state = await this.creatorPathLearningState(userId, pathId, pathRevision);
    if (!state) return res.status(404).json({ success: false, code: 404, message: 'No registration or purchase manifest exists for this path', data: null, trace_id: traceId });
    const { learningMode, contentOrder, completedContentIds, unlockedContentIds, entitledContentIds } = state;
    return res.status(200).json({
      success: true, code: 200, message: 'Creator Path learning manifest loaded',
      data: { ...state.registration, learningMode, contentOrder, completedContentIds, unlockedContentIds, entitledContentIds }, trace_id: traceId,
    });
  }

  @Get('internal/courses/:courseId/completion')
  @UseGuards(InternalGuard)
  @InternalScopes('learning:completion:read')
  async internalGetCourseCompletion(@Req() req: Request) {
    const res = createResponseAdapter(req);
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const { courseId } = req.params;
    const { userId } = req.query;

    if (!userId || !courseId) {
      return res.status(400).json({ success: false, code: 400, message: 'Missing userId or courseId', data: null, trace_id: traceId });
    }

    try {
      const enrollment = await this.prisma.enrollment.findUnique({
        where: { userId_courseId: { userId: userId as string, courseId } },
        select: { id: true, courseVersionId: true, revokedAt: true },
      });

      if (!enrollment) {
        return res.status(200).json({
          success: true, code: 200, message: 'Completion status fetched',
          data: {
            enrolled: false,
            totalLessons: 0,
            completedLessons: 0,
            progressPercent: 0,
            completed: false,
          },
          trace_id: traceId,
        });
      }

      const [latestDecision, completedLessons, version] = await Promise.all([
        this.prisma.completionDecision.findFirst({
          where: { enrollmentId: enrollment.id, courseVersionId: enrollment.courseVersionId ?? undefined },
          orderBy: { evaluatedAt: 'desc' },
        }),
        this.prisma.lessonCompletionEvidence.findMany({
          where: { enrollmentId: enrollment.id },
          select: { lessonVersionId: true, stableLessonKey: true },
        }),
        enrollment.courseVersionId ? getCourseVersionById(enrollment.courseVersionId) : null,
      ]);
      const totalLessons = version?.completionPolicy.requiredLessonKeys.length ?? 0;
      const versionLessonIds = new Set(version?.sections.flatMap((section) => section.lessons).map((lesson) => lesson.id) ?? []);
      const requiredLessonKeys = new Set(version?.completionPolicy.requiredLessonKeys ?? []);
      const completedRequiredLessons = new Set(
        completedLessons
          .filter((evidence) => versionLessonIds.has(evidence.lessonVersionId) && requiredLessonKeys.has(evidence.stableLessonKey))
          .map((evidence) => evidence.stableLessonKey),
      ).size;
      const progressPercent = totalLessons > 0 ? Math.min(100, Math.round((completedRequiredLessons / totalLessons) * 100)) : 0;

      return res.status(200).json({
        success: true, code: 200, message: 'Completion status fetched',
        data: {
          enrolled: !enrollment.revokedAt,
          accessStatus: enrollment.revokedAt ? 'REVOKED' : 'ACTIVE',
          totalLessons,
          completedLessons: completedRequiredLessons,
          progressPercent,
          completed: Boolean(!enrollment.revokedAt && enrollment.courseVersionId && latestDecision?.outcome === 'COMPLETED'),
          decision: latestDecision,
        },
        trace_id: traceId,
      });
    } catch (err) {
      return res.status(500).json({ success: false, code: 500, message: 'Internal error', data: null, trace_id: traceId });
    }
  }

  @Get('internal/lessons/:lessonId/completion')
  @UseGuards(InternalGuard)
  @InternalScopes('learning:completion:read')
  async internalCheckLessonCompletion(@Req() req: Request) {
    const res = createResponseAdapter(req);
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const { lessonId } = req.params;
    const { userId } = req.query;

    if (!userId || !lessonId) {
      return res.status(400).json({ success: false, code: 400, message: 'Missing userId or lessonId', data: null, trace_id: traceId });
    }

    try {
      const evidence = await this.prisma.lessonCompletionEvidence.findFirst({
        where: {
          enrollment: { userId: userId as string },
          OR: [
            { lessonVersionId: lessonId },
            { stableLessonKey: `lesson:${lessonId}` },
          ],
        },
        select: { id: true },
      });

      return res.status(200).json({
        success: true, code: 200, message: 'Lesson completion status fetched',
        data: { isCompleted: Boolean(evidence) },
        trace_id: traceId,
      });
    } catch (err) {
      return res.status(500).json({ success: false, code: 500, message: 'Internal error', data: null, trace_id: traceId });
    }
  }

  // ─── 3 Bounded Support Casework APIs (P3-11) ────────────────────────────────

  /**
   * 1. Support Case 1: Reconcile Enrollment (paid-no-access)
   */
  @Get('api/admin/support/evidence')
  @UseGuards(AdminGuard, ActiveAccountGuard)
  async getAdminSupportEvidence(@Req() req: Request) {
    const res = createResponseAdapter(req);
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const userId = typeof req.query.userId === 'string' ? req.query.userId : '';
    const courseId = typeof req.query.courseId === 'string' ? req.query.courseId : '';
    if (!userId || !courseId) {
      return res.status(400).json({ success: false, code: 400, message: 'userId and courseId are required', data: null, trace_id: traceId });
    }

    const enrollment = await this.prisma.enrollment.findUnique({
      where: { userId_courseId: { userId, courseId } },
      select: {
        id: true, userId: true, courseId: true, courseVersionId: true, orderId: true, enrolledAt: true,
        revokedAt: true, revocationReason: true,
      },
    });
    if (!enrollment) {
      const snapshotHash = hashEvidence({ userId, courseId, enrollment: null });
      return res.status(200).json({
        success: true, code: 200, message: 'No enrollment evidence found',
        data: { enrollment: null, lessonEvidence: [], completionDecisions: [], certificates: [], attempts: [], supportActions: [], timeline: [], snapshotHash },
        trace_id: traceId,
      });
    }

    const [lessonEvidence, completionDecisions, certificates, attempts] = await Promise.all([
      this.prisma.lessonCompletionEvidence.findMany({
        where: { enrollmentId: enrollment.id },
        select: { id: true, lessonVersionId: true, stableLessonKey: true, ruleType: true, evidenceHash: true, completedAt: true },
        orderBy: { completedAt: 'asc' },
      }),
      this.prisma.completionDecision.findMany({
        where: { enrollmentId: enrollment.id },
        select: { id: true, courseVersionId: true, outcome: true, decisionFingerprint: true, missingRequirements: true, evaluatedAt: true },
        orderBy: { evaluatedAt: 'asc' },
      }),
      this.prisma.certificate.findMany({
        where: { enrollmentId: enrollment.id },
        select: { id: true, certificateNumber: true, status: true, completionDecisionId: true, issuedAt: true, revokedAt: true, revokeReason: true },
        orderBy: { issuedAt: 'asc' },
      }),
      this.prisma.assessmentAttempt.findMany({
        where: { enrollmentId: enrollment.id },
        select: {
          id: true, assessmentVersionId: true, attemptNumber: true, status: true, percentage: true, isPassed: true, startedAt: true, submittedAt: true,
          gradingDecisions: { select: { id: true, percentage: true, isPassed: true, gradedBy: true, supersedesDecisionId: true, gradedAt: true }, orderBy: { gradedAt: 'asc' } },
        },
        orderBy: { startedAt: 'asc' },
      }),
    ]);
    const supportActions = await this.prisma.supportActionAudit.findMany({
      where: {
        OR: [
          { resourceId: { in: [enrollment.id, ...attempts.map((attempt) => attempt.id)] } },
          { AND: [{ request: { path: ['userId'], equals: userId } }, { request: { path: ['courseId'], equals: courseId } }] },
        ],
      },
      select: { id: true, actorId: true, action: true, resourceType: true, resourceId: true, reason: true, idempotencyKey: true, result: true, traceId: true, createdAt: true },
      orderBy: { createdAt: 'asc' },
      take: 100,
    });

    const timeline = [
      { type: 'ENROLLMENT_CREATED', occurredAt: enrollment.enrolledAt, resourceId: enrollment.id, summary: `Pinned ${enrollment.courseVersionId || 'UNPINNED'}` },
      ...lessonEvidence.map((item) => ({ type: 'LESSON_EVIDENCE', occurredAt: item.completedAt, resourceId: item.id, summary: item.stableLessonKey })),
      ...attempts.flatMap((attempt) => [
        { type: 'ASSESSMENT_STARTED', occurredAt: attempt.startedAt, resourceId: attempt.id, summary: `Attempt ${attempt.attemptNumber}` },
        ...attempt.gradingDecisions.map((decision) => ({ type: 'ASSESSMENT_GRADED', occurredAt: decision.gradedAt, resourceId: decision.id, summary: `${decision.percentage}% · ${decision.isPassed ? 'PASS' : 'FAIL'}` })),
      ]),
      ...completionDecisions.map((item) => ({ type: 'COMPLETION_DECIDED', occurredAt: item.evaluatedAt, resourceId: item.id, summary: item.outcome })),
      ...certificates.map((item) => ({ type: 'CERTIFICATE_ISSUED', occurredAt: item.issuedAt, resourceId: item.id, summary: `${item.certificateNumber} · ${item.status}` })),
      ...supportActions.map((item) => ({ type: 'SUPPORT_ACTION', occurredAt: item.createdAt, resourceId: item.id, summary: item.action })),
    ].sort((left, right) => left.occurredAt.getTime() - right.occurredAt.getTime());
    const snapshotHash = hashEvidence({
      userId,
      courseId,
      enrollment,
      lessonEvidence,
      completionDecisions,
      certificates,
      attempts: attempts.map((attempt) => ({ id: attempt.id, status: attempt.status, submittedAt: attempt.submittedAt })),
    });

    return res.status(200).json({
      success: true, code: 200, message: 'Support evidence loaded',
      data: { enrollment, lessonEvidence, completionDecisions, certificates, attempts, supportActions, timeline, snapshotHash },
      trace_id: traceId,
    });
  }

  private async rejectIfSupportTicketClosed(body: unknown, traceId: string, res: ReturnType<typeof createResponseAdapter>): Promise<boolean> {
    const ticketId = body && typeof body === 'object' && typeof (body as { ticketId?: unknown }).ticketId === 'string'
      ? (body as { ticketId: string }).ticketId.trim()
      : '';
    if (!ticketId) return false;
    const status = await readSupportTicketStatus({ caller: 'learning-service', ticketId, traceId });
    if (status.unavailable) {
      res.status(503).json({
        success: false, code: 503, message: 'Chưa thể xác minh trạng thái yêu cầu hỗ trợ. Vui lòng thử lại.',
        data: null, trace_id: traceId,
      });
      return true;
    }
    if (status.found && status.status === 'CLOSED') {
      res.status(409).json({
        success: false, code: 409, message: 'Yêu cầu hỗ trợ đã đóng ở chế độ chỉ đọc nên không thể thực hiện khôi phục qua hồ sơ này.',
        data: null, trace_id: traceId,
      });
      return true;
    }
    return false;
  }

  @Post('api/admin/support/reconcile-enrollment')
  @UseGuards(AdminGuard, ActiveAccountGuard)
  async adminReconcileEnrollment(@Req() req: Request) {
    const res = createResponseAdapter(req);
    const traceId = (req.headers['x-trace-id'] as string) || '';
    if (await this.rejectIfSupportTicketClosed(req.body, traceId, res)) return;
    const actorId = (req as Request & { userId?: string }).userId || '';
    req.body = { ...((req.body as Record<string, unknown>) || {}), actorId };
    return this.internalReconcileEnrollment(req);
  }

  /**
   * Restores an existing entitlement only when its exact revocation, pinned
   * version, and original free/payment evidence still match the support case.
   */
  @Post('api/admin/support/restore-enrollment')
  @UseGuards(AdminGuard, ActiveAccountGuard)
  async adminRestoreEnrollment(@Req() req: Request) {
    const res = createResponseAdapter(req);
    const traceId = (req.headers['x-trace-id'] as string) || '';
    if (await this.rejectIfSupportTicketClosed(req.body, traceId, res)) return;
    const actorId = (req as Request & { userId?: string }).userId || req.user?.userId || '';
    const body = (req.body ?? {}) as Partial<RestoreEnrollmentRequest>;
    const { userId, courseId, courseVersionId, expectedRevokedAt, reason, idempotencyKey } = body;

    if (
      typeof userId !== 'string' || !userId.trim()
      || typeof courseId !== 'string' || !courseId.trim()
      || typeof courseVersionId !== 'string' || !courseVersionId.trim()
      || typeof expectedRevokedAt !== 'string' || !isIsoDateTime(expectedRevokedAt)
      || typeof reason !== 'string' || reason.trim().length < 5 || reason.length > 1000
      || typeof idempotencyKey !== 'string' || !isUuid(idempotencyKey)
      || !actorId
    ) {
      return res.status(400).json({
        success: false,
        code: 400,
        message: 'userId, courseId, courseVersionId, expectedRevokedAt, reason and UUID idempotencyKey are required',
        data: null,
        trace_id: traceId,
      });
    }

    const request: RestoreEnrollmentRequest = {
      userId,
      courseId,
      courseVersionId,
      expectedRevokedAt,
      reason,
      idempotencyKey,
    };
    const expectedRevocationDate = new Date(expectedRevokedAt);

    const replayOrConflict = (audit: unknown) => matchesRestoreEnrollmentAudit(audit, actorId, request)
      ? res.status(200).json({
          success: true, code: 200, message: 'Enrollment restoration already applied',
          data: audit.result, trace_id: traceId,
        })
      : res.status(409).json({
          success: false, code: 409, message: 'Idempotency key was used for a different support request',
          data: null, trace_id: traceId,
        });

    try {
      const priorAudit = await this.prisma.supportActionAudit.findUnique({ where: { idempotencyKey } });
      if (priorAudit) return replayOrConflict(priorAudit);

      const current = await this.prisma.enrollment.findUnique({
        where: { userId_courseId: { userId, courseId } },
        select: {
          id: true, userId: true, courseId: true, courseVersionId: true, orderId: true,
          enrolledAt: true, revokedAt: true, revocationReason: true,
        },
      });
      if (!current) {
        return res.status(404).json({ success: false, code: 404, message: 'Enrollment not found', data: null, trace_id: traceId });
      }
      if (
        current.courseVersionId !== courseVersionId
        || !current.revokedAt
        || current.revokedAt.getTime() !== expectedRevocationDate.getTime()
      ) {
        return res.status(409).json({
          success: false, code: 409, message: 'Enrollment version or revocation changed; reload the support case',
          data: null, trace_id: traceId,
        });
      }

      let version;
      try {
        version = await getCourseVersionById(courseVersionId, { throwOnUnavailable: true });
      } catch {
        return res.status(503).json({
          success: false, code: 503, message: 'Course version evidence unavailable', data: null, trace_id: traceId,
        });
      }
      if (!version || version.id !== courseVersionId || version.courseId !== courseId || !['PUBLISHED', 'RETIRED'].includes(version.status)) {
        return res.status(409).json({
          success: false, code: 409, message: 'Course version precondition failed', data: null, trace_id: traceId,
        });
      }
      const courseVersionPrice = (version as unknown as { price?: unknown }).price;
      if (typeof courseVersionPrice !== 'number' || !Number.isFinite(courseVersionPrice)) {
        return res.status(503).json({
          success: false, code: 503, message: 'Course version price evidence unavailable', data: null, trace_id: traceId,
        });
      }

      let evidence: RestoreEnrollmentEvidence;
      if (!current.orderId) {
        return res.status(409).json({
          success: false, code: 409, message: 'This access is managed by a Creator Path grant; restore it from its entitlement source', data: null, trace_id: traceId,
        });
      }
      if (current.orderId.startsWith('FREE-')) {
        if (courseVersionPrice !== 0) {
          return res.status(409).json({
            success: false, code: 409, message: 'Free enrollment does not match the pinned version price', data: null, trace_id: traceId,
          });
        }
        evidence = { type: 'FREE_ORDER', orderId: current.orderId, courseVersionPrice };
      } else {
        const paymentEvidence = await getPaymentEntitlementEvidence({
          orderId: current.orderId, userId, courseId, courseVersionId, traceId,
        });
        if (!paymentEvidence.ok) {
          const status = paymentEvidence.status >= 500 ? 503 : 409;
          return res.status(status).json({
            success: false, code: status, message: paymentEvidence.message, data: null, trace_id: traceId,
          });
        }
        const payment = paymentEvidence.data;
        if (
          payment.orderId !== current.orderId
          || payment.userId !== userId
          || payment.courseId !== courseId
          || payment.courseVersionId !== courseVersionId
          || payment.status !== 'COMPLETED'
          || payment.authoritative !== true
          || typeof payment.evidenceHash !== 'string'
          || !payment.evidenceHash
        ) {
          return res.status(409).json({
            success: false, code: 409, message: 'Payment evidence does not match the original enrollment', data: null, trace_id: traceId,
          });
        }
        evidence = { type: 'PAYMENT', ...payment };
      }

      const originalRevocation = {
        revokedAt: current.revokedAt.toISOString(),
        reason: current.revocationReason,
      };
      const result = {
        enrollmentId: current.id,
        userId,
        courseId,
        courseVersionId,
        orderId: current.orderId,
        outcome: 'RESTORED',
        originalRevocation,
        evidence,
      };

      await this.prisma.$transaction(async (tx) => {
        const updated = await tx.enrollment.updateMany({
          where: {
            id: current.id,
            userId,
            courseId,
            courseVersionId,
            revokedAt: expectedRevocationDate,
          },
          data: { revokedAt: null, revocationReason: null },
        });
        if (updated.count !== 1) throw new RestoreEnrollmentConflictError('Enrollment revocation changed');
        await tx.supportActionAudit.create({
          data: {
            actorId,
            action: 'RESTORE_ENROLLMENT',
            resourceType: 'ENROLLMENT',
            resourceId: current.id,
            reason: reason.trim(),
            idempotencyKey,
            traceId,
            request,
            result,
          },
        });
      });

      return res.status(200).json({ success: true, code: 200, message: 'Enrollment access restored', data: result, trace_id: traceId });
    } catch (err) {
      if (err instanceof RestoreEnrollmentConflictError || isPrismaUniqueConflict(err)) {
        try {
          const racedAudit = await this.prisma.supportActionAudit.findUnique({ where: { idempotencyKey } });
          if (racedAudit) return replayOrConflict(racedAudit);
        } catch (auditError) {
          logger.error({ err: auditError, traceId }, 'Support restore enrollment replay check failed');
          return res.status(503).json({
            success: false, code: 503, message: 'Could not verify support command replay', data: null, trace_id: traceId,
          });
        }
        return res.status(409).json({
          success: false, code: 409, message: 'Enrollment changed during restoration; reload the support case',
          data: null, trace_id: traceId,
        });
      }
      logger.error({ err, traceId }, 'Support restore enrollment failed');
      return res.status(500).json({ success: false, code: 500, message: 'Internal Server Error', data: null, trace_id: traceId });
    }
  }

  /**
   * Bounded development/operations command used when an entitlement must be
   * withdrawn. The command is deliberately separate from learner routes:
   * access is revoked by an authenticated Admin, recorded with a reason and
   * made idempotent through SupportActionAudit.
   */
  @Post('api/admin/support/revoke-enrollment')
  @UseGuards(AdminGuard, ActiveAccountGuard)
  async adminRevokeEnrollment(@Req() req: Request) {
    const res = createResponseAdapter(req);
    const traceId = (req.headers['x-trace-id'] as string) || '';
    if (await this.rejectIfSupportTicketClosed(req.body, traceId, res)) return;
    const actorId = (req as Request & { userId?: string }).userId || req.user?.userId || '';
    req.body = { ...((req.body as Record<string, unknown>) || {}), actorId };
    return this.internalRevokeEnrollment(req);
  }

  @Post('api/admin/support/reconcile-completion')
  @UseGuards(AdminGuard, ActiveAccountGuard)
  async adminReconcileCompletion(@Req() req: Request) {
    const res = createResponseAdapter(req);
    const traceId = (req.headers['x-trace-id'] as string) || '';
    if (await this.rejectIfSupportTicketClosed(req.body, traceId, res)) return;
    const actorId = (req as Request & { userId?: string }).userId || '';
    req.body = { ...((req.body as Record<string, unknown>) || {}), actorId };
    return this.internalReconcileCompletion(req);
  }

  @Post('internal/support/reconcile-enrollment')
  @UseGuards(InternalGuard)
  @InternalScopes('learning:enrollment:reconcile')
  async internalReconcileEnrollment(@Req() req: Request) {
    const res = createResponseAdapter(req);
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const { userId, courseId, orderId, courseVersionId, reason, actorId, idempotencyKey, expectedPaymentEvidenceHash } = (req.body ?? {}) as {
      userId?: string;
      courseId?: string;
      orderId?: string;
      courseVersionId?: string;
      reason?: string;
      actorId?: string;
      idempotencyKey?: string;
      expectedPaymentEvidenceHash?: string;
    };

    if (!userId || !courseId || !orderId || !courseVersionId || !actorId || !idempotencyKey || !reason || reason.trim().length < 5) {
      return res.status(400).json({
        success: false,
        code: 400,
        message: 'userId, courseId, orderId, courseVersionId, actorId, idempotencyKey and reason are required',
        data: null,
        trace_id: traceId,
      });
    }

    try {
      const priorAudit = await this.prisma.supportActionAudit.findUnique({ where: { idempotencyKey } });
      if (priorAudit) return res.status(200).json({ success: true, code: 200, message: 'Command already applied', data: priorAudit.result, trace_id: traceId });
      const version = await getCourseVersionById(courseVersionId);
      if (!version || version.courseId !== courseId) {
        return res.status(409).json({ success: false, code: 409, message: 'Course version precondition failed', data: null, trace_id: traceId });
      }
      const paymentEvidence = await getPaymentEntitlementEvidence({ orderId, userId, courseId, courseVersionId, traceId });
      if (!paymentEvidence.ok) {
        const status = paymentEvidence.status >= 500 ? 503 : 409;
        return res.status(status).json({ success: false, code: status, message: paymentEvidence.message, data: null, trace_id: traceId });
      }
      if (expectedPaymentEvidenceHash && expectedPaymentEvidenceHash !== paymentEvidence.data.evidenceHash) {
        return res.status(409).json({ success: false, code: 409, message: 'Payment evidence changed; reload the support case before retrying', data: null, trace_id: traceId });
      }
      const current = await this.prisma.enrollment.findUnique({ where: { userId_courseId: { userId, courseId } } });
      if (current && current.courseVersionId !== courseVersionId) {
        return res.status(409).json({ success: false, code: 409, message: 'Existing enrollment is pinned to a different version', data: null, trace_id: traceId });
      }
      const enrollment = await this.prisma.$transaction(async (tx) => {
        const resolved = current ?? await tx.enrollment.create({ data: { userId, courseId, courseVersionId, orderId } });
        await tx.supportActionAudit.create({
          data: {
            actorId, action: 'RECONCILE_ENROLLMENT', resourceType: 'ENROLLMENT', resourceId: resolved.id,
            reason: reason.trim(), idempotencyKey, traceId,
            request: { userId, courseId, orderId, courseVersionId, expectedPaymentEvidenceHash: expectedPaymentEvidenceHash || null, paymentEvidenceHash: paymentEvidence.data.evidenceHash },
            result: { enrollmentId: resolved.id, courseVersionId: resolved.courseVersionId, outcome: current ? 'ALREADY_RECONCILED' : 'CREATED', paymentEvidenceHash: paymentEvidence.data.evidenceHash },
          },
        });
        return resolved;
      });

      logger.info({ userId, courseId, orderId, traceId }, 'Support: Enrollment reconciled');

      return res.status(200).json({
        success: true,
        code: 200,
        message: 'Enrollment successfully reconciled',
        data: enrollment,
        trace_id: traceId,
      });
    } catch (err) {
      logger.error({ err, userId, courseId, orderId, traceId }, 'Support reconcile enrollment failed');
      return res.status(500).json({
        success: false,
        code: 500,
        message: 'Internal Server Error',
        data: null,
        trace_id: traceId,
      });
    }
  }

  @Post('internal/support/revoke-enrollment')
  @UseGuards(InternalGuard)
  @InternalScopes('learning:enrollment:revoke')
  async internalRevokeEnrollment(@Req() req: Request) {
    const res = createResponseAdapter(req);
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const { userId, courseId, reason, actorId, idempotencyKey } = (req.body ?? {}) as {
      userId?: string;
      courseId?: string;
      reason?: string;
      actorId?: string;
      idempotencyKey?: string;
    };

    if (!userId || !courseId || !actorId || !idempotencyKey || !reason || reason.trim().length < 5) {
      return res.status(400).json({
        success: false,
        code: 400,
        message: 'userId, courseId, actorId, idempotencyKey and reason are required',
        data: null,
        trace_id: traceId,
      });
    }

    try {
      const priorAudit = await this.prisma.supportActionAudit.findUnique({ where: { idempotencyKey } });
      if (priorAudit) {
        return res.status(200).json({ success: true, code: 200, message: 'Command already applied', data: priorAudit.result, trace_id: traceId });
      }

      const current = await this.prisma.enrollment.findUnique({
        where: { userId_courseId: { userId, courseId } },
        select: { id: true, userId: true, courseId: true, courseVersionId: true, revokedAt: true, revocationReason: true },
      });
      if (!current) {
        return res.status(404).json({ success: false, code: 404, message: 'Enrollment not found', data: null, trace_id: traceId });
      }

      const revokedAt = current.revokedAt ?? new Date();
      const result = {
        enrollmentId: current.id,
        userId: current.userId,
        courseId: current.courseId,
        courseVersionId: current.courseVersionId,
        outcome: current.revokedAt ? 'ALREADY_REVOKED' : 'REVOKED',
        revokedAt: revokedAt.toISOString(),
      };

      await this.prisma.$transaction(async (tx) => {
        if (!current.revokedAt) {
          await tx.enrollment.update({
            where: { id: current.id },
            data: { revokedAt, revocationReason: reason.trim() },
          });
          await tx.certificate.updateMany({
            where: { enrollmentId: current.id, status: 'ISSUED' },
            data: { status: 'REVOKED', revokedAt, revokeReason: reason.trim() },
          });
        }
        await tx.supportActionAudit.create({
          data: {
            actorId,
            action: 'REVOKE_ENROLLMENT',
            resourceType: 'ENROLLMENT',
            resourceId: current.id,
            reason: reason.trim(),
            idempotencyKey,
            traceId,
            request: { userId, courseId },
            result,
          },
        });
      });

      logger.info({ userId, courseId, actorId, traceId, outcome: result.outcome }, 'Support: Enrollment access revoked');
      return res.status(200).json({ success: true, code: 200, message: 'Enrollment access revoked', data: result, trace_id: traceId });
    } catch (err) {
      logger.error({ err, userId, courseId, actorId, traceId }, 'Support revoke enrollment failed');
      return res.status(500).json({ success: false, code: 500, message: 'Internal Server Error', data: null, trace_id: traceId });
    }
  }

  /**
   * 2. Support Case 2: Re-evaluate Completion / Issue Certificate (eligible-no-cert)
   */
  @Post('internal/support/reconcile-completion')
  @UseGuards(InternalGuard)
  @InternalScopes('learning:completion:reconcile')
  async internalReconcileCompletion(@Req() req: Request) {
    const res = createResponseAdapter(req);
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const { userId, courseId, reason, actorId, idempotencyKey } = (req.body ?? {}) as {
      userId?: string; courseId?: string; reason?: string; actorId?: string; idempotencyKey?: string;
    };

    if (!userId || !courseId || !actorId || !idempotencyKey || !reason || reason.trim().length < 5) {
      return res.status(400).json({
        success: false,
        code: 400,
        message: 'userId, courseId, actorId, idempotencyKey and reason are required',
        data: null,
        trace_id: traceId,
      });
    }

    try {
      const priorAudit = await this.prisma.supportActionAudit.findUnique({ where: { idempotencyKey } });
      if (priorAudit) return res.status(200).json({ success: true, code: 200, message: 'Command already applied', data: priorAudit.result, trace_id: traceId });
      const enrollment = await this.prisma.enrollment.findUnique({
        where: { userId_courseId: { userId, courseId } },
      });

      if (!enrollment) {
        return res.status(404).json({
          success: false,
          code: 404,
          message: 'Enrollment not found',
          data: null,
          trace_id: traceId,
        });
      }

      const course = await getCourseById(courseId);
      const totalLessons = course?.totalLessons || 0;

      const certResult = await this.issueCertificateIfEligible({
        userId,
        courseId,
        enrollmentId: enrollment.id,
        courseVersionId: enrollment.courseVersionId,
        totalLessons,
      });

      await this.prisma.supportActionAudit.create({
        data: {
          actorId, action: 'RECONCILE_COMPLETION', resourceType: 'ENROLLMENT', resourceId: enrollment.id,
          reason: reason.trim(), idempotencyKey, traceId,
          request: { userId, courseId },
          result: {
            outcome: certResult.decision?.outcome ?? certResult.reason,
            certificateNumber: certResult.certificates[0]?.certificateNumber ?? null,
          },
        },
      });

      logger.info({ userId, courseId, certResult, traceId }, 'Support: Completion re-evaluated');

      return res.status(200).json({
        success: true,
        code: 200,
        message: 'Completion re-evaluated successfully',
        data: certResult,
        trace_id: traceId,
      });
    } catch (err) {
      logger.error({ err, userId, courseId, traceId }, 'Support reconcile completion failed');
      return res.status(500).json({
        success: false,
        code: 500,
        message: 'Internal Server Error',
        data: null,
        trace_id: traceId,
      });
    }
  }

  // ─── Instructor Learner Report & Gradebook (Phase 6) ─────────────────────────

  @Get('api/instructor/courses/:courseId/learners')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async getInstructorCourseLearners(@Req() req: Request) {
    const res = createResponseAdapter(req);
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const userId = req.user?.userId || '';
    const userRole = String(req.user?.userRole || req.headers['x-user-role'] || '').toUpperCase();
    const { courseId } = req.params;

    const reportQuery = normalizeLearnerReportQuery(req.query);
    const { page, pageSize } = reportQuery;
    const skip = (page - 1) * pageSize;
    const hasReportFilters = Boolean(reportQuery.search)
      || reportQuery.status !== 'all'
      || reportQuery.attention !== 'all'
      || reportQuery.inactiveDays !== 14;

    try {
      const course = await getCourseById(courseId);
      if (!course) {
        return res.status(404).json({ success: false, code: 404, message: 'Khóa học không tồn tại', data: null, trace_id: traceId });
      }

      if (userRole !== 'ADMIN' && course.instructorId !== userId) {
        return res.status(403).json({ success: false, code: 403, message: 'Chỉ giảng viên sở hữu khóa học mới có thể xem báo cáo học viên', data: null, trace_id: traceId });
      }

      const [rawTotalLearners, enrollments] = await Promise.all([
        hasReportFilters ? Promise.resolve(0) : this.prisma.enrollment.count({ where: { courseId } }),
        this.prisma.enrollment.findMany({
          where: { courseId },
          orderBy: { enrolledAt: 'desc' },
          ...(hasReportFilters ? {} : { skip, take: pageSize }),
        }),
      ]);

      const enrollmentIds = enrollments.map((e) => e.id);
      const userIds = enrollments.map((e) => e.userId);

      const [usersMap, evidences, completionDecisions, attempts, certificates, lastResumeStates] = await Promise.all([
        getUsersBatch(userIds),
        this.prisma.lessonCompletionEvidence.findMany({
          where: { enrollmentId: { in: enrollmentIds } },
          select: { enrollmentId: true, lessonVersionId: true, stableLessonKey: true, completedAt: true },
        }),
        this.prisma.completionDecision.findMany({
          where: { enrollmentId: { in: enrollmentIds } },
          orderBy: { evaluatedAt: 'desc' },
        }),
        this.prisma.assessmentAttempt.findMany({
          where: { enrollmentId: { in: enrollmentIds } },
          select: { enrollmentId: true, assessmentVersionId: true, percentage: true, isPassed: true, status: true, attemptNumber: true },
          orderBy: { attemptNumber: 'desc' },
        }),
        this.prisma.certificate.findMany({
          where: { enrollmentId: { in: enrollmentIds } },
          select: { enrollmentId: true, certificateNumber: true, status: true, issuedAt: true },
        }),
        this.prisma.lessonResumeState.findMany({
          where: { enrollmentId: { in: enrollmentIds } },
          select: { enrollmentId: true, updatedAt: true },
          orderBy: { updatedAt: 'desc' },
        }),
      ]);

      // Cache version info
      const versionIds = Array.from(new Set(enrollments.map((e) => e.courseVersionId).filter(Boolean))) as string[];
      const versionsMap: Record<string, any> = {};
      await Promise.all(
        versionIds.map(async (vid) => {
          const v = await getCourseVersionById(vid);
          if (v) versionsMap[vid] = v;
        }),
      );

      // Group evidences
      const evidenceMap: Record<string, { keys: Set<string>; lessonVersionIds: Set<string>; lastCompletedAt: Date | null }> = {};
      for (const ev of evidences) {
        if (!evidenceMap[ev.enrollmentId]) {
          evidenceMap[ev.enrollmentId] = { keys: new Set(), lessonVersionIds: new Set(), lastCompletedAt: null };
        }
        evidenceMap[ev.enrollmentId].keys.add(ev.stableLessonKey);
        evidenceMap[ev.enrollmentId].lessonVersionIds.add(ev.lessonVersionId);
        if (!evidenceMap[ev.enrollmentId].lastCompletedAt || ev.completedAt > evidenceMap[ev.enrollmentId].lastCompletedAt!) {
          evidenceMap[ev.enrollmentId].lastCompletedAt = ev.completedAt;
        }
      }

      // Group decisions
      const decisionMap: Record<string, any> = {};
      for (const dec of completionDecisions) {
        if (!decisionMap[dec.enrollmentId]) {
          decisionMap[dec.enrollmentId] = dec;
        }
      }

      // Group attempts
      const attemptsMap: Record<string, any[]> = {};
      for (const att of attempts) {
        if (!attemptsMap[att.enrollmentId]) attemptsMap[att.enrollmentId] = [];
        attemptsMap[att.enrollmentId].push(att);
      }

      // Group certificates
      const certMap: Record<string, any> = {};
      for (const cert of certificates) {
        if (cert.enrollmentId && !certMap[cert.enrollmentId]) {
          certMap[cert.enrollmentId] = cert;
        }
      }

      // Group last activity
      const activityMap: Record<string, Date> = {};
      for (const r of lastResumeStates) {
        if (!activityMap[r.enrollmentId] || r.updatedAt > activityMap[r.enrollmentId]) {
          activityMap[r.enrollmentId] = r.updatedAt;
        }
      }

      const now = new Date();
      const allLearners = enrollments.map((enrollment) => {
        const user = usersMap[enrollment.userId] || { name: 'Học viên', email: 'N/A' };
        const version = enrollment.courseVersionId ? versionsMap[enrollment.courseVersionId] : null;

        const requiredKeys = (version?.completionPolicy?.requiredLessonKeys || []) as string[];
        const totalRequiredLessons = requiredKeys.length || course.totalLessons || 0;

        const evGroup = evidenceMap[enrollment.id];
        const currentVersionLessonIds = version
          ? new Set(version.sections.flatMap((section: { lessons: Array<{ id: string }> }) => section.lessons).map((lesson: { id: string }) => lesson.id))
          : new Set<string>();
        const currentVersionEvidence = version
          ? evidences.filter((ev) => ev.enrollmentId === enrollment.id && currentVersionLessonIds.has(ev.lessonVersionId))
          : [];
        const completedLessons = evGroup && version
          ? requiredKeys.filter((key) => currentVersionEvidence.some((ev) => ev.stableLessonKey === key)).length
          : 0;
        const progressPercent = totalRequiredLessons > 0 ? Math.min(100, Math.round((completedLessons / totalRequiredLessons) * 100)) : 0;

        const candidateDecision = decisionMap[enrollment.id];
        const decision = candidateDecision && (
          !enrollment.courseVersionId || candidateDecision.courseVersionId === enrollment.courseVersionId
        ) ? candidateDecision : undefined;
        const cert = certMap[enrollment.id];
        const userAttempts = attemptsMap[enrollment.id] || [];
        const requiredAssessmentKeys = (version?.completionPolicy?.requiredAssessmentKeys || []) as string[];
        const passedAssessmentCount = userAttempts.filter((a) => a.isPassed && requiredAssessmentKeys.includes(a.assessmentVersionId)).length;

        const lastEvidenceAt = currentVersionEvidence.reduce<Date | null>(
          (latest, evidence) => (!latest || evidence.completedAt > latest ? evidence.completedAt : latest),
          null,
        );
        const lastActivityAt = activityMap[enrollment.id] || lastEvidenceAt || enrollment.enrolledAt;

        const reportRow = {
          enrollmentId: enrollment.id,
          userId: enrollment.userId,
          name: user.name,
          email: user.email,
          revokedAt: enrollment.revokedAt,
          courseVersionId: enrollment.courseVersionId,
          versionNumber: version?.versionNumber ?? null,
          enrolledAt: enrollment.enrolledAt,
          totalRequiredLessons,
          completedLessons,
          progressPercent,
          // Keep gradebook aligned with the canonical completion decision.
          // Full lesson progress alone must not imply a verified completion.
          completionOutcome: enrollment.revokedAt ? 'REVOKED' : decision?.outcome ?? 'IN_PROGRESS',
          passedAssessmentCount,
          requiredAssessmentCount: requiredAssessmentKeys.length,
          certificateNumber: cert?.certificateNumber ?? null,
          certificateStatus: cert?.status ?? null,
          lastActivityAt,
        };
        return {
          ...reportRow,
          status: deriveLearnerReportStatus(reportRow, now, reportQuery.inactiveDays),
          attention: getLearnerAttention(reportRow, now, reportQuery.inactiveDays),
        };
      });

      const filteredLearners = hasReportFilters
        ? allLearners.filter((learner) => matchesLearnerReportFilter(learner, reportQuery, now))
        : allLearners;
      const totalLearners = hasReportFilters ? filteredLearners.length : rawTotalLearners;
      const learners = hasReportFilters ? filteredLearners.slice(skip, skip + pageSize) : filteredLearners;

      return res.status(200).json({
        success: true,
        code: 200,
        message: 'Instructor learner report fetched',
        data: {
          courseId,
          courseTitle: course.title,
          totalLearners,
          page,
          pageSize,
          totalPages: Math.ceil(totalLearners / pageSize),
          filters: {
            search: reportQuery.search,
            status: reportQuery.status,
            attention: reportQuery.attention,
            inactiveDays: reportQuery.inactiveDays,
          },
          learners,
        },
        trace_id: traceId,
      });
    } catch (err) {
      logger.error({ err, courseId, traceId }, 'getInstructorCourseLearners failed');
      return res.status(500).json({ success: false, code: 500, message: 'Internal Server Error', data: null, trace_id: traceId });
    }
  }

  // ─── Q&A Endpoints (P3-09) ──────────────────────────────────────────────────

  private async resolveQaPolicy(input: {
    courseId: string | null;
    courseVersionId: string | null;
    creatorPathId: string | null;
    creatorPathRevision: number | null;
    actorId: string;
    actorRole: string;
  }): Promise<{
    effectiveQaEnabled: boolean;
    canManage: boolean;
    pathContext: CreatorPathQaContextDto | null;
    version: CourseVersionInfo | null;
    configurationRevision: number | null;
  }> {
    let version: CourseVersionInfo | null = null;
    if (input.courseVersionId) {
      version = await getCourseVersionById(input.courseVersionId, { throwOnUnavailable: true });
      if (!version || version.courseId !== input.courseId) throw new QaContextConflictError('Course version context changed');
    }
    const contentAllowsQa = creatorAllowsDedicatedQa(
      version?.creatorContent,
      version?.completionPolicy?.supportPromise,
    );

    let pathContext: CreatorPathQaContextDto | null = null;
    let canManage = false;
    const course = input.courseId ? await getCourseById(input.courseId, {throwOnUnavailable:true}) : null;
    if (input.courseId && !course) throw new QaContextConflictError();
    let effectiveQaEnabled = course?.creatorResourceKind === 'COURSE' && typeof course.qaEnabled === 'boolean' ? course.qaEnabled : contentAllowsQa;
    let configurationRevision: number | null = course?.qaConfigurationRevision ?? null;
    if (input.creatorPathId) {
      if (input.creatorPathRevision === null || !input.courseVersionId || !input.courseId) {
        throw new QaContextConflictError('Creator Path version context is incomplete');
      }
      pathContext = await getCreatorPathQaContext(
        input.creatorPathId,
        input.creatorPathRevision,
        input.courseId,
        input.courseVersionId,
        input.actorId,
        input.actorRole,
      );
      if (!pathContext || !pathContext.membershipValid
        || pathContext.pathRevision !== input.creatorPathRevision
        || pathContext.courseVersionId !== input.courseVersionId
        || pathContext.courseId !== input.courseId) {
        throw new QaContextConflictError('Creator Path context is unavailable');
      }
      effectiveQaEnabled = pathContext.qaEnabled ?? contentAllowsQa;
      canManage = pathContext.actorCanManage;
      configurationRevision = pathContext.qaConfigurationRevision;
    } else if (input.actorRole === 'CREATOR' && input.courseId) {
      canManage = course?.instructorId === input.actorId;
      if (canManage) {
        const eligibility = await checkCreatorMutationEligibility(input.actorId, input.actorRole);
        if (!eligibility.allowed && eligibility.statusCode === 503) throw new ServiceUnavailableException();
        canManage = eligibility.allowed;
      }
    }

    return { effectiveQaEnabled, canManage, pathContext, version, configurationRevision };
  }

  private qaLifecycleQuestion(question: any) {
    return {
      state: (['PENDING', 'ANSWERED', 'FOLLOW_UP', 'RESOLVED', 'CLOSED'].includes(question.state)
        ? question.state : question.isAnswered ? 'ANSWERED' : 'PENDING') as QaBusinessState,
      lockedAt: question.lockedAt ?? null,
      isHidden: Boolean(question.isHidden),
      deletedAt: question.deletedAt ?? null,
    };
  }

  private async getQuestionQaAccess(question: any, actorId: string, actorRole: string) {
    const policy = await this.resolveQaPolicy({
      courseId: question.courseId ?? null,
      courseVersionId: question.courseVersionId ?? null,
      creatorPathId: question.creatorPathId ?? null,
      creatorPathRevision: question.creatorPathRevision ?? null,
      actorId,
      actorRole,
    });
    const isAdmin = actorRole === 'ADMIN';
    const isQuestionAuthor = question.userId === actorId;
    let activeEnrollment = false;
    if (question.courseId) {
      const enrollment = await this.prisma.enrollment.findUnique({
        where: { userId_courseId: { userId: actorId, courseId: question.courseId } },
      });
      activeEnrollment = Boolean(enrollment && !enrollment.revokedAt
        && (!question.courseVersionId || enrollment.courseVersionId === question.courseVersionId));
      if (activeEnrollment && !question.courseVersionId && enrollment?.courseVersionId) {
        const version = await getCourseVersionById(enrollment.courseVersionId, { throwOnUnavailable: true });
        activeEnrollment = Boolean(version && version.courseId === question.courseId && isLegacyQaPolicy(version));
      }
    }
    if (activeEnrollment && question.creatorPathId) {
      try { await this.resolveQaRequestedContext(actorId, actorRole, question.courseId, question.courseVersionId, question.creatorPathId, question.creatorPathRevision); }
      catch (error) { if (error instanceof QaContextConflictError) activeEnrollment = false; else throw error; }
    }
    const canAccess = isAdmin || policy.canManage || activeEnrollment;
    const permissions = getQaPermissions(this.qaLifecycleQuestion(question), {
      isQuestionAuthor,
      canManage: policy.canManage,
      isAdmin,
      canParticipate: activeEnrollment,
      effectiveQaEnabled: policy.effectiveQaEnabled,
    });
    return { canAccess, activeEnrollment, isQuestionAuthor, permissions, ...policy };
  }

  private async getNeedsReplyContextFilter(scopeWhere: Record<string, unknown>, actorId: string, actorRole: string) {
    const groups = await this.prisma.question.groupBy({
      by: ['courseId', 'courseVersionId', 'creatorPathId', 'creatorPathRevision'],
      where: {
        ...scopeWhere,
        state: { in: ['PENDING', 'FOLLOW_UP'] },
        lockedAt: null,
        isHidden: false,
      } as any,
      _count: { _all: true },
    });
    const eligible = await Promise.all(groups.map(async (group) => {
      if (!group.courseId) return null;
      try {
        const policy = await this.resolveQaPolicy({
          courseId: group.courseId,
          courseVersionId: group.courseVersionId,
          creatorPathId: group.creatorPathId,
          creatorPathRevision: group.creatorPathRevision,
          actorId,
          actorRole,
        });
        if (!policy.effectiveQaEnabled) return null;
        return {
          count: group._count._all,
          where: {
            courseId: group.courseId,
            courseVersionId: group.courseVersionId,
            creatorPathId: group.creatorPathId,
            creatorPathRevision: group.creatorPathRevision,
          },
        };
      } catch (error) {
        if (error instanceof QaContextConflictError) return null;
        throw error;
      }
    }));
    const contexts = eligible.filter((entry): entry is NonNullable<typeof entry> => Boolean(entry));
    return {
      where: contexts.length > 0 ? { OR: contexts.map((entry) => entry.where) } : { id: { in: [] } },
      count: contexts.reduce((total, entry) => total + entry.count, 0),
    };
  }

  private async enrichQaQuestionRows(questions: any[]) {
    if (questions.length === 0) return [];

    const userIds = Array.from(new Set(
      questions.flatMap((question) => [
        question.userId,
        ...(question.answers || []).map((answer: { userId: string }) => answer.userId),
      ]).filter(Boolean),
    ));
    const courseIds = Array.from(new Set(questions.map((question) => question.courseId).filter(Boolean)));
    const versionIds = Array.from(new Set(questions.map((question) => question.courseVersionId).filter(Boolean)));

    const [usersResult, courses, versions] = await Promise.all([
      userIds.length > 0 ? getUsersBatch(userIds) : {},
      Promise.all(courseIds.map(async (courseId) => [courseId, await getCourseById(courseId)] as const)),
      Promise.all(versionIds.map(async (versionId) => [versionId, await getCourseVersionById(versionId)] as const)),
    ]);
    const usersMap: Record<string, any> = usersResult as Record<string, any>;
    const courseMap = Object.fromEntries(courses);
    const versionMap = Object.fromEntries(versions);

    return questions.map((question) => {
      const version = question.courseVersionId ? versionMap[question.courseVersionId] : null;
      const lesson = version?.sections
        ?.flatMap((section: { lessons?: Array<{ id: string; stableLessonKey?: string; title?: string }> }) => section.lessons || [])
        .find((item: { id: string; stableLessonKey?: string }) =>
          item.id === question.lessonId || item.stableLessonKey === question.lessonId || item.stableLessonKey === `lesson:${question.lessonId}`,
        );
      const course = courseMap[question.courseId];

      return {
        ...question,
        state: this.qaLifecycleQuestion(question).state,
        lastActivityAt: question.lastActivityAt ?? question.updatedAt ?? question.createdAt,
        answerCount: question._count?.answers ?? question.answers?.length ?? 0,
        videoTimestampSeconds: question.videoTimestampSeconds ?? null,
        creatorPathId: question.creatorPathId ?? null,
        creatorPathRevision: question.creatorPathRevision ?? null,
        userName: usersMap[question.userId]?.name || 'Học viên',
        userRole: usersMap[question.userId]?.role || 'STUDENT',
        courseTitle: course?.title || null,
        courseSlug: course?.slug || null,
        lessonTitle: lesson?.title || null,
        answers: (question.answers || []).map((answer: any) => {
          const userRole = usersMap[answer.userId]?.role || 'STUDENT';
          const isOfficialAnswer = Boolean(answer.isOfficialAnswer);
          return {
            ...answer,
            userName: usersMap[answer.userId]?.name || 'Người dùng',
            userRole,
            isOfficialAnswer,
            isCreator: isOfficialAnswer,
            isInstructor: isOfficialAnswer,
          };
        }),
      };
    });
  }

  private presentQaAnswer(answer: any) {
    const isOfficialAnswer = Boolean(answer.isOfficialAnswer);
    return { ...answer, isOfficialAnswer, isCreator: isOfficialAnswer, isInstructor: isOfficialAnswer };
  }

  @Get('api/creator/qa-inbox')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async listCreatorQaInbox(@Req() req: Request) {
    const res = createResponseAdapter(req);
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const userId = req.user?.userId || '';
    const userRole = String(req.user?.userRole || req.headers['x-user-role'] || '').toUpperCase();
    if (userRole !== 'CREATOR') {
      return res.status(403).json({ success: false, code: 403, message: 'Bạn không có quyền xem hộp thư Creator.', data: null, trace_id: traceId });
    }

    const status = typeof req.query.status === 'string' ? req.query.status.toLowerCase() : 'all';
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const sort = typeof req.query.sort === 'string' ? req.query.sort.toLowerCase() : 'activity';
    const moderation = typeof req.query.moderation === 'string' ? req.query.moderation.toLowerCase() : 'all';
    const unread = req.query.unread === 'true' ? true : req.query.unread === 'false' ? false : undefined;
    const rawPage = req.query.page === undefined ? '1' : req.query.page;
    const rawLimit = req.query.limit === undefined ? '20' : req.query.limit;
    const page = typeof rawPage === 'string' ? Number(rawPage) : NaN;
    const limit = typeof rawLimit === 'string' ? Number(rawLimit) : NaN;
    let dateRange = parseCreatorQaDateRange(req.query.date);
    if (req.query.from !== undefined || req.query.to !== undefined) {
      const from = parseCreatorQaDateRange(req.query.from);
      const to = parseCreatorQaDateRange(req.query.to);
      dateRange = from && to && from.from <= to.from ? {from:from.from,to:to.to} : null;
    }
    const courseId = typeof req.query.courseId === 'string' ? req.query.courseId.trim() : '';
    const courseVersionId = typeof req.query.courseVersionId === 'string' ? req.query.courseVersionId.trim() : '';
    const lessonId = typeof req.query.lessonId === 'string' ? req.query.lessonId.trim() : '';
    const creatorPathId = typeof req.query.creatorPathId === 'string' ? req.query.creatorPathId.trim() : '';
    const pathRevision = req.query.creatorPathRevision === undefined ? undefined
      : typeof req.query.creatorPathRevision === 'string' ? Number(req.query.creatorPathRevision) : NaN;
    const questionId = typeof req.query.questionId === 'string' ? req.query.questionId.trim() : '';
    if (!['all', 'unanswered', 'answered', 'pending', 'follow_up', 'resolved', 'closed'].includes(status)
      || !['activity', 'newest', 'oldest'].includes(sort)
      || !['all', 'locked', 'hidden'].includes(moderation)
      || (req.query.unread !== undefined && unread === undefined)
      || !Number.isSafeInteger(page) || page < 1
      || !Number.isSafeInteger(limit) || limit < 1 || limit > 50
      || q.length > 120
      || dateRange === null
      || (req.query.courseId !== undefined && (!courseId || typeof req.query.courseId !== 'string'))
      || (req.query.courseVersionId !== undefined && (!courseVersionId || typeof req.query.courseVersionId !== 'string'))
      || (req.query.lessonId !== undefined && (!lessonId || typeof req.query.lessonId !== 'string'))
      || (req.query.creatorPathId !== undefined && (!creatorPathId || typeof req.query.creatorPathId !== 'string'))
      || (req.query.creatorPathRevision !== undefined && (!Number.isSafeInteger(pathRevision) || Number(pathRevision) < 0))
      || (req.query.questionId !== undefined && (!questionId || questionId.length > 128 || typeof req.query.questionId !== 'string'))) {
      return res.status(400).json({ success: false, code: 400, message: 'Bộ lọc hộp thư chưa hợp lệ. Vui lòng kiểm tra và thử lại.', data: null, trace_id: traceId });
    }

    try {
      const courses = await getCreatorCourseCatalog(userId, traceId);
      const courseIds = courses.map((course) => course.id);
      if (courseId && !courseIds.includes(courseId)) {
        return res.status(404).json({ success: false, code: 404, message: 'Không tìm thấy khóa học trong hộp thư của bạn.', data: null, trace_id: traceId });
      }
      if (courseIds.length === 0) {
        const empty: CreatorQaInboxDto = {
          courses,
          counts: { all: 0, unanswered: 0, answered: 0, resolved: 0, closed: 0, moderation: 0, unread: 0 },
          statistics: { total: 0, needsReply: 0, resolved: 0, averageResponseSeconds: null },
          questions: [],
          pinnedQuestion: null,
          pagination: { page, limit, total: 0, totalPages: 0 },
        };
        return res.status(200).json({ success: true, code: 200, message: 'Đã tải hộp thư Q&A.', data: empty, trace_id: traceId });
      }

      const contextWhere: Record<string, unknown> = {
        courseId: { in: courseId ? [courseId] : courseIds },
        visibility: 'COURSE',
        deletedAt: null,
      };
      const matchingCourseIds = q
        ? courses.filter((course) => course.title.toLowerCase().includes(q.toLowerCase())).map((course) => course.id)
        : [];
      if (courseVersionId) contextWhere.courseVersionId = courseVersionId;
      if (lessonId) contextWhere.lessonId = lessonId;
      if (creatorPathId) contextWhere.creatorPathId = creatorPathId;
      if (pathRevision !== undefined) contextWhere.creatorPathRevision = pathRevision;
      if (dateRange) contextWhere.createdAt = { gte: dateRange.from, lt: dateRange.to };
      const matchingUserIds: string[] = [];
      const matchingLessonIds: string[] = [];
      if (q) {
        const [participants, versionGroups] = await Promise.all([
          this.prisma.question.groupBy({by:['userId'],where:contextWhere as any}),
          this.prisma.question.groupBy({by:['courseVersionId'],where:contextWhere as any}),
        ]);
        for (let offset=0;offset<participants.length;offset+=100) {
          const users = await getUsersBatch(participants.slice(offset,offset+100).map(item=>item.userId));
          for(const [id,user] of Object.entries(users))if(user.name.toLocaleLowerCase().includes(q.toLocaleLowerCase()))matchingUserIds.push(id);
        }
        for(const group of versionGroups) {
          if(!group.courseVersionId)continue;
          const version = await getCourseVersionById(group.courseVersionId,{throwOnUnavailable:true});
          for(const lesson of version?.sections.flatMap(section=>section.lessons)??[])if(lesson.title.toLocaleLowerCase().includes(q.toLocaleLowerCase()))matchingLessonIds.push(lesson.id,lesson.stableLessonKey,lesson.stableLessonKey.replace(/^lesson:/,''));
        }
      }
      if (q) {
        contextWhere.AND = [{
          OR: [
            { title: { contains: q, mode: 'insensitive' } },
            { content: { contains: q, mode: 'insensitive' } },
            { userId: { in: matchingUserIds } },
            { lessonId: { in: matchingLessonIds } },
            ...(matchingCourseIds.length > 0 ? [{ courseId: { in: matchingCourseIds } }] : []),
          ],
        }];
      }
      const visibleWhere = { ...contextWhere, isHidden: false };
      const needsReply = await this.getNeedsReplyContextFilter(visibleWhere, userId, userRole);
      const statusWhere: Record<string, unknown> = { ...visibleWhere };
      const statusConditions: Record<string, unknown>[] = [];
      if (status === 'unanswered') {
        statusConditions.push({ state: { in: ['PENDING', 'FOLLOW_UP'] } }, { lockedAt: null }, needsReply.where);
      } else if (status === 'pending') {
        statusConditions.push({ state: 'PENDING' }, { lockedAt: null }, needsReply.where);
      } else if (status === 'follow_up') {
        statusConditions.push({ state: 'FOLLOW_UP' }, { lockedAt: null }, needsReply.where);
      } else if (status === 'answered') statusConditions.push({ state: 'ANSWERED' });
      else if (status === 'resolved') statusConditions.push({ state: 'RESOLVED' });
      else if (status === 'closed') statusConditions.push({ state: 'CLOSED' });
      if (moderation === 'locked') statusConditions.push({ lockedAt: { not: null } });
      if (moderation === 'hidden') {
        delete statusWhere.isHidden;
        statusConditions.push({ isHidden: true });
      }
      if (unread === true) statusConditions.push({ OR: [
        { creatorReads: { none: { creatorId: userId } } },
        { creatorReads: { some: { creatorId: userId, isUnread: true } } },
      ] });
      if (unread === false) statusConditions.push({ creatorReads: { some: { creatorId: userId, isUnread: false } } });
      if (statusConditions.length > 0) statusWhere.AND = [...((statusWhere.AND as Record<string, unknown>[] | undefined) ?? []), ...statusConditions];

      const orderBy = sort === 'oldest'
        ? [{ createdAt: 'asc' as const }, { id: 'asc' as const }]
        : sort === 'newest'
          ? [{ createdAt: 'desc' as const }, { id: 'desc' as const }]
          : [{ lastActivityAt: 'desc' as const }, { id: 'desc' as const }];
      const [allCount, answeredCount, resolvedCount, closedCount, moderationCount, unreadCount, questions, pinnedRow] = await Promise.all([
        this.prisma.question.count({ where: visibleWhere as any }),
        this.prisma.question.count({ where: { ...visibleWhere, state: 'ANSWERED' } as any }),
        this.prisma.question.count({ where: { ...visibleWhere, state: 'RESOLVED' } as any }),
        this.prisma.question.count({ where: { ...visibleWhere, state: 'CLOSED' } as any }),
        this.prisma.question.count({ where: { ...contextWhere, OR: [{ isHidden: true }, { lockedAt: { not: null } }] } as any }),
        this.prisma.question.count({ where: { ...visibleWhere, OR: [
          { creatorReads: { none: { creatorId: userId } } },
          { creatorReads: { some: { creatorId: userId, isUnread: true } } },
        ] } as any }),
        this.prisma.question.findMany({
          where: statusWhere as any,
          include: {
            _count: { select: { answers: { where: { isHidden: false, deletedAt: null } } } },
            creatorReads: { where: { creatorId: userId }, select: { isUnread: true } },
          },
          orderBy,
          skip: (page - 1) * limit,
          take: limit,
        }),
        questionId
          ? this.prisma.question.findFirst({
            where: { id: questionId, ...contextWhere } as any,
            include: { _count: { select: { answers: { where: { isHidden: false, deletedAt: null } } } } },
          })
          : Promise.resolve(null),
      ]);

      const averageRows = await this.prisma.$queryRaw<Array<{ averageResponseSeconds: number | null }>>`
        SELECT AVG(EXTRACT(EPOCH FROM (first_answer.created_at - question.created_at)))::double precision AS "averageResponseSeconds"
        FROM "questions" AS question
        JOIN LATERAL (
          SELECT MIN(answer.created_at) AS created_at
          FROM "answers" AS answer
          WHERE answer.question_id = question.id
            AND answer.is_official_answer = true
            AND answer.is_hidden = false
            AND answer.deleted_at IS NULL
        ) AS first_answer ON first_answer.created_at IS NOT NULL
        WHERE question.course_id = ANY(${courseId ? [courseId] : courseIds}::text[])
          AND question.visibility = 'COURSE'
          AND question.deleted_at IS NULL
          AND question.is_hidden = false
          AND (${courseVersionId || null}::text IS NULL OR question.course_version_id = ${courseVersionId || null})
          AND (${lessonId || null}::text IS NULL OR question.lesson_id = ${lessonId || null})
          AND (${creatorPathId || null}::text IS NULL OR question.creator_path_id = ${creatorPathId || null})
          AND (${pathRevision ?? null}::integer IS NULL OR question.creator_path_revision = ${pathRevision ?? null})
          AND (${dateRange?.from ?? null}::timestamp IS NULL OR question.created_at >= ${dateRange?.from ?? null})
          AND (${dateRange?.to ?? null}::timestamp IS NULL OR question.created_at < ${dateRange?.to ?? null})
          AND (${q || null}::text IS NULL OR question.title ILIKE '%' || ${q || null} || '%'
            OR question.content ILIKE '%' || ${q || null} || '%'
            OR question.user_id = ANY(${matchingUserIds}::text[])
            OR question.lesson_id = ANY(${matchingLessonIds}::text[])
            OR question.course_id = ANY(${matchingCourseIds}::text[]))
      `;
      const [enrichedQuestions, enrichedPinned] = await Promise.all([
        this.enrichQaQuestionRows(questions),
        pinnedRow ? this.enrichQaQuestionRows([pinnedRow]) : Promise.resolve([]),
      ]);
      const policyCache = new Map<string, ReturnType<typeof this.resolveQaPolicy>>();
      const addPermissions = async (question: any) => {
        const key = [question.courseId, question.courseVersionId, question.creatorPathId, question.creatorPathRevision].join(':');
        let policyPromise = policyCache.get(key);
        if (!policyPromise) {
          policyPromise = this.resolveQaPolicy({
            courseId: question.courseId,
            courseVersionId: question.courseVersionId,
            creatorPathId: question.creatorPathId,
            creatorPathRevision: question.creatorPathRevision,
            actorId: userId,
            actorRole: userRole,
          });
          policyCache.set(key, policyPromise);
        }
        const policy = await policyPromise;
        const permissions = getQaPermissions(this.qaLifecycleQuestion(question), {
          isQuestionAuthor: false,
          canManage: policy.canManage,
          isAdmin: false,
          canParticipate: false,
          effectiveQaEnabled: policy.effectiveQaEnabled,
        });
        return {
          ...question,
          effectiveQaEnabled: policy.effectiveQaEnabled,
          permissions,
          isUnread: question.creatorReads?.length ? question.creatorReads.some((read: { isUnread: boolean }) => read.isUnread) : true,
          answers: [],
        };
      };
      const [questionsWithPermissions, pinnedWithPermission] = await Promise.all([
        Promise.all(enrichedQuestions.map(addPermissions)),
        enrichedPinned.length > 0 ? addPermissions(enrichedPinned[0]) : Promise.resolve(null),
      ]);
      const unreadTotal = unreadCount;
      const total = await this.prisma.question.count({ where: statusWhere as any });
      const data: CreatorQaInboxDto = {
        courses,
        counts: {
          all: allCount,
          unanswered: needsReply.count,
          answered: answeredCount,
          resolved: resolvedCount,
          closed: closedCount,
          moderation: moderationCount,
          unread: unreadTotal,
        },
        statistics: {
          total: allCount,
          needsReply: needsReply.count,
          resolved: resolvedCount,
          averageResponseSeconds: averageRows[0]?.averageResponseSeconds ?? null,
        },
        questions: questionsWithPermissions,
        pinnedQuestion: pinnedWithPermission,
        pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
      };
      return res.status(200).json({ success: true, code: 200, message: 'Đã tải hộp thư Q&A.', data, trace_id: traceId });
    } catch {
      logger.error({ event: 'creator_qa.inbox_failed', userId, traceId }, 'Creator Q&A inbox failed');
      return res.status(503).json({ success: false, code: 503, message: 'Chưa tải được hộp thư Q&A. Vui lòng thử lại.', data: null, trace_id: traceId });
    }
  }


  @Get('api/qa/my')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async listMyQuestions(
    @Req()
    req: Request) {
    const actorId = req.user?.userId || '', actorRole = String(req.user?.userRole || '').toUpperCase();
    const status = String(req.query.status || 'all').toLowerCase(), page = Number(req.query.page ?? 1), limit = Number(req.query.limit ?? 20);
    if(!['all', 'open', 'pending', 'answered', 'follow_up', 'resolved', 'closed'].includes(status) || !Number.isSafeInteger(page) || page < 1 || !Number.isSafeInteger(limit) || limit < 1 || limit > 50)
      return this.qaReply(req, 400, null, 'Bộ lọc chưa hợp lệ.');
    try {
      const enrollments = await this.prisma.enrollment.findMany({ where: { userId: actorId, revokedAt: null }, select: { courseId: true, courseVersionId: true } });
      const where: any = { userId: actorId, visibility: 'COURSE', isHidden: false, deletedAt: null, OR: enrollments.map(row => ({ courseId: row.courseId, courseVersionId: row.courseVersionId })) };
      if(!enrollments.length)
        where.id = { in: [] };
      for(const key of ['courseId', 'courseVersionId', 'lessonId', 'creatorPathId'])
        if(typeof req.query[key] === 'string')
          where[key] = req.query[key];
      if(req.query.creatorPathRevision !== undefined) {
        const revision = Number(req.query.creatorPathRevision);
        if(!Number.isSafeInteger(revision) || revision < 0)
          return this.qaReply(req, 400, null, 'Phiên bản lộ trình chưa hợp lệ.');
        where.creatorPathRevision = revision;
      }
      if(status === 'open')
        where.state = { in: ['PENDING', 'FOLLOW_UP'] };
      else if(status !== 'all')
        where.state = status.toUpperCase();
      const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
      if(q.length > 120)
        return this.qaReply(req, 400, null, 'Từ khóa tối đa 120 ký tự.');
      if(q)
        where.AND = [{ OR: [{ title: { contains: q, mode: 'insensitive' } }, { content: { contains: q, mode: 'insensitive' } }] }];
      const [total, rows] = await Promise.all([this.prisma.question.count({ where }), this.prisma.question.findMany({ where, include: { _count: { select: { answers: { where: { isHidden: false, deletedAt: null } } } } }, orderBy: [{ lastActivityAt: 'desc' }, { id: 'desc' }], skip: (page - 1) * limit, take: limit })]);
      const items = [];
      for(const row of rows) {
        const access = await this.getQuestionQaAccess(row, actorId, actorRole);
        if(access.canAccess && access.permissions.canView)
          items.push(await this.presentQuestion(row, actorId, actorRole));
      }
      return this.qaReply(req, 200, { items, status, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } }, 'Đã tải câu hỏi của bạn.');
    }
    catch(error) {
      return this.qaFailure(req, error);
    }
  }

  private qaReply(req: Request, status: number, data: unknown, message: string) {
    return createResponseAdapter(req).status(status).json({ success: status < 400, code: status, message, data, trace_id: (req.headers['x-trace-id'] as string) || '' });
  }

  private qaFailure(req: Request, error: unknown) {
    if(error instanceof QaQuestionLockedError)
      return this.qaReply(req, 409, null, 'Câu hỏi này đã bị khóa và không thể tiếp tục trao đổi.');
    if(error instanceof QaQuestionReadOnlyError)
      return this.qaReply(req, 403, null, 'Hội thoại đang ở chế độ chỉ xem hoặc bạn không còn quyền trao đổi.');
    if(error instanceof QaContextConflictError || error instanceof QaStateTransitionConflictError || error instanceof QaQuestionClosedError || error instanceof RestoreEnrollmentConflictError)
      return this.qaReply(req, 409, null, 'Trạng thái hội thoại vừa thay đổi. Vui lòng tải lại rồi thử lại.');
    logger.warn({ event: 'qa.operation_failed', traceId: req.headers['x-trace-id'] }, 'Q&A operation failed');
    return this.qaReply(req, 503, null, 'Chưa thể thực hiện thao tác hỏi đáp. Vui lòng thử lại.');
  }

  private async presentQuestion(question: any, actorId: string, actorRole: string) {
    const access = await this.getQuestionQaAccess(question, actorId, actorRole);
    const [item] = await this.enrichQaQuestionRows([question]);
    return { ...item, permissions: access.permissions, effectiveQaEnabled: access.effectiveQaEnabled, lockedAt: question.lockedAt, isUnread: false };
  }

  @Get('api/qa/:questionId')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async getQuestion(
    @Req()
    req: Request) {
    const actorId = req.user?.userId || '';
    const actorRole = String(req.user?.userRole || '').toUpperCase();
    const page = Number(req.query.page ?? 1), limit = Number(req.query.limit ?? 20);
    if(!Number.isSafeInteger(page) || page < 1 || !Number.isSafeInteger(limit) || limit < 1 || limit > 50)
      return this.qaReply(req, 400, null, 'Bộ lọc phản hồi chưa hợp lệ.');
    try {
      const question = await this.prisma.question.findFirst({ where: { id: req.params.questionId, visibility: 'COURSE', deletedAt: null } });
      if(!question)
        return this.qaReply(req, 404, null, 'Không tìm thấy câu hỏi.');
      const access = await this.getQuestionQaAccess(question, actorId, actorRole);
      if(!access.canAccess || !access.permissions.canView)
        return this.qaReply(req, 403, null, 'Bạn không có quyền xem hội thoại này.');
      const where = { questionId: question.id, isHidden: false, deletedAt: null };
      const [answers, total] = await Promise.all([
        this.prisma.answer.findMany({ where, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }], skip: (page - 1) * limit, take: limit }),
        this.prisma.answer.count({ where }),
      ]);
      const item = await this.presentQuestion({ ...question, answers, _count: { answers: total } }, actorId, actorRole);
      return this.qaReply(req, 200, { ...item, answersPagination: { page, limit, total, totalPages: Math.ceil(total / limit) } }, 'Đã tải hội thoại.');
    }
    catch(error) {
      return this.qaFailure(req, error);
    }
  }

  @Get('api/courses/:courseId/qa')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async listQuestions(
    @Req()
    req: Request) {
    const actorId = req.user?.userId || '', actorRole = String(req.user?.userRole || '').toUpperCase();
    const { courseId } = req.params;
    const page = Number(req.query.page ?? 1), limit = Number(req.query.limit ?? 20);
    const status = String(req.query.status ?? (req.query.unanswered === 'true' ? 'open' : 'all')).toLowerCase();
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    if(!Number.isSafeInteger(page) || page < 1 || !Number.isSafeInteger(limit) || limit < 1 || limit > 50 || q.length > 120 || !['all', 'open', 'pending', 'answered', 'follow_up', 'resolved', 'closed'].includes(status))
      return this.qaReply(req, 400, null, 'Bộ lọc câu hỏi chưa hợp lệ.');
    try {
      const enrollment = await this.prisma.enrollment.findUnique({ where: { userId_courseId: { userId: actorId, courseId } } });
      const course = actorRole === 'CREATOR' ? await getCourseById(courseId, { throwOnUnavailable: true }) : null;
      const manager = actorRole === 'CREATOR' && course?.instructorId === actorId;
      if(!manager && actorRole !== 'ADMIN' && (!enrollment || enrollment.revokedAt))
        return this.qaReply(req, 403, null, 'Bạn chưa có quyền truy cập nội dung này.');
      const versionId = manager || actorRole === 'ADMIN' ? String(req.query.courseVersionId || enrollment?.courseVersionId || course?.activeVersionId || '') : enrollment?.courseVersionId;
      if(!versionId || (req.query.courseVersionId && req.query.courseVersionId !== versionId))
        throw new QaContextConflictError();
      const pathId = typeof req.query.creatorPathId === 'string' ? req.query.creatorPathId : null;
      const context = await this.resolveQaRequestedContext(actorId, actorRole, courseId, versionId, pathId, req.query.creatorPathRevision);
      const policy = await this.resolveQaPolicy({ ...context, actorId, actorRole });
      const lessonId = typeof req.query.lessonId === 'string' ? req.query.lessonId : undefined;
      if(lessonId && (!policy.version || !versionContainsLesson(policy.version, lessonId)))
        return this.qaReply(req, 400, null, 'Bài học không thuộc phiên bản đã chọn.');
      const where: any = { courseId, courseVersionId: versionId, creatorPathId: pathId, visibility: 'COURSE', deletedAt: null, isHidden: false };
      if(pathId)
        where.creatorPathRevision = context.creatorPathRevision;
      if(lessonId)
        where.lessonId = lessonId;
      if(q)
        where.OR = [{ title: { contains: q, mode: 'insensitive' } }, { content: { contains: q, mode: 'insensitive' } }];
      if(status === 'open')
        where.state = { in: ['PENDING', 'FOLLOW_UP'] };
      else if(status !== 'all')
        where.state = status.toUpperCase();
      const [total, rows] = await Promise.all([this.prisma.question.count({ where }), this.prisma.question.findMany({ where, include: { _count: { select: { answers: { where: { isHidden: false, deletedAt: null } } } } }, orderBy: [{ lastActivityAt: 'desc' }, { id: 'desc' }], skip: (page - 1) * limit, take: limit })]);
      const enriched = await this.enrichQaQuestionRows(rows);
      const items = enriched.map(row => ({ ...row, effectiveQaEnabled: policy.effectiveQaEnabled, isUnread: false, permissions: getQaPermissions(this.qaLifecycleQuestion(row), { isQuestionAuthor: row.userId === actorId, canManage: policy.canManage, isAdmin: actorRole === 'ADMIN', canParticipate: Boolean(enrollment && !enrollment.revokedAt), effectiveQaEnabled: policy.effectiveQaEnabled }) }));
      const permissions = getQaPermissions({ state: 'PENDING', lockedAt: null, isHidden: false, deletedAt: null }, { isQuestionAuthor: false, canManage: policy.canManage, isAdmin: actorRole === 'ADMIN', canParticipate: Boolean(enrollment && !enrollment.revokedAt), effectiveQaEnabled: policy.effectiveQaEnabled });
      return this.qaReply(req, 200, { items, status, permissions, effectiveQaEnabled: policy.effectiveQaEnabled, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } }, 'Đã tải câu hỏi.');
    }
    catch(error) {
      return this.qaFailure(req, error);
    }
  }

  private async resolveQaRequestedContext(actorId: string, actorRole: string, courseId: string, courseVersionId: string, creatorPathId: string | null, rawRevision: unknown) {
    let creatorPathRevision: number | null = null;
    if(creatorPathId) {
      if(!isUuid(creatorPathId))
        throw new QaContextConflictError();
      const supplied = rawRevision === undefined ? undefined : Number(rawRevision);
      if(supplied !== undefined && (!Number.isSafeInteger(supplied) || supplied < 0))
        throw new QaContextConflictError();
      const registration = await this.prisma.creatorPathEnrollmentManifest.findFirst({ where: { userId: actorId, pathId: creatorPathId, ...(supplied === undefined ? {} : { pathRevision: supplied }) }, orderBy: { createdAt: 'desc' } });
      if(!registration || !isRecord(registration.manifest) || !Array.isArray(registration.manifest.entries))
        throw new QaContextConflictError();
      const match = registration.manifest.entries.some((entry: unknown) => isRecord(entry) && entry.contentId === courseId && entry.learnedCourseVersionId === courseVersionId);
      if(!match)
        throw new QaContextConflictError();
      creatorPathRevision = registration.pathRevision;
    }
    return { courseId, courseVersionId, creatorPathId, creatorPathRevision };
  }

  @Post('api/courses/:courseId/qa')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async createQuestion(
    @Req()
    req: Request) {
    const actorId = req.user?.userId || '', actorRole = String(req.user?.userRole || '').toUpperCase(), { courseId } = req.params;
    const parsed = z.object({ title: z.string().trim().min(1).max(200), content: z.string().trim().min(1).max(5000), idempotencyKey: z.string().uuid(), lessonId: z.string().min(1).optional(), courseVersionId: z.string().uuid().optional(), creatorPathId: z.string().uuid().optional(), creatorPathRevision: z.number().int().nonnegative().optional(), videoTimestampSeconds: z.number().int().nonnegative().optional() }).safeParse(req.body);
    if(!parsed.success)
      return this.qaReply(req, 400, null, 'Thông tin câu hỏi chưa hợp lệ.');
    const input = parsed.data;
    if(typeof input.title !== 'string' || !input.title.trim() || input.title.trim().length > 200 || typeof input.content !== 'string' || !input.content.trim() || input.content.trim().length > 5000 || !isUuid(input.idempotencyKey))
      return this.qaReply(req, 400, null, 'Tiêu đề hoặc nội dung câu hỏi chưa hợp lệ.');
    try {
      const enrollment = await this.prisma.enrollment.findUnique({ where: { userId_courseId: { userId: actorId, courseId } } });
      if(!enrollment || enrollment.revokedAt || !enrollment.courseVersionId)
        return this.qaReply(req, 403, null, 'Bạn cần quyền ghi danh còn hiệu lực để đặt câu hỏi.');
      if(input.courseVersionId && input.courseVersionId !== enrollment.courseVersionId)
        throw new QaContextConflictError();
      const context = await this.resolveQaRequestedContext(actorId, actorRole, courseId, enrollment.courseVersionId, input.creatorPathId ?? null, input.creatorPathRevision);
      const policy = await this.resolveQaPolicy({ ...context, actorId, actorRole });
      if(!policy.effectiveQaEnabled)
        throw new QaQuestionReadOnlyError();
      const lessonId = typeof input.lessonId === 'string' ? input.lessonId : null;
      if(lessonId && (!policy.version || !versionContainsLesson(policy.version, lessonId)))
        return this.qaReply(req, 400, null, 'Bài học không thuộc phiên bản đã ghi danh.');
      const timestamp = input.videoTimestampSeconds ?? null;
      const lesson = policy.version?.sections.flatMap(section => section.lessons).find(item => item.id === lessonId || item.stableLessonKey === lessonId || item.stableLessonKey === `lesson:${lessonId}`);
      if(timestamp !== null && (!Number.isSafeInteger(timestamp) || timestamp < 0 || !lesson || lesson.type !== 'VIDEO' || !lesson.duration || timestamp > lesson.duration))
        return this.qaReply(req, 400, null, 'Thời điểm video không hợp lệ.');
      const title = input.title.trim(), content = input.content.trim();
      const matches = (row: any) => row.title === title && row.content === content && row.lessonId === lessonId && row.creatorPathId === context.creatorPathId && row.creatorPathRevision === context.creatorPathRevision && row.courseVersionId === context.courseVersionId && row.videoTimestampSeconds === timestamp;
      const course = await getCourseById(courseId, { throwOnUnavailable: true });
      if(!course)
        throw new QaContextConflictError();
      const result = await this.prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM enrollments WHERE id=${enrollment.id} FOR UPDATE`;
        const current = await tx.enrollment.findUnique({ where: { id: enrollment.id } });
        if(!current || current.revokedAt || current.courseVersionId !== context.courseVersionId)
          throw new QaContextConflictError();
        const previous = await tx.question.findUnique({ where: { userId_courseId_clientRequestId: { userId: actorId, courseId, clientRequestId: input.idempotencyKey } } });
        if(previous) {
          if(!matches(previous))
            throw new QaContextConflictError();
          return { question: previous, replay: true };
        }
        const latest = await this.resolveQaPolicy({ ...context, actorId, actorRole });
        if(!latest.effectiveQaEnabled)
          throw new QaQuestionReadOnlyError();
        if(latest.configurationRevision !== policy.configurationRevision)
          throw new QaContextConflictError();
        const question = await tx.question.create({ data: { ...context, lessonId, enrollmentId: enrollment.id, userId: actorId, title, content, clientRequestId: input.idempotencyKey, visibility: 'COURSE', state: 'PENDING', videoTimestampSeconds: timestamp, qaConfigurationRevision: latest.configurationRevision } });
        await tx.qaQuestionActivity.create({ data: { questionId: question.id, actorId, eventType: 'QUESTION_CREATED', toState: 'PENDING' } });
        if(course.instructorId !== actorId)
          await enqueueQaQuestionCreatedOutbox(tx, { question_id: question.id, actor_user_id: actorId, recipient_user_id: course.instructorId, course_id: courseId, course_version_id: context.courseVersionId, ...(context.creatorPathId ? { creator_path_id: context.creatorPathId, creator_path_revision: context.creatorPathRevision! } : {}), ...(lessonId ? { lesson_id: lessonId } : {}), title, created_at: question.createdAt.toISOString() }, String(req.headers['x-trace-id'] || ''));
        return { question, replay: false };
      });
      return this.qaReply(req, result.replay ? 200 : 201, await this.presentQuestion(result.question, actorId, actorRole), 'Đã gửi câu hỏi.');
    }
    catch(error) {
      return this.qaFailure(req, error);
    }
  }

  @Post('api/courses/:courseId/qa/:questionId/answers')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async createAnswer(
    @Req()
    req: Request) {
    const actorId = req.user?.userId || '', actorRole = String(req.user?.userRole || '').toUpperCase(), { courseId, questionId } = req.params;
    const parsed = z.object({ content: z.string().trim().min(1).max(5000), idempotencyKey: z.string().uuid() }).safeParse(req.body);
    if(!parsed.success)
      return this.qaReply(req, 400, null, 'Thông tin phản hồi chưa hợp lệ.');
    const input = parsed.data;
    if(typeof input.content !== 'string' || !input.content.trim() || input.content.trim().length > 5000 || !isUuid(input.idempotencyKey))
      return this.qaReply(req, 400, null, 'Nội dung phản hồi chưa hợp lệ.');
    try {
      const result = await this.prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM questions WHERE id=${questionId} FOR UPDATE`;
        const question = await tx.question.findFirst({ where: { id: questionId, courseId, visibility: 'COURSE', deletedAt: null } });
        if(!question)
          throw new QaContextConflictError();
        await tx.$queryRaw`SELECT id FROM enrollments WHERE user_id=${actorId} AND course_id=${question.courseId} FOR UPDATE`;
        const access = await this.getQuestionQaAccess(question, actorId, actorRole);
        if(!access.canAccess || !access.permissions.canView)
          throw new QaQuestionReadOnlyError();
        const previous = await tx.answer.findUnique({ where: { userId_questionId_clientRequestId: { userId: actorId, questionId, clientRequestId: input.idempotencyKey } } });
        if(previous) {
          if(previous.content !== input.content.trim())
            throw new QaContextConflictError();
          return { answer: previous, replay: true };
        }
        if(question.lockedAt)
          throw new QaQuestionLockedError();
        if(!access.permissions.canReply)
          throw new QaQuestionReadOnlyError();
        if(access.canManage) {
          const eligibility = await checkCreatorMutationEligibility(actorId, actorRole);
          if(!eligibility.allowed)
            throw new QaQuestionReadOnlyError();
        }
        const isOfficialAnswer = access.permissions.canCreateOfficialAnswer;
        const answer = await tx.answer.create({ data: { questionId, userId: actorId, userRole: actorRole, content: input.content.trim(), clientRequestId: input.idempotencyKey, isInstructor: isOfficialAnswer, isOfficialAnswer } });
        const state = stateAfterPublicAnswer(question.state as QaBusinessState, { isOfficialAnswer, isQuestionAuthor: access.isQuestionAuthor });
        const count = await tx.answer.count({ where: { questionId, isOfficialAnswer: true, isHidden: false, deletedAt: null } });
        await tx.question.update({ where: { id: questionId }, data: { state, isAnswered: count > 0, lastActivityAt: answer.createdAt } });
        const activity = await tx.qaQuestionActivity.create({ data: { questionId, actorId, eventType: isOfficialAnswer ? 'OFFICIAL_ANSWER' : state === 'FOLLOW_UP' && access.isQuestionAuthor ? 'FOLLOW_UP' : 'LEARNER_COMMENT', fromState: question.state, toState: state } });
        await tx.creatorQuestionRead.updateMany({ where: { questionId, creatorId: { not: actorId } }, data: { isUnread: true } });
        if(access.isQuestionAuthor && !isOfficialAnswer && (question.state === 'ANSWERED' || question.state === 'RESOLVED')) {
          const course = await getCourseById(courseId, { throwOnUnavailable: true });
          const recipient = access.pathContext?.creatorId ?? course?.instructorId;
          if(!recipient)
            throw new QaContextConflictError();
          if(recipient !== actorId)
            await enqueueQaFollowUpCreatedOutbox(tx, { activity_id: activity.id, activity_type: 'FOLLOW_UP', answer_id: answer.id, question_id: questionId, actor_user_id: actorId, recipient_user_id: recipient, course_id: courseId, ...(question.courseVersionId ? { course_version_id: question.courseVersionId } : {}), ...(question.creatorPathId ? { creator_path_id: question.creatorPathId, creator_path_revision: question.creatorPathRevision! } : {}), ...(question.lessonId ? { lesson_id: question.lessonId } : {}), created_at: activity.createdAt.toISOString() }, String(req.headers['x-trace-id'] || ''));
        }
        if(isOfficialAnswer && question.userId !== actorId)
          await enqueueQaAnswerCreatedOutbox(tx, { answer_id: answer.id, question_id: questionId, actor_user_id: actorId, recipient_user_id: question.userId, course_id: courseId, ...(question.courseVersionId ? { course_version_id: question.courseVersionId } : {}), ...(question.creatorPathId ? { creator_path_id: question.creatorPathId, creator_path_revision: question.creatorPathRevision! } : {}), ...(question.lessonId ? { lesson_id: question.lessonId } : {}), created_at: answer.createdAt.toISOString() }, String(req.headers['x-trace-id'] || ''));
        return { answer, replay: false };
      });
      return this.qaReply(req, result.replay ? 200 : 201, this.presentQaAnswer(result.answer), 'Đã gửi phản hồi.');
    }
    catch(error) {
      return this.qaFailure(req, error);
    }
  }

  @Patch('api/qa/:questionId/state')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async changeQuestionState(
    @Req()
    req: Request) {
    const actorId = req.user?.userId || '', actorRole = String(req.user?.userRole || '').toUpperCase(), questionId = req.params.questionId;
    const parsed = z.object({ state: z.enum(['PENDING', 'FOLLOW_UP', 'RESOLVED', 'CLOSED']) }).safeParse(req.body);
    if(!parsed.success)
      return this.qaReply(req, 400, null, 'Trạng thái chưa hợp lệ.');
    const state = parsed.data.state;
    if(!['PENDING', 'FOLLOW_UP', 'RESOLVED', 'CLOSED'].includes(state))
      return this.qaReply(req, 400, null, 'Trạng thái chưa hợp lệ.');
    try {
      const updated = await this.prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM questions WHERE id=${questionId} FOR UPDATE`;
        const question = await tx.question.findFirst({ where: { id: questionId, visibility: 'COURSE', deletedAt: null } });
        if(!question)
          throw new QaContextConflictError();
        await tx.$queryRaw`SELECT id FROM enrollments WHERE user_id=${actorId} AND course_id=${question.courseId} FOR UPDATE`;
        const access = await this.getQuestionQaAccess(question, actorId, actorRole);
        if(!access.canAccess)
          throw new QaQuestionReadOnlyError();
        if(!canTransitionQaState(this.qaLifecycleQuestion(question), { isQuestionAuthor: access.isQuestionAuthor, canManage: access.canManage, isAdmin: actorRole === 'ADMIN', canParticipate: access.activeEnrollment, effectiveQaEnabled: access.effectiveQaEnabled }, state))
          throw new QaStateTransitionConflictError();
        const row = await tx.question.update({ where: { id: questionId }, data: { state, lastActivityAt: new Date() } });
        const activity = await tx.qaQuestionActivity.create({ data: { questionId, actorId, eventType: state === 'FOLLOW_UP' || (question.state === 'CLOSED' && state === 'PENDING') ? 'REOPENED' : state, fromState: question.state, toState: state } });
        if(access.isQuestionAuthor && state === 'FOLLOW_UP' && question.courseId) {
          const course = await getCourseById(question.courseId, { throwOnUnavailable: true });
          const recipient = access.pathContext?.creatorId ?? course?.instructorId;
          if(!recipient)
            throw new QaContextConflictError();
          if(recipient !== actorId)
            await enqueueQaFollowUpCreatedOutbox(tx, { activity_id: activity.id, activity_type: 'REOPENED', question_id: questionId, actor_user_id: actorId, recipient_user_id: recipient, course_id: question.courseId, ...(question.courseVersionId ? { course_version_id: question.courseVersionId } : {}), ...(question.creatorPathId ? { creator_path_id: question.creatorPathId, creator_path_revision: question.creatorPathRevision! } : {}), created_at: activity.createdAt.toISOString() }, String(req.headers['x-trace-id'] || ''));
        }
        if(state === 'FOLLOW_UP' || state === 'PENDING')
          await tx.creatorQuestionRead.updateMany({ where: { questionId, creatorId: { not: actorId } }, data: { isUnread: true } });
        return row;
      });
      return this.qaReply(req, 200, { questionId, state: updated.state, updatedAt: updated.updatedAt, permissions: (await this.getQuestionQaAccess(updated, actorId, actorRole)).permissions }, 'Đã cập nhật trạng thái.');
    }
    catch(error) {
      return this.qaFailure(req, error);
    }
  }

  @Post('api/courses/:courseId/qa/:questionId/moderate')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async moderateQuestion(@Req() req: Request) {
    const res = createResponseAdapter(req);
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const userRole = String(req.user?.userRole || req.headers['x-user-role'] || '').toUpperCase();
    if (userRole !== 'ADMIN') return res.status(403).json({ success: false, code: 403, message: 'Admin only', data: null, trace_id: traceId });
    const reason = String((req.body as { reason?: unknown } | undefined)?.reason || '').trim();
    if (reason.length < 3) return res.status(400).json({ success: false, code: 400, message: 'Moderation reason is required', data: null, trace_id: traceId });
    const updated = await this.prisma.question.updateMany({
      where: { id: req.params.questionId, courseId: req.params.courseId, visibility: 'COURSE', deletedAt: null },
      data: { isHidden: true, hiddenReason: reason },
    });
    if (updated.count === 0) return res.status(404).json({ success: false, code: 404, message: 'Question not found', data: null, trace_id: traceId });
    return res.status(200).json({ success: true, code: 200, message: 'Question hidden', data: { questionId: req.params.questionId, reason }, trace_id: traceId });
  }

  @Get('api/courses/:courseId/faqs')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async listCourseFaqs(@Req() req: Request) {
    const res = createResponseAdapter(req);
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const userId = req.user?.userId || '';
    const userRole = String(req.user?.userRole || req.headers['x-user-role'] || '').toUpperCase();
    const { courseId } = req.params;
    const requestedVersionId = typeof req.query.courseVersionId === 'string' ? req.query.courseVersionId : undefined;
    const lessonId = typeof req.query.lessonId === 'string' ? req.query.lessonId : undefined;

    try {
      const isAdmin = userRole === 'ADMIN';
      let isEditorView = isAdmin;
      let courseVersionId: string | undefined;
      let course: Awaited<ReturnType<typeof getCourseById>> = null;

      if (isAdmin) {
        courseVersionId = requestedVersionId;
      } else if (userRole === 'CREATOR') {
        try {
          course = await getCourseById(courseId, { throwOnUnavailable: true });
        } catch {
          return res.status(503).json({ success: false, code: 503, message: 'Course owner is unavailable; retry FAQ list', data: null, trace_id: traceId });
        }
        if (!course) return res.status(404).json({ success: false, code: 404, message: 'Course not found', data: null, trace_id: traceId });
        if (course.instructorId === userId) {
          isEditorView = true;
          courseVersionId = requestedVersionId || course.activeVersionId || undefined;
        }
      }

      if (!isEditorView) {
        const enrollment = await this.prisma.enrollment.findUnique({ where: { userId_courseId: { userId, courseId } } });
        if (!enrollment || enrollment.revokedAt) {
          return res.status(403).json({ success: false, code: 403, message: 'Cần enrollment đang hiệu lực để xem FAQ', data: null, trace_id: traceId });
        }
        if (!enrollment.courseVersionId) {
          return res.status(409).json({ success: false, code: 409, message: 'Enrollment chưa được pin vào CourseVersion', data: null, trace_id: traceId });
        }
        courseVersionId = enrollment.courseVersionId;
      }

      let faqVersion: CourseVersionInfo | null = null;
      if (courseVersionId) {
        const versionResult = await this.resolveFaqCourseVersion(courseId, courseVersionId, traceId);
        if (versionResult.error) {
          return res.status(versionResult.error.statusCode).json({ success: false, code: versionResult.error.statusCode, message: versionResult.error.message, data: null, trace_id: traceId });
        }
        faqVersion = versionResult.version ?? null;
        if (lessonId && faqVersion && !versionContainsLesson(faqVersion, lessonId)) {
          return res.status(400).json({ success: false, code: 400, message: 'Bài học không thuộc CourseVersion đã chọn', data: null, trace_id: traceId });
        }
      } else if (!isAdmin) {
        return res.status(409).json({ success: false, code: 409, message: 'Course chưa có CourseVersion để đọc FAQ', data: null, trace_id: traceId });
      }

      const where: Record<string, unknown> = { courseId };
      if (courseVersionId) where.courseVersionId = courseVersionId;
      if (lessonId) where.lessonId = lessonId;
      if (!isEditorView) {
        where.isPublished = true;
        where.hiddenAt = null;
      }
      const faqs = await this.prisma.courseFaq.findMany({
        where,
        orderBy: [{ displayOrder: 'asc' }, { createdAt: 'asc' }],
      });
      const withSourceStatus = await this.annotateCourseFaqSources(faqs);
      const visibleFaqs = isEditorView
        ? withSourceStatus
        : withSourceStatus.filter((faq) => faq.sourceAvailable && !faq.hiddenAt);
      return res.status(200).json({
        success: true, code: 200, message: 'Course FAQs fetched',
        data: visibleFaqs.map((faq) => this.toCourseFaqDto(faq, isEditorView)), trace_id: traceId,
      });
    } catch (err) {
      logger.error({ err, courseId, userId, traceId }, 'listCourseFaqs failed');
      return res.status(500).json({ success: false, code: 500, message: 'Internal Server Error', data: null, trace_id: traceId });
    }
  }

  @Post('api/courses/:courseId/faqs')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async createCourseFaq(@Req() req: Request) {
    const res = createResponseAdapter(req);
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const userId = req.user?.userId || '';
    const userRole = String(req.user?.userRole || req.headers['x-user-role'] || '').toUpperCase();
    const { courseId } = req.params;
    const body = (req.body ?? {}) as Record<string, unknown>;
    const commandId = typeof body.commandId === 'string' ? body.commandId : '';
    const courseVersionId = typeof body.courseVersionId === 'string' ? body.courseVersionId : '';
    const question = typeof body.question === 'string' ? body.question.trim() : '';
    const answer = typeof body.answer === 'string' ? body.answer.trim() : '';
    const lessonId = typeof body.lessonId === 'string' && body.lessonId.trim() ? body.lessonId.trim() : null;
    const sourceQuestionId = typeof body.sourceQuestionId === 'string' && body.sourceQuestionId.trim() ? body.sourceQuestionId.trim() : null;
    const sourceAnswerId = typeof body.sourceAnswerId === 'string' && body.sourceAnswerId.trim() ? body.sourceAnswerId.trim() : null;

    if (!isUuid(commandId) || !courseVersionId || question.length < 5 || question.length > 2_000 || answer.length < 5 || answer.length > 10_000
      || (body.lessonId !== undefined && body.lessonId !== null && typeof body.lessonId !== 'string')
      || (body.sourceQuestionId !== undefined && body.sourceQuestionId !== null && typeof body.sourceQuestionId !== 'string')
      || (body.sourceAnswerId !== undefined && body.sourceAnswerId !== null && typeof body.sourceAnswerId !== 'string')) {
      return res.status(400).json({ success: false, code: 400, message: 'FAQ fields or commandId are invalid', data: null, trace_id: traceId });
    }
    if (Boolean(sourceQuestionId) !== Boolean(sourceAnswerId)) {
      return res.status(400).json({ success: false, code: 400, message: 'FAQ source question and answer must be selected together', data: null, trace_id: traceId });
    }

    const authorization = await this.authorizeCourseFaqMutation(courseId, userId, userRole, traceId);
    if (!authorization.allowed) {
      return res.status(authorization.statusCode).json({ success: false, code: authorization.statusCode, message: authorization.message, data: null, trace_id: traceId });
    }

    try {
      const versionResult = await this.resolveFaqCourseVersion(courseId, courseVersionId, traceId);
      if (versionResult.error) {
        return res.status(versionResult.error.statusCode).json({ success: false, code: versionResult.error.statusCode, message: versionResult.error.message, data: null, trace_id: traceId });
      }
      const version = versionResult.version!;
      if (lessonId && !versionContainsLesson(version, lessonId)) {
        return res.status(400).json({ success: false, code: 400, message: 'Bài học không thuộc CourseVersion đã chọn', data: null, trace_id: traceId });
      }
      if (sourceQuestionId && !(await this.validateCourseFaqSource({ courseId, courseVersionId, sourceQuestionId, sourceAnswerId }))) {
        return res.status(409).json({ success: false, code: 409, message: 'Nguồn FAQ không còn hợp lệ trong CourseVersion này', data: null, trace_id: traceId });
      }

      const existing = await this.prisma.courseFaq.findUnique({ where: { clientRequestId: commandId } });
      if (existing) {
        const sameRequest = existing.courseId === courseId && existing.courseVersionId === courseVersionId
          && existing.createdById === userId && existing.question === question && existing.answer === answer
          && existing.lessonId === lessonId && existing.sourceQuestionId === sourceQuestionId && existing.sourceAnswerId === sourceAnswerId;
        if (!sameRequest) return res.status(409).json({ success: false, code: 409, message: 'commandId đã được dùng cho FAQ khác', data: null, trace_id: traceId });
        return res.status(200).json({ success: true, code: 200, message: 'FAQ draft already created', data: this.toCourseFaqDto(existing, true), trace_id: traceId });
      }

      const faq = await this.prisma.$transaction(async (tx) => {
        if (sourceQuestionId) {
          await tx.$queryRaw`SELECT id FROM questions WHERE id = ${sourceQuestionId} FOR UPDATE`;
          const valid = await tx.answer.findFirst({where:{id:sourceAnswerId!,questionId:sourceQuestionId,isOfficialAnswer:true,isHidden:false,deletedAt:null,question:{courseId,courseVersionId,isHidden:false,deletedAt:null}}});
          if (!valid) throw new CourseFaqConflictError('Nguồn FAQ đã thay đổi. Hãy tải lại câu hỏi.');
          const duplicate = await tx.courseFaq.findFirst({where:{courseId,courseVersionId,sourceQuestionId}});
          if (duplicate) throw new CourseFaqConflictError('Câu hỏi này đã có FAQ. Hãy mở kho FAQ để biên tập bản hiện có.');
        }
        const created = await tx.courseFaq.create({
        data: {
          courseId, courseVersionId, lessonId, question, answer,
          sourceQuestionId, sourceAnswerId,
          revision: 0, displayOrder: 0, isPublished: false, clientRequestId: commandId,
          createdById: userId, updatedById: userId,
        },
      });
        if (sourceQuestionId) await tx.qaQuestionActivity.create({data:{questionId:sourceQuestionId,actorId:userId,eventType:'FAQ_DRAFT_CREATED'}});
        return created;
      });
      return res.status(201).json({ success: true, code: 201, message: 'FAQ draft created', data: this.toCourseFaqDto(faq, true), trace_id: traceId });
    } catch (err) {
      if (err instanceof CourseFaqConflictError) return this.qaReply(req,409,null,err.message);
      if (isPrismaUniqueConflict(err)) {
        const replay = await this.prisma.courseFaq.findUnique({ where: { clientRequestId: commandId } });
        if (replay && replay.courseId === courseId && replay.courseVersionId === courseVersionId && replay.createdById === userId
          && replay.question === question && replay.answer === answer && replay.lessonId === lessonId
          && replay.sourceQuestionId === sourceQuestionId && replay.sourceAnswerId === sourceAnswerId) {
          return res.status(200).json({ success: true, code: 200, message: 'FAQ draft already created', data: this.toCourseFaqDto(replay, true), trace_id: traceId });
        }
        return res.status(409).json({ success: false, code: 409, message: 'FAQ draft retry conflicts with an existing command', data: null, trace_id: traceId });
      }
      logger.error({ err, courseId, userId, traceId }, 'createCourseFaq failed');
      return res.status(500).json({ success: false, code: 500, message: 'Internal Server Error', data: null, trace_id: traceId });
    }
  }

  @Put('api/courses/:courseId/faqs/:faqId')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async updateCourseFaq(@Req() req: Request) {
    const res = createResponseAdapter(req);
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const userId = req.user?.userId || '';
    const userRole = String(req.user?.userRole || req.headers['x-user-role'] || '').toUpperCase();
    const { courseId, faqId } = req.params;
    const body = (req.body ?? {}) as Record<string, unknown>;
    const expectedRevision = body.expectedRevision;
    const question = typeof body.question === 'string' ? body.question.trim() : '';
    const answer = typeof body.answer === 'string' ? body.answer.trim() : '';
    const isPublished = body.isPublished;
    const displayOrder = body.displayOrder;

    if (typeof expectedRevision !== 'number' || !Number.isSafeInteger(expectedRevision) || expectedRevision < 0
      || question.length < 5 || question.length > 2_000 || answer.length < 5 || answer.length > 10_000
      || typeof isPublished !== 'boolean' || typeof displayOrder !== 'number' || !Number.isSafeInteger(displayOrder) || displayOrder < 0 || displayOrder > 100_000
      || (body.lessonId !== undefined && body.lessonId !== null && typeof body.lessonId !== 'string')) {
      return res.status(400).json({ success: false, code: 400, message: 'FAQ update fields are invalid', data: null, trace_id: traceId });
    }

    try {
      const faq = await this.prisma.courseFaq.findUnique({ where: { id: faqId } });
      if (!faq || faq.courseId !== courseId) return res.status(404).json({ success: false, code: 404, message: 'FAQ not found', data: null, trace_id: traceId });
      const authorization = await this.authorizeCourseFaqMutation(courseId, userId, userRole, traceId);
      if (!authorization.allowed) {
        return res.status(authorization.statusCode).json({ success: false, code: authorization.statusCode, message: authorization.message, data: null, trace_id: traceId });
      }
      if (faq.hiddenAt && !authorization.isAdmin) {
        return res.status(403).json({ success: false, code: 403, message: 'FAQ đang bị ẩn để kiểm duyệt', data: null, trace_id: traceId });
      }
      const versionResult = await this.resolveFaqCourseVersion(courseId, faq.courseVersionId, traceId);
      if (versionResult.error) {
        return res.status(versionResult.error.statusCode).json({ success: false, code: versionResult.error.statusCode, message: versionResult.error.message, data: null, trace_id: traceId });
      }
      const lessonId = Object.prototype.hasOwnProperty.call(body, 'lessonId')
        ? (typeof body.lessonId === 'string' && body.lessonId.trim() ? body.lessonId.trim() : null)
        : faq.lessonId;
      if (lessonId && !versionContainsLesson(versionResult.version!, lessonId)) {
        return res.status(400).json({ success: false, code: 400, message: 'Bài học không thuộc CourseVersion FAQ này', data: null, trace_id: traceId });
      }
      const sourceQuestionId = Object.prototype.hasOwnProperty.call(body, 'sourceQuestionId')
        ? (typeof body.sourceQuestionId === 'string' && body.sourceQuestionId.trim() ? body.sourceQuestionId.trim() : null)
        : faq.sourceQuestionId;
      const sourceAnswerId = Object.prototype.hasOwnProperty.call(body, 'sourceAnswerId')
        ? (typeof body.sourceAnswerId === 'string' && body.sourceAnswerId.trim() ? body.sourceAnswerId.trim() : null)
        : faq.sourceAnswerId;
      if ((Object.prototype.hasOwnProperty.call(body, 'sourceQuestionId') && body.sourceQuestionId !== null && typeof body.sourceQuestionId !== 'string')
        || (Object.prototype.hasOwnProperty.call(body, 'sourceAnswerId') && body.sourceAnswerId !== null && typeof body.sourceAnswerId !== 'string')
        || Boolean(sourceQuestionId) !== Boolean(sourceAnswerId)) {
        return res.status(400).json({ success: false, code: 400, message: 'FAQ source fields are invalid', data: null, trace_id: traceId });
      }
      const sourceChanged = Object.prototype.hasOwnProperty.call(body, 'sourceQuestionId') || Object.prototype.hasOwnProperty.call(body, 'sourceAnswerId');
      if ((isPublished || sourceChanged) && sourceQuestionId
        && !(await this.validateCourseFaqSource({ courseId, courseVersionId: faq.courseVersionId, sourceQuestionId, sourceAnswerId }))) {
        return res.status(409).json({ success: false, code: 409, message: 'Nguồn FAQ đã bị ẩn, xóa hoặc không thuộc cùng CourseVersion', data: null, trace_id: traceId });
      }

      const now = new Date();
      const changed = await this.prisma.courseFaq.updateMany({
        where: { id: faqId, courseId, revision: expectedRevision },
        data: {
          question, answer, lessonId, sourceQuestionId, sourceAnswerId, displayOrder,
          isPublished,
          ...(isPublished ? { publishedById: userId, publishedAt: now } : {}),
          ...(authorization.isAdmin && faq.hiddenAt ? { hiddenById: null, hiddenAt: null, hiddenReason: null } : {}),
          updatedById: userId,
          revision: { increment: 1 },
        },
      });
      if (changed.count === 0) {
        return res.status(409).json({ success: false, code: 409, message: 'FAQ revision đã thay đổi. Hãy tải bản máy chủ để đối chiếu; nội dung đang sửa vẫn được giữ ở trình duyệt.', data: null, trace_id: traceId });
      }
      const updated = await this.prisma.courseFaq.findUnique({ where: { id: faqId } });
      if (!updated) return res.status(409).json({ success: false, code: 409, message: 'FAQ vừa thay đổi; hãy tải lại trước khi tiếp tục.', data: null, trace_id: traceId });
      return res.status(200).json({ success: true, code: 200, message: 'FAQ updated', data: this.toCourseFaqDto(updated, true), trace_id: traceId });
    } catch (err) {
      logger.error({ err, courseId, faqId, userId, traceId }, 'updateCourseFaq failed');
      return res.status(500).json({ success: false, code: 500, message: 'Internal Server Error', data: null, trace_id: traceId });
    }
  }

  @Post('api/courses/:courseId/faqs/:faqId/reports')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async reportCourseFaq(@Req() req: Request) {
    const res = createResponseAdapter(req);
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const userId = req.user?.userId || '';
    const { courseId, faqId } = req.params;
    const body = (req.body ?? {}) as Record<string, unknown>;
    const reason = typeof body.reason === 'string' ? body.reason.trim() : '';
    const idempotencyKey = typeof body.idempotencyKey === 'string' ? body.idempotencyKey : '';
    if (reason.length < 3 || reason.length > 2_000 || !isUuid(idempotencyKey)) {
      return res.status(400).json({ success: false, code: 400, message: 'Lý do và idempotencyKey không hợp lệ', data: null, trace_id: traceId });
    }

    try {
      const enrollment = await this.prisma.enrollment.findUnique({ where: { userId_courseId: { userId, courseId } } });
      if (!enrollment || enrollment.revokedAt) {
        return res.status(403).json({ success: false, code: 403, message: 'Cần enrollment đang hiệu lực để báo cáo FAQ', data: null, trace_id: traceId });
      }
      if (!enrollment.courseVersionId) {
        return res.status(409).json({ success: false, code: 409, message: 'Enrollment chưa được pin vào CourseVersion', data: null, trace_id: traceId });
      }
      const versionResult = await this.resolveFaqCourseVersion(courseId, enrollment.courseVersionId, traceId);
      if (versionResult.error) {
        return res.status(versionResult.error.statusCode).json({ success: false, code: versionResult.error.statusCode, message: versionResult.error.message, data: null, trace_id: traceId });
      }
      const faq = await this.prisma.courseFaq.findUnique({ where: { id: faqId } });
      if (!faq || faq.courseId !== courseId || faq.courseVersionId !== enrollment.courseVersionId || !faq.isPublished || faq.hiddenAt) {
        return res.status(404).json({ success: false, code: 404, message: 'FAQ not found', data: null, trace_id: traceId });
      }
      const [withSourceStatus] = await this.annotateCourseFaqSources([faq]);
      if (!withSourceStatus.sourceAvailable) {
        return res.status(404).json({ success: false, code: 404, message: 'FAQ source is unavailable', data: null, trace_id: traceId });
      }

      const duplicate = await this.prisma.courseFaqReport.findUnique({ where: { faqId_reporterId: { faqId, reporterId: userId } } });
      if (duplicate) {
        return res.status(200).json({ success: true, code: 200, message: 'FAQ report already recorded', data: { id: duplicate.id, status: duplicate.status }, trace_id: traceId });
      }
      const report = await this.prisma.courseFaqReport.create({
        data: { faqId, reporterId: userId, reason, idempotencyKey },
      });
      return res.status(201).json({ success: true, code: 201, message: 'FAQ report submitted', data: { id: report.id, status: report.status }, trace_id: traceId });
    } catch (err) {
      if (isPrismaUniqueConflict(err)) {
        const duplicate = await this.prisma.courseFaqReport.findUnique({ where: { faqId_reporterId: { faqId, reporterId: userId } } });
        if (duplicate) return res.status(200).json({ success: true, code: 200, message: 'FAQ report already recorded', data: { id: duplicate.id, status: duplicate.status }, trace_id: traceId });
      }
      logger.error({ err, courseId, faqId, userId, traceId }, 'reportCourseFaq failed');
      return res.status(500).json({ success: false, code: 500, message: 'Internal Server Error', data: null, trace_id: traceId });
    }
  }

  @Get('api/admin/course-faq-reports')
  @UseGuards(AuthGuard, ActiveAccountGuard, AdminGuard)
  async listCourseFaqReports(@Req() req: Request) {
    const res = createResponseAdapter(req);
    const traceId = (req.headers['x-trace-id'] as string) || '';
    try {
      const reports = await this.prisma.courseFaqReport.findMany({
        where: { status: 'OPEN' },
        include: { faq: { select: {
          id: true, courseId: true, courseVersionId: true, lessonId: true, question: true, answer: true,
          revision: true, displayOrder: true, isPublished: true, hiddenAt: true,
        } } },
        orderBy: { createdAt: 'asc' },
      });
      return res.status(200).json({
        success: true, code: 200, message: 'FAQ moderation reports fetched',
        data: reports.map((report: any) => ({
          id: report.id, faqId: report.faqId, reason: report.reason,
          status: report.status, createdAt: report.createdAt,
          faq: {
            id: report.faq.id, courseId: report.faq.courseId, courseVersionId: report.faq.courseVersionId,
            lessonId: report.faq.lessonId, question: report.faq.question, answer: report.faq.answer,
            revision: report.faq.revision, displayOrder: report.faq.displayOrder,
            isPublished: report.faq.isPublished, isHidden: Boolean(report.faq.hiddenAt),
          },
        })), trace_id: traceId,
      });
    } catch (err) {
      logger.error({ err, traceId }, 'listCourseFaqReports failed');
      return res.status(500).json({ success: false, code: 500, message: 'Internal Server Error', data: null, trace_id: traceId });
    }
  }

  @Patch('api/admin/course-faq-reports/:reportId')
  @UseGuards(AuthGuard, ActiveAccountGuard, AdminGuard)
  async resolveCourseFaqReport(@Req() req: Request) {
    const res = createResponseAdapter(req);
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const userId = req.user?.userId || '';
    const { reportId } = req.params;
    const body = (req.body ?? {}) as Record<string, unknown>;
    const action = body.action;
    const reason = typeof body.reason === 'string' ? body.reason.trim() : '';
    const expectedRevision = typeof body.expectedRevision === 'number' ? body.expectedRevision : undefined;
    if ((action !== 'HIDE' && action !== 'DISMISS') || reason.length < 3 || reason.length > 2_000
      || (action === 'HIDE' && (typeof expectedRevision !== 'number' || !Number.isSafeInteger(expectedRevision) || expectedRevision < 0))) {
      return res.status(400).json({ success: false, code: 400, message: 'Moderation action, reason or revision is invalid', data: null, trace_id: traceId });
    }

    try {
      const report = await this.prisma.courseFaqReport.findUnique({ where: { id: reportId }, include: { faq: true } });
      if (!report || report.status !== 'OPEN') {
        return res.status(404).json({ success: false, code: 404, message: 'Open FAQ report not found', data: null, trace_id: traceId });
      }
      const result = await this.prisma.$transaction(async (tx) => {
        if (action === 'HIDE') {
          const hidden = await tx.courseFaq.updateMany({
            where: { id: report.faqId, revision: expectedRevision, hiddenAt: null },
            data: {
              isPublished: false, hiddenById: userId, hiddenAt: new Date(), hiddenReason: reason,
              updatedById: userId, revision: { increment: 1 },
            },
          });
          if (hidden.count === 0) throw new CourseFaqConflictError('FAQ revision changed or it was already moderated');
        }
        const updated = await tx.courseFaqReport.updateMany({
          where: { id: reportId, status: 'OPEN' },
          data: { status: action === 'HIDE' ? 'RESOLVED' : 'DISMISSED', resolvedById: userId, resolvedAt: new Date(), resolutionReason: reason },
        });
        if (updated.count === 0) throw new CourseFaqConflictError('FAQ report was already resolved');
        return { reportId, faqId: report.faqId, status: action === 'HIDE' ? 'RESOLVED' : 'DISMISSED' };
      });
      return res.status(200).json({ success: true, code: 200, message: 'FAQ report resolved', data: result, trace_id: traceId });
    } catch (err) {
      if (err instanceof CourseFaqConflictError) {
        return res.status(409).json({ success: false, code: 409, message: err.message, data: null, trace_id: traceId });
      }
      logger.error({ err, reportId, traceId }, 'resolveCourseFaqReport failed');
      return res.status(500).json({ success: false, code: 500, message: 'Internal Server Error', data: null, trace_id: traceId });
    }
  }
}

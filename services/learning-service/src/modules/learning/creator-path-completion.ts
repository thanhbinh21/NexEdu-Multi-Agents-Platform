import { randomUUID } from 'node:crypto';
import { logger } from '@lms/logger';
import { hashEvidence } from '@lms/nestjs-common';
import type { Prisma } from '../../generated/prisma/index.js';
import type { PrismaService } from '../../prisma/prisma.service.js';
import { getUserDisplayName } from '../../infrastructure/clients/auth-client.js';
import { getCreatorPathPurchaseManifest } from '../../infrastructure/clients/course-client.js';
import { getPaymentCreatorPathOrderTitle } from '../../infrastructure/clients/payment-client.js';
import { enqueueCertificateIssuedOutbox } from '../../infrastructure/messaging/outbox.js';
import { generateCertificateNumber } from './completion-evaluator.js';

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

export class CreatorPathCompletion {
  constructor(private readonly prisma: PrismaService) {}

  async creatorPathLearningState(userId: string, pathId: string, pathRevision?: number) {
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
    if (!Array.isArray(rawEntries) || !learningMode || !contentOrderCandidate || !entries
      || entries.length !== rawEntries.length || entries.length !== contentOrderCandidate.length || contentOrderCandidate.length < 1 || contentOrderCandidate.length > 200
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

  async ensureCreatorPathCertificate(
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
    const findIssuedCertificate = () => this.prisma.certificate.findFirst({
      where: { userId, creatorPathId: state.registration.pathId, certificateType: 'CREATOR_PATH', status: 'ISSUED' },
      orderBy: [{ issuedAt: 'asc' }, { createdAt: 'asc' }, { id: 'asc' }],
    });
    const existing = await findIssuedCertificate();
    if (existing) return existing;
    const existingRevision = await this.prisma.certificate.findUnique({ where: { userId_creatorPathId_creatorPathRevision: uniquePathRevision } });
    if (existingRevision) return existingRevision;
    const hasCompletionEvidence = state.contentOrder.length > 0
      && state.completedContentIds.length === state.contentOrder.length
      && state.completionEvidence.length === state.contentOrder.length;
    if (!hasCompletionEvidence) return null;

    const legacyFallbackPathTitle = 'Lộ trình Creator';
    const fallbackPathTitle = `${legacyFallbackPathTitle} · ${state.registration.pathId.slice(0, 8)}`;
    const snapshotTitle = typeof state.snapshot.pathTitle === 'string' && state.snapshot.pathTitle.trim()
      ? state.snapshot.pathTitle.trim().slice(0, 300)
      : null;
    const snapshotSlug = typeof state.snapshot.pathSlug === 'string' && /^[A-Za-z0-9._~-]{1,160}$/.test(state.snapshot.pathSlug)
      ? state.snapshot.pathSlug
      : null;
    const paymentTitle = !snapshotTitle && state.registration.sourceOrderId
      ? await getPaymentCreatorPathOrderTitle({
        orderId: state.registration.sourceOrderId,
        userId,
        creatorPathId: state.registration.pathId,
        traceId,
      })
      : null;
    const needsCatalog = (!snapshotTitle && !paymentTitle)
      || !snapshotSlug;
    const catalog = needsCatalog ? await getCreatorPathPurchaseManifest(state.registration.pathId) : null;
    const pathTitle = snapshotTitle
      ?? paymentTitle
      ?? catalog?.title
      ?? fallbackPathTitle;
    const pathSlug = snapshotSlug ?? catalog?.pathSlug ?? null;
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
        const winner = await findIssuedCertificate();
        if (winner) return winner;
        const sameRevision = await this.prisma.certificate.findUnique({ where: { userId_creatorPathId_creatorPathRevision: uniquePathRevision } });
        if (sameRevision) return sameRevision;
      }
      throw error;
    }
  }

  async reconcile(userId: string, traceId: string, content?: { courseId: string; courseVersionId: string }) {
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
      const matchesPinnedContent = !content || registration.manifest.entries.some((value) => isRecord(value)
        && value.contentId === content.courseId
        && value.learnedCourseVersionId === content.courseVersionId);
      if (!matchesPinnedContent) continue;

      try {
        const state = await this.creatorPathLearningState(userId, registration.pathId, registration.pathRevision);
        if (state) await this.ensureCreatorPathCertificate(userId, traceId, state);
      } catch {
        logger.warn({ event: 'creator_path_certificate.issue_failed', traceId }, 'Creator Path certificate could not be issued');
      }
    }
  }
}

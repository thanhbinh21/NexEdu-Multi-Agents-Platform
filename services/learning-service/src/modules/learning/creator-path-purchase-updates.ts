import { createHash } from 'node:crypto';
import { ServiceUnavailableException } from '@nestjs/common';
import { parseCreatorContentDocument } from '@lms/types';
import type { PrismaService } from '../../prisma/prisma.service.js';
import type { Prisma } from '../../generated/prisma/index.js';
import { getCourseVersionById, getCreatorPathPurchaseManifest } from '../../infrastructure/clients/course-client.js';
import { getPaymentCreatorPathOrderProof } from '../../infrastructure/clients/payment-client.js';
import { enqueueEnrollmentCreatedOutbox } from '../../infrastructure/messaging/outbox.js';

const UPDATE_TRANSACTION_TIMEOUT_MS = 15_000;
const VERSION_READ_CONCURRENCY = 4;
const unavailable = () => new ServiceUnavailableException('Chưa thể cập nhật quyền học của lộ trình. Hãy thử lại sau.');

/** Add published Path updates without modifying the original purchase or learner pins. */
export async function syncPurchasedCreatorPathUpdates(
  prisma: PrismaService,
  input: { userId: string; pathId: string; traceId: string },
): Promise<void> {
  const original = await prisma.creatorPathEnrollmentManifest.findFirst({
    where: { userId: input.userId, pathId: input.pathId, sourceOrderId: { not: null } },
    orderBy: { createdAt: 'desc' },
  });
  // Trial enrollments and free registrations are not evidence of a paid Path.
  if (!original?.sourceOrderId) return;
  const orderId = original.sourceOrderId;
  const catalog = await getCreatorPathPurchaseManifest(input.pathId, { throwOnUnavailable: true });
  if (!catalog || catalog.pathId !== input.pathId || catalog.pathRevision <= original.pathRevision) return;
  if (!catalog.contents.length || catalog.contents.some(entry => !entry.available || !entry.courseVersionId)) return;

  const publicationHash = createHash('sha256').update(JSON.stringify({
    pathId: catalog.pathId, revision: catalog.pathRevision, fingerprint: catalog.pathFingerprint,
    contentOrder: catalog.contentOrder,
  })).digest('hex');
  const requestPrefix = `path-update:${original.id}:`;
  const requestKey = `${requestPrefix}${publicationHash}`;
  if (await prisma.creatorPathEnrollmentManifest.findUnique({ where: { requestKey } })) return;

  const proof = await getPaymentCreatorPathOrderProof({
    orderId, userId: input.userId, creatorPathId: input.pathId, traceId: input.traceId,
  });
  if (!proof.ok) {
    if (proof.status === 404) return;
    throw unavailable();
  }
  if (proof.data.orderId !== orderId || proof.data.userId !== input.userId
    || proof.data.creatorPathId !== input.pathId || proof.data.status !== 'COMPLETED'
    || proof.data.authoritative !== true) throw unavailable();

  // Verify exact published snapshots before writing any new entitlement.
  const versions: Array<Awaited<ReturnType<typeof getCourseVersionById>>> = [];
  for (let index = 0; index < catalog.contents.length; index += VERSION_READ_CONCURRENCY) {
    versions.push(...await Promise.all(catalog.contents.slice(index, index + VERSION_READ_CONCURRENCY)
      .map(entry => getCourseVersionById(entry.courseVersionId!))));
  }
  if (!versions.every((version, index) => {
    const entry = catalog.contents[index];
    if (!version || version.id !== entry.courseVersionId || version.courseId !== entry.contentId
      || !['PUBLISHED', 'RETIRED'].includes(version.status)) return false;
    try { parseCreatorContentDocument(version.creatorContentDocument); return true; }
    catch { return false; }
  })) throw unavailable();

  try {
    await prisma.$transaction(async tx => {
      // Refund takes the same original-purchase lock. After it commits, a stale
      // pre-refund Payment proof cannot recreate access from a revoked source.
      await tx.$queryRaw`SELECT id FROM "creator_path_enrollment_manifests" WHERE id = ${original.id} FOR UPDATE`;
      const revoked = await tx.enrollmentEntitlementSource.findFirst({
        where: { sourceType: 'PATH_ORDER', sourceId: orderId, revokedAt: { not: null } },
        select: { id: true },
      });
      if (revoked) return;
      if (await tx.creatorPathEnrollmentManifest.findUnique({ where: { requestKey } })) return;
      const latestUpdate = await tx.creatorPathEnrollmentManifest.findFirst({
        where: { userId: input.userId, pathId: input.pathId, requestKey: { startsWith: requestPrefix } },
        orderBy: { pathRevision: 'desc' }, select: { pathRevision: true },
      });
      if (latestUpdate && latestUpdate.pathRevision > catalog.pathRevision) return;

      const entries: Array<Record<string, unknown>> = [];
      const grantedAt = new Date();
      for (const content of catalog.contents) {
        await tx.$queryRaw`SELECT id FROM "enrollments" WHERE user_id = ${input.userId} AND course_id = ${content.contentId} FOR UPDATE`;
        const current = await tx.enrollment.findUnique({
          where: { userId_courseId: { userId: input.userId, courseId: content.contentId } },
        });
        const retained = current && !current.revokedAt;
        if (retained && !current.courseVersionId) throw unavailable();
        const enrollment = retained ? current : current
          ? await tx.enrollment.update({
            where: { id: current.id },
            data: { courseVersionId: content.courseVersionId!, orderId: null, enrolledAt: grantedAt, revokedAt: null, revocationReason: null },
          })
          : await tx.enrollment.create({ data: {
            userId: input.userId, courseId: content.contentId, courseVersionId: content.courseVersionId!,
            orderId: null, enrolledAt: grantedAt,
          } });
        const existingSource = await tx.enrollmentEntitlementSource.findFirst({
          where: { enrollmentId: enrollment.id, sourceType: 'PATH_ORDER', sourceId: orderId },
          select: { sourceLineId: true },
        });
        const sourceLineId = existingSource?.sourceLineId ?? `path-update:${content.contentId}`;
        if (!existingSource) {
          await tx.enrollmentEntitlementSource.create({ data: {
            enrollmentId: enrollment.id, sourceType: 'PATH_ORDER', sourceId: orderId, sourceLineId,
            courseVersionId: enrollment.courseVersionId, grantedAt,
          } });
        }
        if (!retained) {
          await enqueueEnrollmentCreatedOutbox(tx, {
            user_id: input.userId, course_id: content.contentId, course_version_id: content.courseVersionId!,
            order_id: orderId, creator_path_id: input.pathId, enrolled_at: grantedAt.toISOString(),
          }, input.traceId, original.id);
        }
        entries.push({
          contentId: content.contentId, requestedCourseVersionId: content.courseVersionId,
          learnedCourseVersionId: enrollment.courseVersionId, accessAtPurchase: 'GRANTED',
          source: { kind: 'PATH_ORDER', id: orderId, lineId: sourceLineId },
        });
      }
      await tx.creatorPathEnrollmentManifest.create({ data: {
        requestKey, requestHash: publicationHash, userId: input.userId, pathId: input.pathId,
        pathRevision: catalog.pathRevision, pathFingerprint: catalog.pathFingerprint,
        // sourceOrderId is unique on the immutable original receipt. Link this
        // additive receipt through JSON instead of replacing that original row.
        sourceOrderId: null,
        manifest: {
          pathId: input.pathId, pathRevision: catalog.pathRevision, pathFingerprint: catalog.pathFingerprint,
          sourceOrderId: orderId, parentManifestId: original.id, updateKind: 'PURCHASE_PUBLICATION_UPDATE',
          pathTitle: catalog.title, pathSlug: catalog.pathSlug,
          learningMode: catalog.learningMode ?? 'FREE', contentOrder: catalog.contentOrder, entries,
        } as Prisma.InputJsonValue,
      } });
    }, { timeout: UPDATE_TRANSACTION_TIMEOUT_MS });
  } catch (error) {
    if (error && typeof error === 'object' && 'code' in error && error.code === 'P2002'
      && await prisma.creatorPathEnrollmentManifest.findUnique({ where: { requestKey } })) return;
    throw unavailable();
  }
}

import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { GOVERNANCE_POLICY_VERSION, createGovernanceCommand, hashEvidence } from '@lms/nestjs-common';
import type { CourseStatus, Prisma } from '../../../generated/prisma/index.js';
import { PrismaService } from '../../../infrastructure/database/prisma.service.js';

@Injectable()
export class AdminModerationService {
  constructor(private readonly prisma: PrismaService) {}

  applyCourseModeration(input: {
    id: string;
    previousStatus: CourseStatus;
    nextStatus: 'PUBLISHED' | 'ARCHIVED';
    reinstate: boolean;
    reason: string;
    commandId: string;
    actorId: string;
    actorRole: string;
    traceId: string;
  }) {
    const command = createGovernanceCommand({
      commandId: input.commandId,
      idempotencyKey: input.commandId,
      command: input.reinstate ? 'course.reinstate' : 'course.remove_from_discovery',
      actorId: input.actorId,
      actorRole: input.actorRole,
      reason: input.reason,
      traceId: input.traceId,
      evidenceRefs: [`course:${input.id}`],
    });
    return this.prisma.$transaction(async (tx: Prisma.TransactionClient) => {
      const lockedCourses = await tx.$queryRaw<Array<{
        id: string;
        creator_resource_kind: string;
        creator_deleted_at: Date | null;
      }>>`SELECT id, creator_resource_kind, creator_deleted_at FROM courses WHERE id = ${input.id} FOR UPDATE`;
      const lockedCourse = lockedCourses[0];
      if (!lockedCourse) throw new NotFoundException('Course not found');
      if (input.reinstate && lockedCourse.creator_resource_kind === 'CONTENT' && lockedCourse.creator_deleted_at != null) {
        throw new ConflictException('Deleted Creator Content cannot be reinstated');
      }

      const updated = await tx.course.update({
        where: { id: input.id },
        data: input.reinstate
          ? {
              status: 'PUBLISHED', discoveryStatus: 'VISIBLE', saleStatus: 'OPEN', servingStatus: 'AVAILABLE',
              moderationVersion: { increment: 1 }, moderationReason: input.reason,
            }
          : {
              status: 'ARCHIVED', discoveryStatus: 'REMOVED', saleStatus: 'STOPPED', servingStatus: 'AVAILABLE',
              moderationVersion: { increment: 1 }, moderationReason: input.reason,
            },
      });
      await tx.courseModerationAction.create({
        data: {
          courseId: input.id,
          actorId: input.actorId,
          actorRole: input.actorRole,
          fromStatus: input.previousStatus,
          toStatus: input.nextStatus,
          reason: input.reason,
          commandId: command.commandId,
          action: input.reinstate ? 'REINSTATE' : 'REMOVE_FROM_DISCOVERY',
          policyVersion: command.policyVersion,
          evidenceHash: hashEvidence({ courseId: input.id, previousStatus: input.previousStatus, nextStatus: input.nextStatus, reason: input.reason }),
          traceId: input.traceId,
        },
      });
      return updated;
    }, { isolationLevel: 'Serializable' });
  }

  applyReviewModeration(input: {
    id: string;
    isFlagged: boolean;
    existingStatus: string;
    reason: string;
    commandId: string;
    actorId: string;
    actorRole: string;
    traceId: string;
  }) {
    const nextStatus = input.isFlagged ? 'HIDDEN' : 'VISIBLE';
    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.review.update({
        where: { id: input.id },
        data: {
          isFlagged: input.isFlagged,
          moderationStatus: nextStatus,
          moderationVersion: { increment: 1 },
          moderationReason: input.reason,
          hiddenAt: input.isFlagged ? new Date() : null,
        },
        select: { id: true, courseId: true, isFlagged: true, moderationStatus: true, moderationVersion: true },
      });
      await tx.reviewModerationAction.create({
        data: {
          reviewId: input.id,
          commandId: input.commandId,
          action: input.isFlagged ? 'HIDE' : 'REINSTATE',
          fromStatus: input.existingStatus,
          toStatus: nextStatus,
          actorId: input.actorId,
          actorRole: input.actorRole,
          reason: input.reason,
          policyVersion: GOVERNANCE_POLICY_VERSION,
          evidenceHash: hashEvidence({ reviewId: input.id, fromStatus: input.existingStatus, toStatus: nextStatus, reason: input.reason }),
          traceId: input.traceId,
        },
      });
      return updated;
    });
  }
}

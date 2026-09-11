import { Controller, Post, Req, Res, UseGuards, UseInterceptors } from '@nestjs/common';
import { z } from 'zod';
import { AuthGuard } from '@lms/nestjs-common';
import type { Request, Response } from '../common/http.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { FoundationFeatureInterceptor } from './foundation.controller.js';

function traceId(req: Request): string {
  return String(req.headers['x-trace-id'] || '');
}

function userId(req: Request): string {
  return String(req.user?.userId || req.headers['x-user-id'] || '');
}

function userRole(req: Request): string {
  return String(req.user?.userRole || req.headers['x-user-role'] || 'LEARNER').toUpperCase();
}

const heartbeatSchema = z.object({
  targetType: z.enum(['UNIT', 'PRACTICAL_TASK', 'RETRIEVAL', 'PRACTICAL_REVIEW']),
  targetId: z.string().trim().min(1).max(160),
  goalPlanId: z.string().trim().min(1).max(160).optional(),
  activeSeconds: z.number().int().min(1).max(60).default(30),
  visible: z.boolean(),
  interacted: z.boolean(),
  clientTimestamp: z.string().datetime().optional(),
  clientSessionId: z.string().trim().min(1).max(120).optional(),
  clientOperationId: z.string().trim().min(1).max(120).optional(),
});

const exposureSchema = z.object({
  targetType: z.enum(['UNIT', 'PRACTICAL_TASK', 'RETRIEVAL']),
  targetId: z.string().trim().min(1).max(160),
  goalPlanId: z.string().trim().min(1).max(160).optional(),
  packVersionId: z.string().trim().min(1).max(160).optional(),
  unitKey: z.string().trim().min(1).max(160).optional(),
  renderedAt: z.string().datetime().optional(),
});

export const MAX_HEARTBEAT_INTERVAL_SECONDS = 30;

@Controller('api/observations')
@UseInterceptors(FoundationFeatureInterceptor)
export class ObservationController {
  constructor(private readonly prisma: PrismaService) {}

  @Post('heartbeat')
  @UseGuards(AuthGuard)
  async recordHeartbeat(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const trace = traceId(req);
    const actorId = userId(req);
    if (!actorId) return res.status(401).json({ success: false, code: 401, message: 'Unauthorized', data: null, trace_id: trace });

    const parsed = heartbeatSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        code: 400,
        message: parsed.error.issues[0]?.message || 'Invalid heartbeat payload',
        data: null,
        trace_id: trace,
      });
    }

    const { targetType, targetId, visible, interacted, clientTimestamp, clientSessionId, clientOperationId } = parsed.data;

    // Effort policy: only record active time when tab is visible AND user interacted in recent window
    if (!visible || !interacted) {
      return res.status(200).json({
        success: true,
        code: 200,
        message: 'Heartbeat acknowledged without effort increment (inactive/hidden)',
        data: { recorded: false, reason: 'INACTIVE_OR_HIDDEN' },
        trace_id: trace,
      });
    }

    const role = userRole(req);
    const isReviewerRole = role === 'CREATOR' || role === 'INSTRUCTOR' || role === 'ADMIN';

    try {
      let goalPlanId = parsed.data.goalPlanId;
      if (!goalPlanId && !isReviewerRole) {
        const activePlan = await this.prisma.goalPlan.findFirst({
          where: { userId: actorId, status: 'ACTIVE' },
          select: { id: true },
        });
        goalPlanId = activePlan?.id;
      }

      // 1. Authorization & Target Validation (18-A2, M17-03)
      // A. Reviewer authorization check
      if (targetType === 'PRACTICAL_REVIEW') {
        if (!isReviewerRole) {
          return res.status(403).json({
            success: false,
            code: 403,
            message: 'Forbidden: Only reviewers can record practical review effort',
            data: null,
            trace_id: trace,
          });
        }
        // Verify submission exists and reviewer is not author
        const submission = await this.prisma.practicalSubmission.findUnique({
          where: { id: targetId },
          select: { id: true, userId: true },
        });
        if (!submission) {
          return res.status(404).json({
            success: false,
            code: 404,
            message: 'Practical submission not found',
            data: null,
            trace_id: trace,
          });
        }
        if (submission.userId === actorId) {
          return res.status(403).json({
            success: false,
            code: 403,
            message: 'Reviewers cannot record review effort on their own submissions',
            data: null,
            trace_id: trace,
          });
        }
      } else {
        // B. Creator preview check: Finding 14 - check activePlan before deciding preview mode
        if (isReviewerRole && !goalPlanId) {
          const activePlan = await this.prisma.goalPlan.findFirst({
            where: { userId: actorId, status: 'ACTIVE' },
            select: { id: true },
          });
          if (activePlan) {
            goalPlanId = activePlan.id;
          } else {
            return res.status(200).json({
              success: true,
              code: 200,
              message: 'Creator preview mode acknowledged without recording learner effort',
              data: { recorded: false, reason: 'CREATOR_PREVIEW' },
              trace_id: trace,
            });
          }
        }

        // C. Learner goal plan ownership check
        if (goalPlanId) {
          const goalPlan = await this.prisma.goalPlan.findUnique({
            where: { id: goalPlanId },
            select: { id: true, userId: true },
          });
          if (!goalPlan || goalPlan.userId !== actorId) {
            return res.status(403).json({
              success: false,
              code: 403,
              message: 'Forbidden: Goal plan does not belong to actor',
              data: null,
              trace_id: trace,
            });
          }
        }

        // D. Spaced retrieval ownership check
        if (targetType === 'RETRIEVAL') {
          const retrievalItem = await this.prisma.spacedReviewItem.findUnique({
            where: { id: targetId },
            select: { id: true, userId: true },
          });
          if (!retrievalItem || retrievalItem.userId !== actorId) {
            return res.status(403).json({
              success: false,
              code: 403,
              message: 'Forbidden: Retrieval item does not belong to actor',
              data: null,
              trace_id: trace,
            });
          }
        }
      }

      const now = new Date();
      // Clamped active time: max 30s per interval
      const activeSeconds = Math.min(MAX_HEARTBEAT_INTERVAL_SECONDS, parsed.data.activeSeconds);

      // 2. Server-derived 30-second time bucket (18-A2, M17-03):
      // Client cannot dictate bucketIndex. Dedupe key binds to actor and time bucket to coalesce multi-tab inflation!
      const timeBucket = Math.floor(now.getTime() / (MAX_HEARTBEAT_INTERVAL_SECONDS * 1000));
      const isReviewer = isReviewerRole && targetType === 'PRACTICAL_REVIEW';
      const eventType = isReviewer ? 'REVIEW_EFFORT_HEARTBEAT' : 'EFFORT_HEARTBEAT';
      // Scope the replay guard to the active goal. A learner switching goals
      // during one server bucket must not have the second context discarded.
      const goalScope = goalPlanId || 'none';
      const dedupeKey = `effort:${actorId}:${goalScope}:${eventType}:${timeBucket}`;

      // Replay / duplicate does NOT overwrite historical observation (18-A2, M17-03)
      const event = await this.prisma.learningJourneyEvent.upsert({
        where: { dedupeKey },
        update: {},
        create: {
          userId: actorId,
          goalPlanId: goalPlanId ?? null,
          eventType,
          entityType: targetType,
          entityId: targetId,
          dedupeKey,
          occurredAt: now,
          metadata: {
            actorRole: isReviewer ? 'REVIEWER' : 'LEARNER',
            targetType,
            targetId,
            activeSeconds,
            clientReportedVisibility: true,
            clientReportedInteraction: true,
            clientTimestamp: clientTimestamp ?? null,
            clientSessionId: clientSessionId ?? null,
            clientOperationId: clientOperationId ?? null,
          },
        },
      });

      return res.status(200).json({
        success: true,
        code: 200,
        message: 'Heartbeat recorded',
        data: {
          recorded: true,
          eventId: event.id,
          activeSeconds,
          timeBucket,
          eventType,
        },
        trace_id: trace,
      });
    } catch {
      return res.status(500).json({
        success: false,
        code: 500,
        message: 'Failed to record heartbeat observation',
        data: null,
        trace_id: trace,
      });
    }
  }

  @Post('exposure')
  @UseGuards(AuthGuard)
  async recordExposure(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const trace = traceId(req);
    const actorId = userId(req);
    if (!actorId) return res.status(401).json({ success: false, code: 401, message: 'Unauthorized', data: null, trace_id: trace });

    const parsed = exposureSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        code: 400,
        message: parsed.error.issues[0]?.message || 'Invalid exposure payload',
        data: null,
        trace_id: trace,
      });
    }

    const { targetType, targetId, unitKey, packVersionId, renderedAt } = parsed.data;

    try {
      // Finding 11: Resolve goalPlanId before generating dedupeKey
      let goalPlanId = parsed.data.goalPlanId;
      if (!goalPlanId) {
        const activePlan = await this.prisma.goalPlan.findFirst({
          where: { userId: actorId, status: 'ACTIVE' },
          select: { id: true },
        });
        goalPlanId = activePlan?.id;
      } else {
        // Verify goal plan ownership (18-A2, R18-05)
        const goalPlan = await this.prisma.goalPlan.findUnique({
          where: { id: goalPlanId },
          select: { id: true, userId: true },
        });
        if (!goalPlan || goalPlan.userId !== actorId) {
          return res.status(403).json({
            success: false,
            code: 403,
            message: 'Forbidden: Goal plan does not belong to actor',
            data: null,
            trace_id: trace,
          });
        }
      }

      const now = new Date();
      const hourBucket = Math.floor(now.getTime() / (3600 * 1000));
      const goalScope = goalPlanId || 'none';
      const dedupeKey = `exposure:${actorId}:${goalScope}:${targetType}:${targetId}:${hourBucket}`;

      const event = await this.prisma.learningJourneyEvent.upsert({
        where: { dedupeKey },
        update: {},
        create: {
          userId: actorId,
          goalPlanId: goalPlanId ?? null,
          eventType: 'CONTENT_EXPOSURE',
          entityType: targetType,
          entityId: targetId,
          dedupeKey,
          occurredAt: now,
          metadata: {
            unitKey: unitKey ?? null,
            packVersionId: packVersionId ?? null,
            renderedAt: renderedAt ?? now.toISOString(),
          },
        },
      });

      return res.status(200).json({
        success: true,
        code: 200,
        message: 'Exposure recorded',
        data: {
          recorded: true,
          eventId: event.id,
          targetType,
          targetId,
        },
        trace_id: trace,
      });
    } catch {
      return res.status(500).json({
        success: false,
        code: 500,
        message: 'Failed to record content exposure',
        data: null,
        trace_id: trace,
      });
    }
  }
}

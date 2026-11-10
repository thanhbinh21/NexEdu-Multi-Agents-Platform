import { Controller, Get, Req, Res, UseGuards } from '@nestjs/common';
import { AdminGuard, AuthGuard } from '@lms/nestjs-common';
import type { ApiResponse } from '@lms/types';
import type { Request, Response } from '../../common/http.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { buildMetricSnapshot } from './learning-journey.js';
import { ActiveAccountGuard } from '../../common/auth/active-account.guard.js';

type Metric = ReturnType<typeof buildMetricSnapshot>;

function parseDate(value: unknown, fallback: Date): Date {
  const parsed = new Date(String(value || ''));
  return Number.isNaN(parsed.getTime()) ? fallback : parsed;
}

function eventEnrollmentId(event: { eventType: string; entityId?: string | null; metadata?: unknown }): string | null {
  if (event.eventType === 'ENROLLMENT_ACTIVATED' || event.eventType === 'LEARNING_DAY_ACTIVE') return event.entityId || null;
  const metadata = event.metadata && typeof event.metadata === 'object' ? event.metadata as Record<string, unknown> : {};
  return typeof metadata.enrollmentId === 'string' ? metadata.enrollmentId : null;
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? Math.round((sorted[middle - 1] + sorted[middle]) / 2) : sorted[middle];
}

@Controller('api/admin')
@UseGuards(AuthGuard, AdminGuard, ActiveAccountGuard)
export class PilotMetricsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('pilot-metrics')
  async getPilotMetrics(@Req() req: Request, @Res() res: Response) {
    const now = new Date();
    const from = parseDate(req.query.from, new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000));
    const to = parseDate(req.query.to, now);
    const traceId = String(req.headers['x-trace-id'] || '');
    const effectiveTo = to.getTime() < now.getTime() ? to : now;

    if (from.getTime() > effectiveTo.getTime()) {
      return res.status(400).json({ success: false, code: 400, message: 'from must be before or equal to to', data: null, trace_id: traceId });
    }

    try {
      const enrollments = await this.prisma.enrollment.findMany({
        where: { enrolledAt: { gte: from, lte: effectiveTo }, revokedAt: null },
        select: { id: true, userId: true, courseId: true, courseVersionId: true, enrolledAt: true },
      });
      const capturedAt = new Date();
      if (enrollments.length === 0) {
        const emptyMetrics: Metric[] = [
          buildMetricSnapshot({ key: 'activation_24h', rule: 'canonical ENROLLMENT_ACTIVATED within 24h / eligible enrollments', numerator: 0, denominator: 0, capturedAt }),
          buildMetricSnapshot({ key: 'median_time_to_practice_minutes', rule: 'median enrolledAt → first PRACTICE_STARTED for assessment-required versions', numerator: 0, denominator: 0, value: null, capturedAt }),
          buildMetricSnapshot({ key: 'completion', rule: 'latest canonical COMPLETED decision / eligible enrollments', numerator: 0, denominator: 0, capturedAt }),
          buildMetricSnapshot({ key: 'retention_day_7_13', rule: 'active day 7–13 / activated cohort with a 13-day observation window', numerator: 0, denominator: 0, capturedAt }),
        ];
        const response: ApiResponse<unknown> = { success: true, code: 200, message: 'Pilot learning metrics fetched', data: { capturedAt: capturedAt.toISOString(), cohort: { from: from.toISOString(), to: effectiveTo.toISOString(), eligibleEnrollments: 0 }, metrics: emptyMetrics }, trace_id: traceId };
        return res.status(200).json(response);
      }

      const events = await this.prisma.learningJourneyEvent.findMany({
        where: { occurredAt: { gte: from, lte: effectiveTo }, eventType: { in: ['ENROLLMENT_ACTIVATED', 'PRACTICE_STARTED', 'LEARNING_DAY_ACTIVE'] } },
        select: { eventType: true, entityId: true, occurredAt: true, metadata: true },
      });
      const enrollmentIds = new Set(enrollments.map((enrollment) => enrollment.id));
      const enrollmentById = new Map(enrollments.map((enrollment) => [enrollment.id, enrollment]));
      const activationEvents = events.filter((event) => event.eventType === 'ENROLLMENT_ACTIVATED' && enrollmentIds.has(eventEnrollmentId(event) || '') );
      const activationByEnrollment = new Map<string, Date>();
      for (const event of activationEvents) {
        const id = eventEnrollmentId(event);
        if (id && !activationByEnrollment.has(id)) activationByEnrollment.set(id, event.occurredAt);
      }
      const activationNumerator = enrollments.filter((enrollment) => {
        const activatedAt = activationByEnrollment.get(enrollment.id);
        return activatedAt
          && activatedAt.getTime() >= enrollment.enrolledAt.getTime()
          && activatedAt.getTime() <= enrollment.enrolledAt.getTime() + 24 * 60 * 60 * 1000;
      }).length;

      const practiceEvents = events.filter((event) => {
        if (event.eventType !== 'PRACTICE_STARTED' || !enrollmentIds.has(eventEnrollmentId(event) || '')) return false;
        const metadata = event.metadata && typeof event.metadata === 'object' ? event.metadata as Record<string, unknown> : {};
        return metadata.requiresAssessment === true;
      });
      const firstPracticeByEnrollment = new Map<string, Date>();
      for (const event of practiceEvents) {
        const id = eventEnrollmentId(event);
        if (id && (!firstPracticeByEnrollment.has(id) || event.occurredAt < firstPracticeByEnrollment.get(id)!)) {
          firstPracticeByEnrollment.set(id, event.occurredAt);
        }
      }
      const practiceDurations = [...firstPracticeByEnrollment.entries()].map(([id, occurredAt]) => {
        const enrollment = enrollmentById.get(id);
        return enrollment ? Math.round((occurredAt.getTime() - enrollment.enrolledAt.getTime()) / 60_000) : null;
      }).filter((value): value is number => value !== null && value >= 0);

      const completionDecisions = await this.prisma.completionDecision.findMany({
        where: { enrollmentId: { in: enrollments.map((enrollment) => enrollment.id) }, evaluatedAt: { lte: effectiveTo } },
        orderBy: { evaluatedAt: 'desc' },
        select: { enrollmentId: true, outcome: true, evaluatedAt: true },
      });
      const latestDecisions = new Map<string, { outcome: string }>();
      for (const decision of completionDecisions) if (!latestDecisions.has(decision.enrollmentId)) latestDecisions.set(decision.enrollmentId, decision);

      const retentionEligibleIds = new Set(enrollments
        .filter((enrollment) => {
          const activatedAt = activationByEnrollment.get(enrollment.id);
          return activatedAt && effectiveTo.getTime() - activatedAt.getTime() >= 13 * 24 * 60 * 60 * 1000;
        })
        .map((enrollment) => enrollment.id));
      const retainedIds = new Set(events.filter((event) => event.eventType === 'LEARNING_DAY_ACTIVE').flatMap((event) => {
        const id = eventEnrollmentId(event);
        const enrollment = id ? enrollmentById.get(id) : undefined;
        if (!id || !enrollment || !retentionEligibleIds.has(id)) return [];
        const activatedAt = activationByEnrollment.get(id);
        if (!activatedAt) return [];
        const day = (event.occurredAt.getTime() - activatedAt.getTime()) / (24 * 60 * 60 * 1000);
        return day >= 7 && day <= 13 ? [id] : [];
      }));
      const metrics: Metric[] = [
        buildMetricSnapshot({ key: 'activation_24h', rule: 'canonical ENROLLMENT_ACTIVATED within 24h / eligible enrollments', numerator: activationNumerator, denominator: enrollments.length, capturedAt }),
        buildMetricSnapshot({ key: 'median_time_to_practice_minutes', rule: 'median enrolledAt → first PRACTICE_STARTED for assessment-required versions', numerator: practiceDurations.length, denominator: practiceDurations.length, value: median(practiceDurations), capturedAt }),
        buildMetricSnapshot({ key: 'completion', rule: 'latest canonical COMPLETED decision / eligible enrollments', numerator: enrollments.filter((enrollment) => latestDecisions.get(enrollment.id)?.outcome === 'COMPLETED').length, denominator: enrollments.length, capturedAt }),
        buildMetricSnapshot({ key: 'retention_day_7_13', rule: 'active day 7–13 / activated cohort with a 13-day observation window', numerator: [...retainedIds].length, denominator: retentionEligibleIds.size, capturedAt }),
      ];
      const response: ApiResponse<unknown> = { success: true, code: 200, message: 'Pilot learning metrics fetched', data: { capturedAt: capturedAt.toISOString(), cohort: { from: from.toISOString(), to: effectiveTo.toISOString(), eligibleEnrollments: enrollments.length }, metrics }, trace_id: traceId };
      return res.status(200).json(response);
    } catch {
      return res.status(500).json({ success: false, code: 500, message: 'Internal Server Error', data: null, trace_id: traceId });
    }
  }
}

import { Controller, Get, Req, Res, UseGuards } from '@nestjs/common';
import { AdminGuard, AuthGuard } from '@lms/nestjs-common';
import { logger } from '@lms/logger';
import { z } from 'zod';
import { Prisma } from '../../generated/prisma/index.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { ActiveAccountGuard } from '../../common/auth/active-account.guard.js';
import { readHeaderValue, type Request, type Response } from '../../common/http.js';
import { LEARNING_JOURNEY_EVENT_TYPES } from './learning-journey.js';

const MAX_TREND_RANGE_DAYS = 366;

const rangeSchema = z.object({
  from: z.string().datetime({ offset: true }),
  to: z.string().datetime({ offset: true }),
  interval: z.enum(['hour', 'day', 'week', 'month']).default('day'),
});
const activityTypes = LEARNING_JOURNEY_EVENT_TYPES.filter((type) => type !== 'ENROLLMENT_ACTIVATED');
type TrendRow = { bucketKey: string; enrollments: bigint; activeAccounts: bigint };

@Controller('api/admin')
@UseGuards(AuthGuard, AdminGuard, ActiveAccountGuard)
export class DashboardTrendsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('dashboard-trends')
  async getTrends(@Req() req: Request, @Res() res: Response) {
    const traceId = readHeaderValue(req.headers['x-trace-id']);
    const parsed = rangeSchema.safeParse(req.query);
    const from = parsed.success ? Date.parse(parsed.data.from) : NaN;
    const to = parsed.success ? Date.parse(parsed.data.to) : NaN;
    if (!parsed.success || !Number.isFinite(from) || !Number.isFinite(to) || from >= to || to - from > MAX_TREND_RANGE_DAYS * 86_400_000) {
      return res.status(400).json({ success: false, code: 400, message: 'Khoảng thời gian chưa hợp lệ. Vui lòng chọn tối đa 366 ngày.', data: null, trace_id: traceId });
    }
    const interval = parsed.data.interval;
    const bucketFormat = interval === 'hour' ? 'YYYY-MM-DD"T"HH24' : interval === 'month' ? 'YYYY-MM' : 'YYYY-MM-DD';
    const capturedAt = new Date();
    const fromIso = new Date(from).toISOString();
    const toIso = new Date(to).toISOString();
    const observedTo = new Date(Math.min(to, capturedAt.getTime())).toISOString();
    try {
      // Both sources store UTC wall-clock timestamps. Bucket them in Vietnam
      // time, with an inclusive start and exclusive end. Historical enrollment
      // creations remain counted even if access was subsequently revoked.
      // PostgreSQL weeks begin Monday. Filter before grouping so edge weeks
      // never include records outside the selected range. Distinct accounts
      // are counted across the full bucket, never summed from daily counts.
      const rows = await this.prisma.$queryRaw<TrendRow[]>`
        SELECT to_char(bucket, ${bucketFormat}) AS "bucketKey",
               SUM(enrollments)::bigint AS enrollments,
               SUM(active_accounts)::bigint AS "activeAccounts"
        FROM (
          SELECT date_trunc(${interval}, (enrolled_at AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Ho_Chi_Minh') AS bucket,
                 COUNT(*)::bigint AS enrollments, 0::bigint AS active_accounts
          FROM enrollments
          WHERE enrolled_at >= (${fromIso}::timestamptz AT TIME ZONE 'UTC')
            AND enrolled_at < (${observedTo}::timestamptz AT TIME ZONE 'UTC')
          GROUP BY 1
          UNION ALL
          SELECT date_trunc(${interval}, (occurred_at AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Ho_Chi_Minh') AS bucket,
                 0::bigint AS enrollments, COUNT(DISTINCT user_id)::bigint AS active_accounts
          FROM learning_journey_events
          WHERE occurred_at >= (${fromIso}::timestamptz AT TIME ZONE 'UTC')
            AND occurred_at < (${observedTo}::timestamptz AT TIME ZONE 'UTC')
            AND event_type IN (${Prisma.join(activityTypes)})
          GROUP BY 1
        ) AS grouped_buckets
        GROUP BY bucket
        ORDER BY bucket
      `;
      return res.status(200).json({
        success: true, code: 200, message: 'Đã tải hoạt động học tập và ghi danh.',
        data: {
          from: fromIso, to: toIso, interval, capturedAt: capturedAt.toISOString(), timeZone: 'Asia/Ho_Chi_Minh',
          series: rows.map((row) => ({ bucketKey: row.bucketKey, enrollments: Number(row.enrollments), activeAccounts: Number(row.activeAccounts) })),
        },
        trace_id: traceId,
      });
    } catch {
      logger.warn({ event: 'admin.dashboard_trends_unavailable', traceId }, 'Dashboard trends could not be loaded');
      return res.status(503).json({ success: false, code: 503, message: 'Chưa thể tải dữ liệu biểu đồ. Vui lòng thử lại.', data: null, trace_id: traceId });
    }
  }
}

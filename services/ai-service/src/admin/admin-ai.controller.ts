import { Controller, Get, Query, Req, Res, UseGuards } from '@nestjs/common';
import { AdminGuard, readHeaderValue, verifyAdminCapability } from '@lms/nestjs-common';
import { Prisma } from '../generated/prisma/index.js';
import { PrismaService } from '../infrastructure/prisma/prisma.service.js';
import { AiCapabilityService } from '../capabilities/ai-capability.service.js';
import {
  readAiOperationsUsage,
  readAiUsageSummary,
  readHistoricalAiUsageSummary,
  usageRange,
  type AiOperationRequestStatus,
} from './ai-usage-summary.js';
import { AdminActorClient } from '../integrations/auth/admin-actor.client.js';

interface AiRequest {
  headers: Record<string, string | string[] | undefined>;
  userId?: string;
}

interface AiResponse {
  status(code: number): unknown;
}

type StatusCountRow = { status: string; count: number };
type UnifiedRunCountRow = StatusCountRow & { purpose: string };
const safeWorkStatuses = new Set(['ACTIVE', 'BLOCKED', 'CANCELLED', 'COMPLETED', 'EXPIRED', 'FAILED', 'PENDING',
  'QUEUED', 'RUNNING', 'WAITING', 'WAITING_INPUT', 'WAITING_CONSENT', 'UNKNOWN']);

function projectStatuses(rows: StatusCountRow[] | null) {
  if (!rows) return { statuses: null, total: null };
  const statuses: Record<string, number> = {};
  for (const row of rows) {
    const status = safeWorkStatuses.has(row.status) ? row.status : 'OTHER';
    statuses[status] = (statuses[status] ?? 0) + row.count;
  }
  return { statuses, total: Object.values(statuses).reduce((sum, count) => sum + count, 0) };
}

export function projectUnifiedRuntimeWorkload(input: {
  runRows: UnifiedRunCountRow[] | null;
  studyRows: StatusCountRow[] | null;
  studyChildRows?: StatusCountRow[] | null;
  analysisRows: StatusCountRow[] | null;
  conversationCount: number | null;
  from: string;
  asOf: string;
}) {
  const runStatuses = (purpose: string) => projectStatuses(
    input.runRows?.filter((row) => row.purpose === purpose) ?? (input.runRows ? [] : null),
  );
  return {
    windowHours: 168,
    from: input.from,
    asOf: input.asOf,
    conversationCount: input.conversationCount,
    roles: {
      MAIN: { runs: runStatuses('MAIN'), work: null },
      STUDY: {
        runs: runStatuses('STUDY'),
        work: projectStatuses(input.studyRows),
        ...(input.studyChildRows !== undefined ? { childTasks: projectStatuses(input.studyChildRows) } : {}),
      },
      ANALYSIS: { runs: runStatuses('ANALYSIS'), work: projectStatuses(input.analysisRows) },
    },
    partial: input.runRows === null || input.studyRows === null || input.analysisRows === null || input.conversationCount === null
      || input.studyChildRows === null,
  };
}

function unknownUnifiedRuntimeWorkload() {
  const asOf = new Date();
  const from = new Date(asOf.getTime() - 7 * 86_400_000);
  return projectUnifiedRuntimeWorkload({ runRows: null, studyRows: null, analysisRows: null, conversationCount: null,
    from: from.toISOString(), asOf: asOf.toISOString() });
}

type RuntimeCapabilitiesRead = Awaited<ReturnType<AiCapabilityService['getRuntimeCapabilities']>>;
type UnifiedRoutesRead = Awaited<ReturnType<AiCapabilityService['getUnifiedRuntimeRoutes']>>;
type UnifiedWorkloadRead = ReturnType<typeof projectUnifiedRuntimeWorkload>;

export function projectAdminRuntimeReadResults(input: {
  capabilities: PromiseSettledResult<RuntimeCapabilitiesRead>;
  activeTasks: PromiseSettledResult<number>;
  heldUnknownAttempts: PromiseSettledResult<number>;
  unifiedRoutes: PromiseSettledResult<UnifiedRoutesRead>;
  unified: PromiseSettledResult<UnifiedWorkloadRead>;
}) {
  const capabilities = input.capabilities.status === 'fulfilled' ? input.capabilities.value : null;
  return {
    providerDispatchEnabled: capabilities?.providerDispatchEnabled ?? null,
    capabilities: capabilities?.capabilities ?? null,
    activeTasks: input.activeTasks.status === 'fulfilled' ? input.activeTasks.value : null,
    heldUnknownAttempts: input.heldUnknownAttempts.status === 'fulfilled' ? input.heldUnknownAttempts.value : null,
    unifiedRoutes: input.unifiedRoutes.status === 'fulfilled' ? input.unifiedRoutes.value : null,
    unified: input.unified.status === 'fulfilled' ? input.unified.value : unknownUnifiedRuntimeWorkload(),
  };
}

@Controller('api/admin')
@UseGuards(AdminGuard)
export class AdminAiController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ai: AiCapabilityService,
    private readonly auth: AdminActorClient,
  ) {}

  private async ensureAiReadGrant(req: AiRequest, res: AiResponse, traceId: string) {
    const userId = (req.userId || readHeaderValue(req.headers['x-user-id'])).trim();
    const cap = await verifyAdminCapability({ caller: 'ai-service', userId, capability: 'ai.read', traceId });
    if (!cap.allowed) {
      res.status(cap.code);
      return {
        ok: false as const,
        body: {
          success: false,
          code: cap.code,
          message: cap.message,
          data: null,
          trace_id: traceId,
        },
      };
    }
    return { ok: true as const, userId };
  }

  @Get('runtime')
  async getRuntime(@Req() req: AiRequest, @Res({ passthrough: true }) res: AiResponse) {
    const traceId = readHeaderValue(req.headers['x-trace-id']);
    const authz = await this.ensureAiReadGrant(req, res, traceId);
    if (!authz.ok) return authz.body;

    try {
      const [capabilitiesResult, authorityResult, activeTasksResult, heldUnknownAttemptsResult, routeResult, unifiedResult] = await Promise.allSettled([
        Promise.resolve().then(() => this.ai.getRuntimeCapabilities()),
        Promise.resolve().then(() => this.prisma.aiRuntimeAuthority.findUnique({ where: { id: 'ai' } })),
        Promise.resolve().then(() => this.prisma.learningOperatorTask.count({ where: { status: { in: ['QUEUED', 'RUNNING'] } } })),
        Promise.resolve().then(() => this.prisma.aiProviderAttempt.count({ where: { dispatchState: 'UNKNOWN' } })),
        Promise.resolve().then(() => this.ai.getUnifiedRuntimeRoutes()),
        Promise.resolve().then(() => this.readUnifiedRuntimeProjection()),
      ]);
      const authority = authorityResult.status === 'fulfilled' ? authorityResult.value : undefined;
      const runtimeProjection = projectAdminRuntimeReadResults({ capabilities: capabilitiesResult, activeTasks: activeTasksResult,
        heldUnknownAttempts: heldUnknownAttemptsResult, unifiedRoutes: routeResult, unified: unifiedResult });

      res.status(200);
      return {
        success: true,
        code: 200,
        message: 'Đã tải trạng thái vận hành AI.',
        data: {
          ...runtimeProjection,
          authority: authority === undefined ? undefined : authority
            ? {
                state: authority.state,
                generation: authority.generation,
                epoch: authority.epoch,
                backgroundTransportLane: authority.backgroundTransportLane,
                updatedAt: authority.updatedAt.toISOString(),
              }
            : null,
          alwaysEnabledPolicy: true,
          asOf: new Date().toISOString(),
        },
        trace_id: traceId,
      };
    } catch {
      res.status(503);
      return {
        success: false,
        code: 503,
        message: 'Không thể đọc trạng thái AI từ owner service.',
        data: null,
        trace_id: traceId,
      };
    }
  }

  private async readUnifiedRuntimeProjection() {
    const asOf = new Date();
    const from = new Date(asOf.getTime() - 7 * 86_400_000);
    const [runs, study, studyChildren, analysis, conversations] = await Promise.allSettled([
      Promise.resolve().then(() => this.prisma.aiUnifiedRun.groupBy({
        by: ['purpose', 'status'], where: { createdAt: { gte: from, lt: asOf }, tombstonedAt: null }, _count: { _all: true },
      })),
      Promise.resolve().then(() => this.prisma.aiStudySession.groupBy({
        by: ['status'], where: { createdAt: { gte: from, lt: asOf }, tombstonedAt: null }, _count: { _all: true },
      })),
      Promise.resolve().then(() => this.prisma.aiChildTask.groupBy({
        by: ['status'], where: { kind: 'STUDY_COACH', createdAt: { gte: from, lt: asOf }, tombstonedAt: null }, _count: { _all: true },
      })),
      Promise.resolve().then(() => this.prisma.aiChildTask.groupBy({
        by: ['status'], where: { kind: 'KNOWLEDGE_ANALYST', createdAt: { gte: from, lt: asOf }, tombstonedAt: null }, _count: { _all: true },
      })),
      Promise.resolve().then(() => this.prisma.$queryRaw<Array<{ count: bigint }>>(Prisma.sql`
        SELECT COUNT(DISTINCT conversation_id)::bigint AS count
        FROM ai_unified_runs
        WHERE created_at >= ${from} AND created_at < ${asOf} AND tombstoned_at IS NULL
      `)),
    ]);
    const statusRows = (result: PromiseSettledResult<Array<{ status: string; _count: { _all: number } }>>): StatusCountRow[] | null =>
      result.status === 'fulfilled' ? result.value.map((row) => ({ status: row.status, count: row._count._all })) : null;
    const runRows: UnifiedRunCountRow[] | null = runs.status === 'fulfilled'
      ? runs.value.map((row) => ({ purpose: row.purpose, status: row.status, count: row._count._all })) : null;
    const conversationCount = conversations.status === 'fulfilled' && conversations.value[0]
      ? Number(conversations.value[0].count) : conversations.status === 'fulfilled' ? 0 : null;
    return projectUnifiedRuntimeWorkload({
      runRows,
      studyRows: statusRows(study),
      studyChildRows: statusRows(studyChildren),
      analysisRows: statusRows(analysis),
      conversationCount: conversationCount !== null && Number.isSafeInteger(conversationCount) ? conversationCount : null,
      from: from.toISOString(),
      asOf: asOf.toISOString(),
    });
  }

  @Get('providers')
  async getProviders(@Req() req: AiRequest, @Res({ passthrough: true }) res: AiResponse) {
    const traceId = readHeaderValue(req.headers['x-trace-id']);
    const authz = await this.ensureAiReadGrant(req, res, traceId);
    if (!authz.ok) return authz.body;

    try {
      const [runtime, recentDaily] = await Promise.all([
        this.ai.getRuntimeCapabilities(),
        this.prisma.aiProviderDailyUsage.findMany({
          orderBy: { day: 'desc' },
          take: 20,
        }),
      ]);

      res.status(200);
      return {
        success: true,
        code: 200,
        message: 'Đã tải thông tin nhà cung cấp & năng lực AI.',
        data: {
          providerDispatchEnabled: runtime.providerDispatchEnabled,
          capabilities: runtime.capabilities,
          backup: null,
          dailyUsage: recentDaily.map((d) => ({
            id: d.id,
            scopeKey: d.scopeKey,
            day: d.day.toISOString().slice(0, 10),
            reservedUsdMicros: d.reservedUsdMicros.toString(),
            actualUsdMicros: d.actualUsdMicros.toString(),
            updatedAt: d.updatedAt.toISOString(),
          })),
          asOf: new Date().toISOString(),
        },
        trace_id: traceId,
      };
    } catch {
      res.status(503);
      return {
        success: false,
        code: 503,
        message: 'Không thể tải cấu hình nhà cung cấp AI.',
        data: null,
        trace_id: traceId,
      };
    }
  }

  @Get('usage')
  async getUsage(
    @Query('limit') rawLimit: string | undefined,
    @Query('capability') capability: string | undefined,
    @Req() req: AiRequest,
    @Res({ passthrough: true }) res: AiResponse,
    @Query('view') view?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('model') model?: string,
    @Query('groupBy') groupBy?: string,
    @Query('status') statusFilter?: string,
  ) {
    const traceId = readHeaderValue(req.headers['x-trace-id']);
    if (view === 'summary' || view === 'operations') {
      const actorId = (req.userId || readHeaderValue(req.headers['x-user-id'])).trim();
      const bearer = /^Bearer\s+([^\s,]+)$/iu.exec(readHeaderValue(req.headers.authorization))?.[1] ?? '';
      try {
        await this.auth.assertAdminActor(bearer, actorId, traceId);
      } catch (error) {
        const status = (error as { statusCode?: number }).statusCode;
        const code = status === 400 || status === 401 || status === 403 ? 403 : 503;
        res.status(code);
        return { success: false, code, message: code === 403 ? 'Bạn chưa có quyền xem thống kê AI.'
          : 'Chưa thể xác minh quyền quản trị. Vui lòng thử lại sau.', data: null, trace_id: traceId };
      }
      if (view === 'operations') {
        const validStatuses = new Set(['SUCCEEDED', 'FAILED', 'UNKNOWN', 'PENDING']);
        const normalizedStatus = statusFilter?.trim() ? statusFilter.trim().toUpperCase() : undefined;
        let range: ReturnType<typeof usageRange>;
        try {
          range = usageRange(from, to);
          if (capability && capability.length > 120 || model && model.length > 160
            || normalizedStatus && !validStatuses.has(normalizedStatus)) {
            throw new Error('INVALID_FILTER');
          }
        } catch {
          res.status(422);
          return { success: false, code: 422, message: 'Hãy chọn bộ lọc và khoảng thời gian hợp lệ (tối đa 90 ngày).', data: null, trace_id: traceId };
        }
        try {
          const operations = await readAiOperationsUsage(this.prisma, range, {
            capability: capability?.trim() || undefined,
            model: model?.trim() || undefined,
            status: normalizedStatus as AiOperationRequestStatus | undefined,
            limit: Number(rawLimit) || 50,
          });
          res.status(200);
          return { success: true, code: 200, message: 'Đã tải dữ liệu vận hành AI.', data: operations, trace_id: traceId };
        } catch {
          res.status(503);
          return { success: false, code: 503, message: 'Chưa thể tải dữ liệu vận hành AI. Vui lòng thử lại sau.', data: null, trace_id: traceId };
        }
      }
      let range: ReturnType<typeof usageRange>;
      try {
        range = usageRange(from, to);
        if (capability && capability.length > 120 || model && model.length > 160
          || groupBy && groupBy !== 'user,capability,model,day') throw new Error('INVALID_FILTER');
      } catch {
        res.status(422);
        return { success: false, code: 422, message: 'Hãy chọn khoảng thời gian hợp lệ, tối đa 90 ngày.', data: null, trace_id: traceId };
      }
      try {
        const [summary, historicalSummary] = await Promise.all([
          readAiUsageSummary(this.prisma, range, { capability, model }),
          readHistoricalAiUsageSummary(this.prisma, range, { capability, model }),
        ]);
        const historicalSources = historicalSummary.sources ?? [];
        const historicalSource = historicalSummary.providerRequests === 0
          ? 'NONE'
          : historicalSources.length === 0
            ? 'NEON_AI_REPORT_ONLY'
            : historicalSources.length === 1 ? historicalSources[0] : 'MIXED_REPORT_ONLY';
        res.status(200);
        return { success: true, code: 200, message: 'Đã tải tổng hợp sử dụng AI.', data: { ...summary,
          historical: { source: historicalSource, accountingAuthority: 'REPORT_ONLY', ...historicalSummary },
          range: { from: range.from.toISOString(), to: range.to.toISOString(), basis: 'REQUEST_CREATED_AT' }, asOf: new Date().toISOString() }, trace_id: traceId };
      } catch {
        res.status(503);
        return { success: false, code: 503, message: 'Chưa thể tải thống kê AI. Vui lòng thử lại sau.', data: null, trace_id: traceId };
      }
    }
    const authz = await this.ensureAiReadGrant(req, res, traceId);
    if (!authz.ok) return authz.body;
    const limit = Math.min(50, Math.max(1, Number(rawLimit) || 25));

    try {
      const where: Record<string, unknown> = {};
      if (capability && capability.trim()) where.capability = capability.trim();

      const [requests, historicalRequests, unknownCount, historicalUnknownCount, totalRequests, historicalTotalRequests] = await Promise.all([
        this.prisma.aiProviderRequest.findMany({
          where,
          orderBy: { createdAt: 'desc' },
          take: limit,
          select: {
            id: true,
            callerService: true,
            requestId: true,
            capability: true,
            purpose: true,
            profileVersion: true,
            provider: true,
            model: true,
            status: true,
            dispatchGeneration: true,
            createdAt: true,
            updatedAt: true,
            attempts: {
              orderBy: { attemptNumber: 'desc' },
              take: 3,
              select: {
                id: true,
                attemptNumber: true,
                attemptId: true,
                phase: true,
                dispatchState: true,
                outcome: true,
                observedInputTokens: true,
                observedOutputTokens: true,
                reservedUsdMicros: true,
                observedUsdMicros: true,
                createdAt: true,
                settledAt: true,
              },
            },
          },
        }),
        this.prisma.aiHistoricalUsageRequest.findMany({
          where,
          orderBy: { createdAt: 'desc' },
          take: limit,
          include: { attempts: { orderBy: { attemptNumber: 'desc' }, take: 3 } },
        }),
        this.prisma.aiProviderAttempt.count({ where: { dispatchState: 'UNKNOWN' } }),
        this.prisma.aiHistoricalUsageAttempt.count({ where: { dispatchState: 'UNKNOWN' } }),
        this.prisma.aiProviderRequest.count({ where }),
        this.prisma.aiHistoricalUsageRequest.count({ where }),
      ]);

      const historicalSources = [...new Set(historicalRequests.map((row) => row.source).filter(Boolean))].sort();
      const historicalSource = historicalRequests.length === 0
        ? 'NONE'
        : historicalSources.length === 0
          ? 'NEON_AI_REPORT_ONLY'
          : historicalSources.length === 1 ? historicalSources[0] : 'MIXED_REPORT_ONLY';

      res.status(200);
      return {
        success: true,
        code: 200,
        message: 'Đã tải nhật ký sử dụng AI.',
        data: {
          totalRequests,
          unknownAttemptCount: unknownCount,
          historical: { source: historicalSource, sources: historicalSources, accountingAuthority: 'REPORT_ONLY',
            totalRequests: historicalTotalRequests, unknownAttemptCount: historicalUnknownCount,
            items: historicalRequests.map((row) => ({
              id: row.id,
              requestId: row.requestId,
              callerService: row.callerService,
              capability: row.capability,
              purpose: row.purpose,
              provider: row.provider,
              model: row.model,
              status: row.status,
              source: row.source,
              latencyMs: row.latencyMs,
              createdAt: row.createdAt.toISOString(),
              updatedAt: row.updatedAt.toISOString(),
              attempts: row.attempts.map((attempt) => ({
                id: attempt.id,
                attemptNumber: attempt.attemptNumber,
                attemptId: attempt.attemptId,
                phase: attempt.phase,
                dispatchState: attempt.dispatchState,
                outcome: attempt.outcome,
                observedInputTokens: attempt.observedInputTokens,
                observedOutputTokens: attempt.observedOutputTokens,
                observedUsdMicros: attempt.observedUsdMicros?.toString() ?? null,
                createdAt: attempt.createdAt.toISOString(),
                settledAt: attempt.settledAt?.toISOString() ?? null,
                latencyMs: attempt.latencyMs,
              })),
            })) },
          items: requests.map((reqRow) => ({
            ...reqRow,
            createdAt: reqRow.createdAt.toISOString(),
            updatedAt: reqRow.updatedAt.toISOString(),
            attempts: reqRow.attempts.map((a) => ({
              ...a,
              reservedUsdMicros: a.reservedUsdMicros.toString(),
              observedUsdMicros: a.observedUsdMicros !== null ? a.observedUsdMicros.toString() : null,
              createdAt: a.createdAt.toISOString(),
              settledAt: a.settledAt ? a.settledAt.toISOString() : null,
            })),
          })),
          asOf: new Date().toISOString(),
        },
        trace_id: traceId,
      };
    } catch {
      res.status(503);
      return {
        success: false,
        code: 503,
        message: 'Không thể tải nhật ký sử dụng AI.',
        data: null,
        trace_id: traceId,
      };
    }
  }

  @Get('tasks')
  async getTasks(
    @Query('status') status: string | undefined,
    @Query('limit') rawLimit: string | undefined,
    @Req() req: AiRequest,
    @Res({ passthrough: true }) res: AiResponse,
  ) {
    const traceId = readHeaderValue(req.headers['x-trace-id']);
    const authz = await this.ensureAiReadGrant(req, res, traceId);
    if (!authz.ok) return authz.body;
    const limit = Math.min(50, Math.max(1, Number(rawLimit) || 25));

    try {
      const where: Record<string, unknown> = {};
      if (status && status.trim()) where.status = status.trim();

      const [tasks, total] = await Promise.all([
        this.prisma.learningOperatorTask.findMany({
          where,
          orderBy: { updatedAt: 'desc' },
          take: limit,
          select: {
            id: true,
            ownerId: true,
            kind: true,
            status: true,
            executionMode: true,
            taskRevision: true,
            consentVersion: true,
            acceptedAt: true,
            updatedAt: true,
            expiresAt: true,
          },
        }),
        this.prisma.learningOperatorTask.count({ where }),
      ]);

      res.status(200);
      return {
        success: true,
        code: 200,
        message: 'Đã tải danh sách tác vụ Agent.',
        data: {
          total,
          items: tasks.map((t) => ({
            ...t,
            acceptedAt: t.acceptedAt.toISOString(),
            updatedAt: t.updatedAt.toISOString(),
            expiresAt: t.expiresAt.toISOString(),
            deadlineAt: t.expiresAt.toISOString(),
          })),
          asOf: new Date().toISOString(),
        },
        trace_id: traceId,
      };
    } catch {
      res.status(503);
      return {
        success: false,
        code: 503,
        message: 'Không thể tải danh sách tác vụ Agent.',
        data: null,
        trace_id: traceId,
      };
    }
  }

  @Get('research')
  async getResearchTasks(@Query('limit') rawLimit: string | undefined, @Req() req: AiRequest, @Res({ passthrough: true }) res: AiResponse) {
    const traceId = readHeaderValue(req.headers['x-trace-id']);
    const authz = await this.ensureAiReadGrant(req, res, traceId);
    if (!authz.ok) return authz.body;
    const limit = Math.min(50, Math.max(1, Number(rawLimit) || 25));

    try {
      const [tasks, total] = await Promise.all([
        this.prisma.researchTask.findMany({
          orderBy: { updatedAt: 'desc' },
          take: limit,
          select: {
            id: true,
            ownerId: true,
            requestId: true,
            status: true,
            phase: true,
            revision: true,
            profileVersion: true,
            handoffStatus: true,
            reason: true,
            acceptedAt: true,
            updatedAt: true,
            deadlineAt: true,
          },
        }),
        this.prisma.researchTask.count(),
      ]);

      res.status(200);
      return {
        success: true,
        code: 200,
        message: 'Đã tải danh sách Research Advisor.',
        data: {
          total,
          items: tasks.map((t) => ({
            ...t,
            acceptedAt: t.acceptedAt.toISOString(),
            createdAt: t.acceptedAt.toISOString(),
            updatedAt: t.updatedAt.toISOString(),
            deadlineAt: t.deadlineAt.toISOString(),
          })),
          asOf: new Date().toISOString(),
        },
        trace_id: traceId,
      };
    } catch {
      res.status(503);
      return {
        success: false,
        code: 503,
        message: 'Không thể tải danh sách Research.',
        data: null,
        trace_id: traceId,
      };
    }
  }

  @Get('incidents')
  async getIncidents(@Req() req: AiRequest, @Res({ passthrough: true }) res: AiResponse) {
    const traceId = readHeaderValue(req.headers['x-trace-id']);
    const authz = await this.ensureAiReadGrant(req, res, traceId);
    if (!authz.ok) return authz.body;

    try {
      const [unknownAttempts, failedRequests, deadJobs] = await Promise.all([
        this.prisma.aiProviderAttempt.findMany({
          where: { dispatchState: 'UNKNOWN' },
          orderBy: { createdAt: 'desc' },
          take: 25,
          select: {
            id: true,
            attemptId: true,
            phase: true,
            dispatchState: true,
            outcome: true,
            quotaPool: true,
            createdAt: true,
            request: { select: { id: true, requestId: true, capability: true, provider: true, model: true } },
          },
        }),
        this.prisma.aiProviderRequest.findMany({
          where: { status: { in: ['FAILED', 'TIMEOUT', 'HELD'] } },
          orderBy: { updatedAt: 'desc' },
          take: 25,
          select: {
            id: true,
            requestId: true,
            capability: true,
            provider: true,
            model: true,
            status: true,
            updatedAt: true,
          },
        }),
        this.prisma.aiAgentJobOutbox.findMany({
          where: { deadLetteredAt: { not: null } },
          orderBy: { deadLetteredAt: 'desc' },
          take: 25,
          select: {
            id: true,
            dedupeKey: true,
            status: true,
            lastErrorCode: true,
            deadLetteredAt: true,
            executionAttempts: true,
          },
        }),
      ]);

      res.status(200);
      return {
        success: true,
        code: 200,
        message: 'Đã tải danh sách sự cố AI.',
        data: {
          unknownAttempts: unknownAttempts.map((a) => ({ ...a, createdAt: a.createdAt.toISOString() })),
          failedRequests: failedRequests.map((r) => ({ ...r, updatedAt: r.updatedAt.toISOString() })),
          deadJobs: deadJobs.map((j) => ({ ...j, deadLetteredAt: j.deadLetteredAt?.toISOString() ?? null })),
          asOf: new Date().toISOString(),
        },
        trace_id: traceId,
      };
    } catch {
      res.status(503);
      return {
        success: false,
        code: 503,
        message: 'Không thể tải danh sách sự cố AI.',
        data: null,
        trace_id: traceId,
      };
    }
  }
}

import { Controller, Get, Query, Req, Res, UseGuards } from '@nestjs/common';
import { AdminGuard, readHeaderValue, verifyAdminCapability } from '@lms/nestjs-common';
import { PrismaService } from '../infrastructure/prisma/prisma.service.js';
import { AiCapabilityService } from '../capabilities/ai-capability.service.js';

interface AiRequest {
  headers: Record<string, string | string[] | undefined>;
  userId?: string;
}

interface AiResponse {
  status(code: number): unknown;
}

@Controller('api/admin')
@UseGuards(AdminGuard)
export class AdminAiController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ai: AiCapabilityService,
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
      const [capabilities, authority, activeTasks, heldUnknownAttempts] = await Promise.all([
        this.ai.getRuntimeCapabilities(),
        this.prisma.aiRuntimeAuthority.findUnique({ where: { id: 'ai' } }),
        this.prisma.learningOperatorTask.count({ where: { status: { in: ['QUEUED', 'RUNNING'] } } }),
        this.prisma.aiProviderAttempt.count({ where: { dispatchState: 'UNKNOWN' } }),
      ]);

      res.status(200);
      return {
        success: true,
        code: 200,
        message: 'Đã tải trạng thái vận hành AI.',
        data: {
          ...capabilities,
          authority: authority
            ? {
                state: authority.state,
                generation: authority.generation,
                epoch: authority.epoch,
                backgroundTransportLane: authority.backgroundTransportLane,
                updatedAt: authority.updatedAt.toISOString(),
              }
            : null,
          activeTasks,
          heldUnknownAttempts,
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
          backup: runtime.backup ?? null,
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
  ) {
    const traceId = readHeaderValue(req.headers['x-trace-id']);
    const authz = await this.ensureAiReadGrant(req, res, traceId);
    if (!authz.ok) return authz.body;
    const limit = Math.min(50, Math.max(1, Number(rawLimit) || 25));

    try {
      const where: Record<string, unknown> = {};
      if (capability && capability.trim()) where.capability = capability.trim();

      const [requests, unknownCount, totalRequests] = await Promise.all([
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
        this.prisma.aiProviderAttempt.count({ where: { dispatchState: 'UNKNOWN' } }),
        this.prisma.aiProviderRequest.count({ where }),
      ]);

      res.status(200);
      return {
        success: true,
        code: 200,
        message: 'Đã tải nhật ký sử dụng AI.',
        data: {
          totalRequests,
          unknownAttemptCount: unknownCount,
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

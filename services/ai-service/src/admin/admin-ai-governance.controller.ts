import { Body, Controller, Get, Patch, Req, Res, UseGuards } from '@nestjs/common';
import { AdminGuard, consumeAdminReauthProof, readHeaderValue, serviceBodyHash } from '@lms/nestjs-common';
import { z } from 'zod';
import { AiGovernanceError, AiGovernanceService, governancePatchSchema } from '../capabilities/ai-governance.service.js';
import { AdminActorClient } from '../integrations/auth/admin-actor.client.js';

type Request = { headers: Record<string, string | string[] | undefined>; userId?: string };
type Response = { status(code: number): unknown };
const bodySchema = z.object({ mutation: governancePatchSchema, reauthToken: z.string().min(16).max(2048) }).strict();

@Controller('api/admin/ai-governance')
@UseGuards(AdminGuard)
export class AdminAiGovernanceController {
  constructor(private readonly governance: AiGovernanceService, private readonly auth: AdminActorClient) {}

  private async run(req: Request, res: Response, action: (actor: string, trace: string) => Promise<unknown>) {
    const trace = readHeaderValue(req.headers['x-trace-id']);
    const actor = req.userId || readHeaderValue(req.headers['x-user-id']);
    const bearer = /^Bearer\s+(.+)$/iu.exec(readHeaderValue(req.headers.authorization))?.[1]?.trim() ?? '';
    try { await this.auth.assertAdminActor(bearer, actor, trace); }
    catch (error) {
      const code = [400, 401, 403].includes((error as { statusCode?: number }).statusCode ?? 0) ? 403 : 503;
      res.status(code);
      return { success: false, code, message: code === 403 ? 'Bạn chưa có quyền quản lý mục này.' : 'Chưa thể xác minh quyền quản trị. Vui lòng thử lại sau.',
        data: null, trace_id: trace };
    }
    try {
      const data = await action(actor, trace);
      res.status(200);
      return { success: true, code: 200, message: 'Đã tải thông tin AI.', data, trace_id: trace };
    } catch (error) {
      const code = error instanceof z.ZodError ? 422 : error instanceof AiGovernanceError ? error.status : 503;
      res.status(code);
      return { success: false, code, message: code === 409 ? 'Cấu hình đã thay đổi. Hãy tải lại và kiểm tra trước khi lưu.'
        : code === 422 ? 'Cấu hình chưa hợp lệ. Hãy kiểm tra chức năng và mô hình đã chọn.'
          : code === 403 ? 'Bạn chưa được phép thực hiện thay đổi này.' : 'Chưa thể cập nhật AI. Vui lòng thử lại sau.',
        data: { reason: error instanceof AiGovernanceError ? error.code : code === 422 ? 'INVALID_INPUT' : 'UNAVAILABLE' }, trace_id: trace };
    }
  }

  @Get()
  get(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.run(req, res, async () => {
      return this.governance.read();
    });
  }

  @Patch('features')
  features(@Req() req: Request, @Res({ passthrough: true }) res: Response, @Body() raw: unknown) { return this.write(req, res, raw); }

  private write(req: Request, res: Response, raw: unknown) {
    return this.run(req, res, async (actorId, traceId) => {
      const { mutation, reauthToken } = bodySchema.parse(raw);
      return this.governance.update(actorId, mutation, async () => {
        const proof = await consumeAdminReauthProof({ caller: 'ai-service', actorId, traceId,
          operation: 'ai.features.update', targetId: 'ai', payloadHash: serviceBodyHash(mutation), reauthToken });
        if (!proof.valid) throw new AiGovernanceError('REAUTHENTICATION_REQUIRED', proof.code);
      });
    });
  }
}

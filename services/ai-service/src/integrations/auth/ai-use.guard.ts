import { HttpException, Injectable, type CanActivate, type ExecutionContext } from '@nestjs/common';
import { readHeaderValue } from '@lms/nestjs-common';
import { AgentAccountClient } from './agent-account.client.js';
import { AiGovernanceService } from '../../capabilities/ai-governance.service.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';

@Injectable()
export class AiUseGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<{ method: string; url: string; headers: Record<string, string | string[] | undefined> }>();
    const path = req.url.split('?')[0]!;
    const actor = { userId: readHeaderValue(req.headers['x-user-id']), userRole: '', traceId: readHeaderValue(req.headers['x-trace-id']) };
    const research = path.includes('/research') || path.includes('/delegations');
    const operator = path.includes('/learning-operator') || path.includes('/drafts/operator');
    const feature = research ? 'research-text' : operator ? 'learning-assistant' : 'learning-assistant';
    const statusRead = req.method === 'GET' && path.endsWith('/capabilities');
    const use = statusRead || (req.method !== 'GET' && req.method !== 'DELETE' && !path.endsWith('/cancel') && !path.endsWith('/recover') && !path.endsWith('/decline'));
    const auth = new AgentAccountClient();
    try {
      const current = await auth.getAccount(actor);
      if (use && !statusRead) await new AiGovernanceService(this.prisma).assertEnabled(feature);
      req.headers['x-user-role'] = current.role.toLowerCase();
      return true;
    } catch (error) {
      const status = (error as { statusCode?: number; status?: number }).statusCode === 403 || (error as { status?: number }).status === 403 ? 403 : 503;
      const message = status === 403 ? 'Bạn chưa có quyền sử dụng tính năng này.' : 'Tính năng AI này đang tạm ngưng. Vui lòng thử lại sau.';
      throw new HttpException({ success: false, code: status, message,
        data: { reason: status === 403 ? 'FORBIDDEN' : 'AI_FEATURE_DISABLED' }, trace_id: actor.traceId }, status);
    }
  }
}

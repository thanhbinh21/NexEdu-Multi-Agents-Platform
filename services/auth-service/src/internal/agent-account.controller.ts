import { BadRequestException, Controller, Get, Param, UseGuards } from '@nestjs/common';
import { ServicePurpose, ServiceScopes, ServiceTokenGuard, TraceId } from '@lms/nestjs-common';
import { authUserIdSchema } from '@lms/types';
import { InternalService } from './internal.service';

@Controller('internal/agent-accounts')
@UseGuards(ServiceTokenGuard)
@ServiceScopes('auth:agent-eligibility:read')
@ServicePurpose('auth-agent-eligibility-read')
export class AgentAccountController {
  constructor(private readonly internalService: InternalService) {}

  @Get(':id')
  async getEligibility(
    @Param('id') rawId: string,
    @TraceId() traceId: string,
  ) {
    const parsedId = authUserIdSchema.safeParse(rawId);
    if (!parsedId.success) throw new BadRequestException('ID tài khoản không hợp lệ');
    return this.internalService.getAgentAccountEligibility(parsedId.data, traceId);
  }
}

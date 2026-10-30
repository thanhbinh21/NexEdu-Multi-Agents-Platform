import { BadRequestException, Controller, Get, Param, ParseUUIDPipe, UseGuards } from '@nestjs/common';
import { ServicePurpose, ServiceScopes, ServiceTokenGuard, TraceId } from '@lms/nestjs-common';
import { InternalService } from './internal.service';

@Controller('internal/agent-accounts')
@UseGuards(ServiceTokenGuard)
@ServiceScopes('auth:agent-eligibility:read')
@ServicePurpose('auth-agent-eligibility-read')
export class AgentAccountController {
  constructor(private readonly internalService: InternalService) {}

  @Get(':id')
  async getEligibility(
    @Param('id', new ParseUUIDPipe({ exceptionFactory: () => new BadRequestException('ID tài khoản không hợp lệ') })) id: string,
    @TraceId() traceId: string,
  ) {
    return this.internalService.getAgentAccountEligibility(id, traceId);
  }
}

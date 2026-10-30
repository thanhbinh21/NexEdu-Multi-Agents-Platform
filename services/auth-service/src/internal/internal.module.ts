import { Module } from '@nestjs/common';
import { ServiceTokenGuard } from '@lms/nestjs-common';
import { AgentAccountController } from './agent-account.controller';
import { InternalController } from './internal.controller';
import { InternalService } from './internal.service';

@Module({
  controllers: [InternalController, AgentAccountController],
  providers: [InternalService, ServiceTokenGuard],
})
export class InternalModule {}

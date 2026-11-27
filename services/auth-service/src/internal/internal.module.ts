import { Module } from '@nestjs/common';
import { ServiceTokenGuard } from '@lms/nestjs-common';
import { AuthModule } from '../auth/auth.module';
import { AdminModule } from '../admin/admin.module';
import { AdminActorVerificationController } from '../admin/admin-actor-verification.controller';
import { AgentAccountController } from './agent-account.controller';
import { InternalController } from './internal.controller';
import { InternalService } from './internal.service';

@Module({
  imports: [AuthModule, AdminModule],
  controllers: [InternalController, AgentAccountController, AdminActorVerificationController],
  providers: [InternalService, ServiceTokenGuard],
})
export class InternalModule {}

import { Module } from '@nestjs/common';
import { AuthGuard, RoleGuard } from '@lms/nestjs-common';
import { DraftAssistanceController } from './draft-assistance.controller.js';
import { DraftAssistanceService } from './draft-assistance.service.js';
import { ActiveAccountGuard } from '../../../auth/active-account.guard.js';

@Module({
  controllers: [DraftAssistanceController],
  providers: [AuthGuard, RoleGuard, ActiveAccountGuard, DraftAssistanceService],
})
export class DraftAssistanceModule {}

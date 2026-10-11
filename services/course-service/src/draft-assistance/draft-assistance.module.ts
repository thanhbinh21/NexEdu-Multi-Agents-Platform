import { Module } from '@nestjs/common';
import { AuthGuard, RoleGuard } from '@lms/nestjs-common';
import { DraftAssistanceController } from './draft-assistance.controller.js';
import { DraftAssistanceService } from './draft-assistance.service.js';
import { ActiveAccountGuard } from '../auth/active-account.guard.js';
import { UnitExplanationController } from './unit-explanation.controller.js';
import { UnitExplanationService } from './unit-explanation.service.js';

@Module({
  controllers: [DraftAssistanceController, UnitExplanationController],
  providers: [AuthGuard, RoleGuard, ActiveAccountGuard, DraftAssistanceService, UnitExplanationService],
})
export class DraftAssistanceModule {}

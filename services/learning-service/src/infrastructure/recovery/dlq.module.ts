import { Module } from '@nestjs/common';
import { AuthGuard, RoleGuard, InternalGuard } from '@lms/nestjs-common';
import { DlqController } from './dlq.controller.js';
import { ActiveAccountGuard } from '../../common/auth/active-account.guard.js';
import { ReconciliationController } from './reconciliation.controller.js';

@Module({
  controllers: [DlqController, ReconciliationController],
  providers: [AuthGuard, RoleGuard, InternalGuard, ActiveAccountGuard],
})
export class DlqModule {}

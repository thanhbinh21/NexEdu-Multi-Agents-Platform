import { Module } from '@nestjs/common';
import { AuthGuard, RoleGuard } from '@lms/nestjs-common';
import { ActiveAccountGuard } from '../auth/active-account.guard.js';
import { DlqController } from './dlq.controller.js';

@Module({
  controllers: [DlqController],
  providers: [AuthGuard, RoleGuard, ActiveAccountGuard],
})
export class DlqModule {}

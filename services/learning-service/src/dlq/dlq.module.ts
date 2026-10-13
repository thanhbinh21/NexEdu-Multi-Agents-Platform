import { Module } from '@nestjs/common';
import { AuthGuard, RoleGuard } from '@lms/nestjs-common';
import { DlqController } from './dlq.controller.js';
import { ActiveAccountGuard } from '../auth/active-account.guard.js';

@Module({
  controllers: [DlqController],
  providers: [AuthGuard, RoleGuard, ActiveAccountGuard],
})
export class DlqModule {}

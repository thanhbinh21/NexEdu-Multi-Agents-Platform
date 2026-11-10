import { Module } from '@nestjs/common';
import { AuthGuard, RoleGuard } from '@lms/nestjs-common';
import { ActiveAccountGuard } from '../../../auth/active-account.guard.js';
import { FoundationController } from './foundation.controller.js';

@Module({
  controllers: [FoundationController],
  providers: [AuthGuard, RoleGuard, ActiveAccountGuard],
})
export class FoundationModule {}

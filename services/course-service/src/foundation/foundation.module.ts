import { Module } from '@nestjs/common';
import { AuthGuard, RoleGuard } from '@lms/nestjs-common';
import { FoundationController } from './foundation.controller.js';

@Module({
  controllers: [FoundationController],
  providers: [AuthGuard, RoleGuard],
})
export class FoundationModule {}

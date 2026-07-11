import { Module } from '@nestjs/common';
import { AuthGuard, RoleGuard } from '@lms/nestjs-common';
import { AdminController } from './admin.controller.js';

@Module({
  controllers: [AdminController],
  providers: [AuthGuard, RoleGuard],
})
export class AdminModule {}

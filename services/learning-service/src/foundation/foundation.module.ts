import { Module } from '@nestjs/common';
import { AdminGuard, AuthGuard, InstructorGuard } from '@lms/nestjs-common';
import { FoundationController } from './foundation.controller.js';

@Module({
  controllers: [FoundationController],
  providers: [AdminGuard, AuthGuard, InstructorGuard],
})
export class FoundationModule {}

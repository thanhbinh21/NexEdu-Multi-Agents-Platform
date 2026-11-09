import { Module } from '@nestjs/common';
import { AuthGuard, RoleGuard } from '@lms/nestjs-common';
import { LessonController } from './lesson.controller.js';
import { ActiveAccountGuard } from '../auth/active-account.guard.js';

@Module({
  controllers: [LessonController],
  providers: [AuthGuard, RoleGuard, ActiveAccountGuard],
})
export class LessonModule {}

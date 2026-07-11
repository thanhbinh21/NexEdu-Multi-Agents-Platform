import { Module } from '@nestjs/common';
import { AuthGuard, RoleGuard } from '@lms/nestjs-common';
import { LessonController } from './lesson.controller.js';

@Module({
  controllers: [LessonController],
  providers: [AuthGuard, RoleGuard],
})
export class LessonModule {}

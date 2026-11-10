import { Module } from '@nestjs/common';
import { AuthGuard, RoleGuard } from '@lms/nestjs-common';
import { ActiveAccountGuard } from '../../auth/active-account.guard.js';
import { ChapterController } from './api/chapter.controller.js';
import { LessonController } from './api/lesson.controller.js';
import { ChapterService } from './application/chapter.service.js';
import { LessonService } from './application/lesson.service.js';

@Module({
  controllers: [ChapterController, LessonController],
  providers: [AuthGuard, RoleGuard, ActiveAccountGuard, ChapterService, LessonService],
})
export class CurriculumModule {}

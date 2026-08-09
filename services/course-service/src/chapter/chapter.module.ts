import { Module } from '@nestjs/common';
import { AuthGuard, RoleGuard } from '@lms/nestjs-common';
import { ChapterController } from './chapter.controller.js';

@Module({
  controllers: [ChapterController],
  providers: [AuthGuard, RoleGuard],
})
export class ChapterModule {}

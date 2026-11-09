import { Module } from '@nestjs/common';
import { AuthGuard, RoleGuard } from '@lms/nestjs-common';
import { ChapterController } from './chapter.controller.js';
import { ActiveAccountGuard } from '../auth/active-account.guard.js';

@Module({
  controllers: [ChapterController],
  providers: [AuthGuard, RoleGuard, ActiveAccountGuard],
})
export class ChapterModule {}

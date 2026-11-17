import { Module } from '@nestjs/common';
import { AdminGuard, AuthGuard, InternalGuard } from '@lms/nestjs-common';
import { LearningController } from './learning.controller.js';
import { CreatorLearnersController } from './creator-learners.controller.js';
import { CompletionService } from './completion.service.js';
import { ActiveAccountGuard } from '../../common/auth/active-account.guard.js';
import { PrismaModule } from '../../prisma/prisma.module.js';
import { PracticeCoachController } from './practice-coach.controller.js';
import { PracticeCoachService } from './practice-coach.service.js';

@Module({
  imports: [PrismaModule],
  controllers: [LearningController, CreatorLearnersController, PracticeCoachController],
  providers: [AdminGuard, AuthGuard, InternalGuard, ActiveAccountGuard, CompletionService, PracticeCoachService],
  exports: [ActiveAccountGuard, CompletionService, PracticeCoachService],
})
export class LearningModule {}

import { Module } from '@nestjs/common';
import { AdminGuard, AuthGuard, InternalGuard } from '@lms/nestjs-common';
import { LearningController } from './learning.controller.js';
import { CompletionService } from '../completion/completion.service.js';
import { ActiveAccountGuard } from '../auth/active-account.guard.js';

@Module({
  controllers: [LearningController],
  providers: [AdminGuard, AuthGuard, InternalGuard, ActiveAccountGuard, CompletionService],
  exports: [ActiveAccountGuard, CompletionService],
})
export class LearningModule {}

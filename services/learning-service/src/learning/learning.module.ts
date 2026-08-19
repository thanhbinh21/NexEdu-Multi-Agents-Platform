import { Module } from '@nestjs/common';
import { AdminGuard, AuthGuard, InternalGuard } from '@lms/nestjs-common';
import { LearningController } from './learning.controller.js';
import { CompletionService } from './completion.service.js';

@Module({
  controllers: [LearningController],
  providers: [AdminGuard, AuthGuard, InternalGuard, CompletionService],
  exports: [CompletionService],
})
export class LearningModule {}

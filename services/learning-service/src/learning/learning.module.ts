import { Module } from '@nestjs/common';
import { AuthGuard, InternalGuard } from '@lms/nestjs-common';
import { LearningController } from './learning.controller.js';

@Module({
  controllers: [LearningController],
  providers: [AuthGuard, InternalGuard],
})
export class LearningModule {}

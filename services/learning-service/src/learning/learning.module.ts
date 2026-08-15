import { Module } from '@nestjs/common';
import { AuthGuard, InternalGuard } from '@lms/nestjs-common';
import { LearningController } from './learning.controller.js';
import { AssessmentModule } from '../assessment/assessment.module.js';

@Module({
  imports: [AssessmentModule],
  controllers: [LearningController],
  providers: [AuthGuard, InternalGuard],
})
export class LearningModule {}

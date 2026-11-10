import { Module } from '@nestjs/common';
import { AssessmentService } from './assessment.service.js';
import {
  AdminAssessmentSupportController,
  AssessmentQuizController,
  InternalAssessmentQuizController,
  InternalAssessmentVersionController,
  InternalGoalPackProducerController,
} from './assessment.controller.js';
import { AdminGuard } from '@lms/nestjs-common';
import { AssessmentAttemptController, AssessmentAuthoringController } from './assessment.controller.js';
import { PrismaModule } from '../../prisma/prisma.module.js';
import { LearningModule } from '../learning/learning.module.js';
import { AssessmentAttemptService } from './assessment-attempt.service.js';
import { DeterministicGradingService } from './deterministic-grading.service.js';

@Module({
  imports: [PrismaModule, LearningModule],
  controllers: [
    AssessmentQuizController,
    InternalAssessmentQuizController,
    InternalAssessmentVersionController,
    InternalGoalPackProducerController,
    AssessmentAttemptController,
    AssessmentAuthoringController,
    AdminAssessmentSupportController,
  ],
  providers: [AdminGuard, AssessmentService, AssessmentAttemptService, DeterministicGradingService],
  exports: [AssessmentService],
})
export class AssessmentModule {}

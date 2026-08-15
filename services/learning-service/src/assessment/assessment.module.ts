import { Module } from '@nestjs/common';
import { AssessmentService } from './assessment.service.js';
import { AssessmentQuizController, InternalAssessmentQuizController } from './assessment.controller.js';
import { PrismaModule } from '../prisma/prisma.module.js';

@Module({
  imports: [PrismaModule],
  controllers: [AssessmentQuizController, InternalAssessmentQuizController],
  providers: [AssessmentService],
  exports: [AssessmentService],
})
export class AssessmentModule {}

import { Module } from '@nestjs/common';
import { AuthGuard, CreatorGuard } from '@lms/nestjs-common';
import { ActiveAccountGuard } from '../../../common/auth/active-account.guard.js';
import { PrismaModule } from '../../../prisma/prisma.module.js';
import { CreatorPracticeSubmissionController } from './creator-practice-submission.controller.js';
import { CreatorPracticeSubmissionService } from './creator-practice-submission.service.js';

@Module({
  imports: [PrismaModule],
  controllers: [CreatorPracticeSubmissionController],
  providers: [AuthGuard, CreatorGuard, ActiveAccountGuard, CreatorPracticeSubmissionService],
})
export class CreatorPracticeSubmissionModule {}

import { Module } from '@nestjs/common';
import { AuthGuard } from '@lms/nestjs-common';
import { ActiveAccountGuard } from '../auth/active-account.guard.js';
import { PracticeCoachController } from './practice-coach.controller.js';
import { PracticeCoachService } from './practice-coach.service.js';
import { PrismaModule } from '../prisma/prisma.module.js';

@Module({
  imports: [PrismaModule],
  controllers: [PracticeCoachController],
  providers: [AuthGuard, ActiveAccountGuard, PracticeCoachService],
  exports: [PracticeCoachService],
})
export class PracticeCoachModule {}

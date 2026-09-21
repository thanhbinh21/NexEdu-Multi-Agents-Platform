import { Module } from '@nestjs/common';
import { AuthGuard } from '@lms/nestjs-common';
import { PracticeCoachController } from './practice-coach.controller.js';
import { PracticeCoachService } from './practice-coach.service.js';
import { PrismaModule } from '../prisma/prisma.module.js';

@Module({
  imports: [PrismaModule],
  controllers: [PracticeCoachController],
  providers: [AuthGuard, PracticeCoachService],
  exports: [PracticeCoachService],
})
export class PracticeCoachModule {}

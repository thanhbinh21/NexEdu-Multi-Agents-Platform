import { Module } from '@nestjs/common';
import { AuthGuard } from '@lms/nestjs-common';
import { ActiveAccountGuard } from '../../../common/auth/active-account.guard.js';
import { PrismaModule } from '../../../prisma/prisma.module.js';
import { KnowledgeLearningController } from './knowledge-learning.controller.js';
import { KnowledgeLearningService } from './knowledge-learning.service.js';

@Module({
  imports: [PrismaModule],
  controllers: [KnowledgeLearningController],
  providers: [AuthGuard, ActiveAccountGuard, KnowledgeLearningService],
})
export class KnowledgeLearningModule {}

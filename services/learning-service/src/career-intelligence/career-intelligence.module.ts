import { Module } from '@nestjs/common';
import { AuthGuard } from '@lms/nestjs-common';
import { ActiveAccountGuard } from '../auth/active-account.guard.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { CareerIntelligenceController } from './career-intelligence.controller.js';
import { CareerIntelligenceService } from './career-intelligence.service.js';

@Module({
  imports: [PrismaModule],
  controllers: [CareerIntelligenceController],
  providers: [AuthGuard, ActiveAccountGuard, CareerIntelligenceService],
})
export class CareerIntelligenceModule {}

import { Module } from '@nestjs/common';
import { AiProviderClient, AuthGuard } from '@lms/nestjs-common';
import { ActiveAccountGuard } from '../../../common/auth/active-account.guard.js';
import { CareerIntelligenceController } from './career-intelligence.controller.js';
import { CareerIntelligenceService } from './career-intelligence.service.js';

@Module({
  controllers: [CareerIntelligenceController],
  providers: [AuthGuard, ActiveAccountGuard, {
    provide: CareerIntelligenceService,
    useFactory: () => new CareerIntelligenceService(new AiProviderClient('learning-service')),
  }],
})
export class CareerIntelligenceModule {}

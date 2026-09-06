import { Module } from '@nestjs/common';
import { AdminGuard, AuthGuard, InstructorGuard } from '@lms/nestjs-common';
import { FoundationController, FoundationFeatureInterceptor } from './foundation.controller.js';
import { KnowledgeStateService } from './knowledge-state.service.js';

@Module({
  controllers: [FoundationController],
  providers: [AdminGuard, AuthGuard, InstructorGuard, FoundationFeatureInterceptor, KnowledgeStateService],
})
export class FoundationModule {}

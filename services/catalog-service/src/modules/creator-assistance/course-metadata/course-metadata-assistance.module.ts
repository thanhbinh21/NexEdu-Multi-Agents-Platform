import { Module } from '@nestjs/common';
import { AuthGuard, RoleGuard } from '@lms/nestjs-common';
import { ActiveAccountGuard } from '../../../auth/active-account.guard.js';
import { CreatorMetadataAssistanceController } from './creator-metadata-assistance.controller.js';
import { CreatorMetadataAssistanceService } from './creator-metadata-assistance.service.js';

@Module({
  controllers: [CreatorMetadataAssistanceController],
  providers: [AuthGuard, RoleGuard, ActiveAccountGuard, CreatorMetadataAssistanceService],
})
export class CourseMetadataAssistanceModule {}

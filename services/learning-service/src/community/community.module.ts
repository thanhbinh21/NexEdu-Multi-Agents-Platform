import { Module } from '@nestjs/common';
import { AuthGuard } from '@lms/nestjs-common';
import { CommunityController } from './community.controller.js';
import { CommunityService } from './community.service.js';

@Module({
  controllers: [CommunityController],
  providers: [CommunityService, AuthGuard],
})
export class CommunityModule {}

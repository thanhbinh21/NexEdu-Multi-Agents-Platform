import { Module } from '@nestjs/common';
import { AuthGuard } from '@lms/nestjs-common';
import { CommunityController } from './community.controller.js';
import { CommunityService } from './community.service.js';
import { ActiveAccountGuard } from '../../common/auth/active-account.guard.js';

@Module({
  controllers: [CommunityController],
  providers: [CommunityService, AuthGuard, ActiveAccountGuard],
})
export class CommunityModule {}

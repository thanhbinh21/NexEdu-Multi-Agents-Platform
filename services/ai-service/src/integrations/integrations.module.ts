import { Module } from '@nestjs/common';
import { AgentAccountClient } from './auth/agent-account.client.js';
import { CoursePublicClient } from './course/course-public.client.js';
import { RemoteOwnerClient } from './learning/remote-owner.client.js';
import { CompanionAttachmentClient } from './media/companion-attachment.client.js';

@Module({
  providers: [AgentAccountClient, CoursePublicClient, RemoteOwnerClient, CompanionAttachmentClient],
  exports: [AgentAccountClient, CoursePublicClient, RemoteOwnerClient, CompanionAttachmentClient],
})
export class IntegrationsModule {}

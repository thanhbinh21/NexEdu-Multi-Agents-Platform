import { Module } from '@nestjs/common';
import { PrismaModule } from '../infrastructure/prisma/prisma.module.js';
import { AgentWorkspaceDraftController } from './agent-workspace-draft.controller.js';
import { AgentWorkspaceDraftService } from './agent-workspace-draft.service.js';
import { AiUseGuard } from '../integrations/auth/ai-use.guard.js';

@Module({ imports: [PrismaModule], controllers: [AgentWorkspaceDraftController], providers: [AgentWorkspaceDraftService, AiUseGuard] })
export class AgentWorkspaceModule {}

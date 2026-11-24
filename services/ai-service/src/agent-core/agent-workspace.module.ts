import { Module } from '@nestjs/common';
import { PrismaModule } from '../infrastructure/prisma/prisma.module.js';
import { AgentWorkspaceDraftController } from './agent-workspace-draft.controller.js';
import { AgentWorkspaceDraftService } from './agent-workspace-draft.service.js';

@Module({ imports: [PrismaModule], controllers: [AgentWorkspaceDraftController], providers: [AgentWorkspaceDraftService] })
export class AgentWorkspaceModule {}

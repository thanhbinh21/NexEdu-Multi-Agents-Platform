import { Module } from '@nestjs/common';
import { AdminGuard, AuthGuard } from '@lms/nestjs-common';
import { PilotMetricsController } from './pilot-metrics.controller.js';
import { DashboardTrendsController } from './dashboard-trends.controller.js';
import { AdminLearningController } from './admin-learning.controller.js';
import { AdminAiOverviewClient } from './admin-ai-overview.client.js';
import { ActiveAccountGuard } from '../../common/auth/active-account.guard.js';

@Module({ controllers: [PilotMetricsController, DashboardTrendsController, AdminLearningController], providers: [AdminAiOverviewClient, AdminGuard, AuthGuard, ActiveAccountGuard] })
export class MetricsModule {}

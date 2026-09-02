import { Module } from '@nestjs/common';
import { AdminGuard, AuthGuard } from '@lms/nestjs-common';
import { PilotMetricsController } from './pilot-metrics.controller.js';

@Module({ controllers: [PilotMetricsController], providers: [AdminGuard, AuthGuard] })
export class MetricsModule {}

import { Module } from '@nestjs/common';
import { InternalGuard } from '@lms/nestjs-common';
import { OperationsMetricsController } from './operations-metrics.controller.js';

@Module({ controllers: [OperationsMetricsController], providers: [InternalGuard] })
export class OperationsMetricsModule {}

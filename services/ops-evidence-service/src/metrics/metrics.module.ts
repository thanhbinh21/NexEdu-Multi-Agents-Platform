import { Global, Module } from '@nestjs/common';
import { InternalGuard } from '@lms/nestjs-common';
import { MetricsController } from './metrics.controller.js';
import { MetricsRegistry } from './metrics-registry.service.js';
import { OwnerMetricsCollector } from './owner-metrics-collector.js';

@Global()
@Module({ controllers: [MetricsController], providers: [MetricsRegistry, OwnerMetricsCollector, InternalGuard], exports: [MetricsRegistry] })
export class MetricsModule {}

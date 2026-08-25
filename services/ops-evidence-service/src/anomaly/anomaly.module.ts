import { Module } from '@nestjs/common';
import { AdminGuard } from '@lms/nestjs-common';
import { AnomalyController } from './anomaly.controller.js';
import { AnomalyService } from './anomaly.service.js';
import { JourneyAnomalyReconciler } from './journey-anomaly-reconciler.js';
import { AnomalySweepWorker } from './anomaly-sweep.worker.js';

@Module({ controllers: [AnomalyController], providers: [AdminGuard, AnomalyService, JourneyAnomalyReconciler, AnomalySweepWorker], exports: [AnomalyService, JourneyAnomalyReconciler] })
export class AnomalyModule {}

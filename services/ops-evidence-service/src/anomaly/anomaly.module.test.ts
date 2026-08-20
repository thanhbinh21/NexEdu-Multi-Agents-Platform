import { MODULE_METADATA } from '@nestjs/common/constants';
import { AdminGuard } from '@lms/nestjs-common';
import { describe, expect, it } from 'vitest';
import { AnomalyController } from './anomaly.controller.js';
import { AnomalyService } from './anomaly.service.js';
import { JourneyAnomalyReconciler } from './journey-anomaly-reconciler.js';
import { AnomalySweepWorker } from './anomaly-sweep.worker.js';
import { AnomalyModule } from './anomaly.module.js';

describe('AnomalyModule', () => {
  it('registers the anomaly lifecycle service', () => {
    expect(Reflect.getMetadata(MODULE_METADATA.PROVIDERS, AnomalyModule)).toContain(AnomalyService);
    expect(Reflect.getMetadata(MODULE_METADATA.PROVIDERS, AnomalyModule)).toContain(JourneyAnomalyReconciler);
    expect(Reflect.getMetadata(MODULE_METADATA.PROVIDERS, AnomalyModule)).toContain(AnomalySweepWorker);
  });

  it('registers the admin-protected anomaly queue controller', () => {
    expect(Reflect.getMetadata(MODULE_METADATA.CONTROLLERS, AnomalyModule)).toContain(AnomalyController);
    expect(Reflect.getMetadata(MODULE_METADATA.PROVIDERS, AnomalyModule)).toContain(AdminGuard);
  });
});

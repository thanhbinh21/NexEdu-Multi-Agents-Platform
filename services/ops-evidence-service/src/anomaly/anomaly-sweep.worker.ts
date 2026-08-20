import { Injectable, OnApplicationShutdown, OnModuleInit } from '@nestjs/common';
import { logger } from '@lms/logger';
import { PrismaService } from '../prisma/prisma.service.js';
import { JourneyAnomalyReconciler } from './journey-anomaly-reconciler.js';
import { MetricsRegistry } from '../metrics/metrics-registry.service.js';

const SWEEP_LIMIT = 100;
const SWEEP_GRACE_MS = 5 * 60_000;
const SWEEP_INTERVAL_MS = 60_000;

export function isAnomalySweepEnabled(env: NodeJS.ProcessEnv): boolean {
  return env.ENABLE_EVIDENCE_ANOMALY_SWEEP === 'true' && Boolean(env.DATABASE_URL);
}

@Injectable()
export class AnomalySweepWorker implements OnModuleInit, OnApplicationShutdown {
  private timer: NodeJS.Timeout | null = null;
  private isRunning = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly reconciler: JourneyAnomalyReconciler,
    private readonly metrics: MetricsRegistry,
  ) {}

  onModuleInit(): void {
    if (!isAnomalySweepEnabled(process.env)) {
      logger.info('[ops-evidence-service] anomaly sweep is safe-off');
      return;
    }
    const run = () => {
      if (this.isRunning) {
        logger.warn('[ops-evidence-service] anomaly sweep skipped because the prior run is still active');
        return;
      }
      this.isRunning = true;
      void this.runOnce()
        .catch((error) => logger.error({ error }, '[ops-evidence-service] anomaly sweep failed'))
        .finally(() => { this.isRunning = false; });
    };
    run();
    this.timer = setInterval(run, SWEEP_INTERVAL_MS);
    logger.info({ limit: SWEEP_LIMIT, intervalMs: SWEEP_INTERVAL_MS }, '[ops-evidence-service] anomaly sweep started');
  }

  onApplicationShutdown(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  async runOnce(observedAt = new Date()): Promise<void> {
    try {
      const projections = await this.prisma.journeyProjection.findMany({
        where: { journeyType: { in: ['PAYMENT_ENROLLMENT', 'COMPLETION_CERTIFICATE'] } },
        select: { journeyType: true, businessKey: true },
        orderBy: { latestOccurredAt: 'asc' },
        take: SWEEP_LIMIT,
      });
      await Promise.all(projections.map((projection) => (
        projection.journeyType === 'PAYMENT_ENROLLMENT'
          ? this.reconciler.reconcilePaymentEnrollment(projection.businessKey, observedAt, SWEEP_GRACE_MS)
          : this.reconciler.reconcileCompletionCertificate(projection.businessKey, observedAt, SWEEP_GRACE_MS)
      )));
      this.metrics.increment('anomaly_sweep_completed_total');
      this.metrics.setGauge('anomaly_sweep_last_success_unixtime', Math.floor(observedAt.getTime() / 1_000));
    } catch (error) {
      this.metrics.increment('anomaly_sweep_failed_total');
      throw error;
    }
  }
}

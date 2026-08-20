import { Injectable, OnApplicationShutdown, OnModuleInit } from '@nestjs/common';
import { logger } from '@lms/logger';
import { KafkaQuarantineService } from './kafka-quarantine.service.js';

const INTERVAL_MS = 60 * 60_000;

export function isQuarantineExpiryEnabled(env: NodeJS.ProcessEnv): boolean {
  return env.ENABLE_EVIDENCE_QUARANTINE_EXPIRY === 'true' && Boolean(env.DATABASE_URL);
}

@Injectable()
export class QuarantineExpiryWorker implements OnModuleInit, OnApplicationShutdown {
  private timer: NodeJS.Timeout | null = null;

  constructor(private readonly quarantine: KafkaQuarantineService) {}

  onModuleInit(): void {
    if (!isQuarantineExpiryEnabled(process.env)) {
      logger.info('[ops-evidence-service] quarantine expiry worker is safe-off');
      return;
    }
    const run = () => void this.quarantine.expireDue().catch((error) => logger.error({ error }, '[ops-evidence-service] quarantine expiry failed'));
    run();
    this.timer = setInterval(run, INTERVAL_MS);
    logger.info({ intervalMs: INTERVAL_MS }, '[ops-evidence-service] quarantine expiry worker started');
  }

  onApplicationShutdown(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }
}

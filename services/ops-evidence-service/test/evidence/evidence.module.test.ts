import { MODULE_METADATA } from '@nestjs/common/constants';
import { InternalGuard } from '@lms/nestjs-common';
import { describe, expect, it } from 'vitest';
import { EvidenceModule } from '../../src/evidence/evidence.module.js';
import { EvidenceKafkaConsumer } from '../../src/evidence/evidence-kafka.consumer.js';
import { KafkaQuarantineService } from '../../src/evidence/kafka-quarantine.service.js';
import { QuarantineExpiryWorker } from '../../src/evidence/quarantine-expiry.worker.js';

describe('EvidenceModule', () => {
  it('registers InternalGuard for the protected ingestion route', () => {
    const providers = Reflect.getMetadata(MODULE_METADATA.PROVIDERS, EvidenceModule) as unknown[];
    expect(providers).toContain(InternalGuard);
  });

  it('registers the safe-off Kafka evidence consumer', () => {
    const providers = Reflect.getMetadata(MODULE_METADATA.PROVIDERS, EvidenceModule) as unknown[];
    expect(providers).toContain(EvidenceKafkaConsumer);
    expect(providers).toContain(KafkaQuarantineService);
    expect(providers).toContain(QuarantineExpiryWorker);
  });
});

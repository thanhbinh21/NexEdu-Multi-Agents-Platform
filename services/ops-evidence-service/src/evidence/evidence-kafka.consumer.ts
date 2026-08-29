import { Injectable, OnApplicationShutdown, OnModuleInit } from '@nestjs/common';
import { createConsumer, TOPICS, type KafkaEventEnvelope, type KafkaTopic } from '@lms/kafka-client';
import { logger } from '@lms/logger';
import { EvidenceIngestionService } from './evidence-ingestion.service.js';
import { PaymentEnrollmentProjectionUpdater } from '../journey/payment-enrollment-projection-updater.js';
import { CompletionCertificateProjectionUpdater } from '../journey/completion-certificate-projection-updater.js';
import { JourneyAnomalyReconciler } from '../anomaly/journey-anomaly-reconciler.js';
import { isEvidenceEnvelopeIngestible, parseEvidenceKafkaEnvelope } from './kafka-envelope-compatibility.js';
import { KafkaQuarantineService } from './kafka-quarantine.service.js';

const EVIDENCE_TOPICS: Array<{ topic: KafkaTopic; sourceService: string }> = [
  { topic: TOPICS.PAYMENT_ORDER_COMPLETED, sourceService: 'payment-service' },
  { topic: TOPICS.ENROLLMENT_CREATED, sourceService: 'learning-service' },
  { topic: TOPICS.COMPLETION_DECIDED, sourceService: 'learning-service' },
  { topic: TOPICS.CERTIFICATE_ISSUED, sourceService: 'learning-service' },
];

export function isEvidenceKafkaConsumerEnabled(env: NodeJS.ProcessEnv): boolean {
  return env.ENABLE_EVIDENCE_KAFKA_CONSUMER === 'true' && Boolean(env.KAFKA_BROKER);
}

export function projectionRefreshForEnvelope(
  envelope: Pick<KafkaEventEnvelope<unknown>, 'event_type' | 'data'>,
): { journey: 'PAYMENT_ENROLLMENT' | 'COMPLETION_CERTIFICATE'; key: string } | null {
  if (!envelope.data || typeof envelope.data !== 'object' || Array.isArray(envelope.data)) return null;
  const data = envelope.data as Record<string, unknown>;
  const isPaymentEnrollment = envelope.event_type === TOPICS.PAYMENT_ORDER_COMPLETED || envelope.event_type === TOPICS.ENROLLMENT_CREATED;
  const isCompletionCertificate = envelope.event_type === TOPICS.COMPLETION_DECIDED || envelope.event_type === TOPICS.CERTIFICATE_ISSUED;
  const value = isPaymentEnrollment ? data.order_id : isCompletionCertificate ? data.enrollment_id : null;
  if (typeof value !== 'string' || value.length === 0) return null;
  return isPaymentEnrollment
    ? { journey: 'PAYMENT_ENROLLMENT', key: value }
    : { journey: 'COMPLETION_CERTIFICATE', key: value };
}

@Injectable()
export class EvidenceKafkaConsumer implements OnModuleInit, OnApplicationShutdown {
  private consumer: Awaited<ReturnType<typeof createConsumer>> | null = null;

  constructor(
    private readonly ingestion: EvidenceIngestionService,
    private readonly paymentEnrollmentProjections: PaymentEnrollmentProjectionUpdater,
    private readonly completionCertificateProjections: CompletionCertificateProjectionUpdater,
    private readonly anomalyReconciler: JourneyAnomalyReconciler,
    private readonly quarantine: KafkaQuarantineService,
  ) {}

  async onModuleInit(): Promise<void> {
    if (!isEvidenceKafkaConsumerEnabled(process.env)) {
      logger.info('[ops-evidence-service] Kafka evidence consumer is safe-off');
      return;
    }

    const sourceByTopic = new Map(EVIDENCE_TOPICS.map((entry) => [entry.topic, entry.sourceService]));
    const consumer = await createConsumer('ops-evidence-service.reconciliation.v1');
    this.consumer = consumer;
    for (const { topic } of EVIDENCE_TOPICS) {
      await consumer.subscribe({ topic, fromBeginning: false });
    }
    await consumer.run({
      partitionsConsumedConcurrently: EVIDENCE_TOPICS.length,
      eachMessage: async ({ topic, message }) => {
        const sourceService = sourceByTopic.get(topic as KafkaTopic);
        if (!sourceService) throw new Error(`Unsupported evidence topic: ${topic}`);
        const value = message.value?.toString('utf-8') || '{}';
        const parsed = parseEvidenceKafkaEnvelope(value, topic);
        if (!parsed.ok) {
          await this.quarantine.quarantine({ topic, sourceService, rawValue: value, reason: parsed.reason, traceId: null });
          logger.warn({ topic, sourceService, reason: parsed.reason }, '[ops-evidence-service] malformed Kafka evidence event quarantined');
          return;
        }
        const envelope = parsed.envelope;
        const validation = isEvidenceEnvelopeIngestible(envelope, sourceService);
        if (!validation.ok) {
          await this.quarantine.quarantine({ topic, sourceService, rawValue: value, reason: validation.reason, traceId: envelope.trace_id });
          logger.warn({ topic, sourceService, reason: validation.reason }, '[ops-evidence-service] semantically invalid Kafka evidence event quarantined');
          return;
        }
        await this.ingestion.ingestKafkaEnvelope(envelope, sourceService);
        const refresh = projectionRefreshForEnvelope(envelope);
        const observedAt = new Date();
        if (refresh?.journey === 'PAYMENT_ENROLLMENT') {
          await this.paymentEnrollmentProjections.refresh(refresh.key, observedAt);
          await this.anomalyReconciler.reconcilePaymentEnrollment(refresh.key, observedAt, 5 * 60_000);
        }
        if (refresh?.journey === 'COMPLETION_CERTIFICATE') {
          await this.completionCertificateProjections.refresh(refresh.key, observedAt);
          await this.anomalyReconciler.reconcileCompletionCertificate(refresh.key, observedAt, 5 * 60_000);
        }
      },
    });
    logger.info({ topics: EVIDENCE_TOPICS.map(({ topic }) => topic) }, '[ops-evidence-service] Kafka evidence consumer started');
  }

  async onApplicationShutdown(): Promise<void> {
    await this.consumer?.disconnect().catch(() => undefined);
  }
}

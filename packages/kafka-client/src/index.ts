import KafkaJS from 'kafkajs';
import type { Admin, Producer, Consumer, EachMessagePayload, ITopicConfig } from 'kafkajs';
import { createHash, randomUUID } from 'crypto';
import { isIP } from 'node:net';
import { z } from 'zod';
import { context, metrics, propagation, ROOT_CONTEXT, SpanKind, SpanStatusCode, trace, type Context } from '@opentelemetry/api';

// ─── Kafka client (shared) ────────────────────────────────────────────────────

const { Kafka, Partitioners, ConfigResourceTypes, logLevel } = KafkaJS;
const kafka = new Kafka({
  clientId: process.env.KAFKA_CLIENT_ID || 'lms-platform',
  brokers: (process.env.KAFKA_BROKER || 'localhost:9092').split(',').map((b) => b.trim()),
  logCreator: () => ({ level }) => {
    const severity = level === logLevel.ERROR ? 'error' : level === logLevel.WARN ? 'warn' : level === logLevel.DEBUG ? 'debug' : 'info';
    console[severity](JSON.stringify({ event: 'kafka.client', code: `KAFKA_CLIENT_${severity.toUpperCase()}`, level: severity }));
  },
  retry: {
    initialRetryTime: 500,
    retries: 2, // Giam retry de khong spam log va khong block khi Kafka chua khoi dong
  },
});

type CommittedTopicOffsets = Array<{ topic: string; partitions: Array<{ partition: number; offset: string }> }>;
type HighWatermarks = Array<{ topic: string; partitions: Array<{ partition: number; high: string }> }>;
interface ConsumerLagState { groupId: string; topics: string[]; lag?: number; topicLags?: Array<{ topic: string; lag: number }>; reachable?: boolean; lastSuccessEpochSeconds?: number; sampling: boolean; timer?: NodeJS.Timeout }

export function calculateConsumerTopicLags(committed: CommittedTopicOffsets, highWatermarks: HighWatermarks): Array<{ topic: string; lag: number }> {
  const highByTopic = new Map(highWatermarks.map(({ topic, partitions }) => [topic,
    new Map(partitions.map(({ partition, high }) => [partition, Number(high)]))]));
  const result: Array<{ topic: string; lag: number }> = [];
  for (const { topic, partitions } of committed) {
    let topicTotal = 0;
    let topicSamples = 0;
    for (const { partition, offset } of partitions) {
      const committedOffset = Number(offset);
      const high = highByTopic.get(topic)?.get(partition);
      if (!Number.isSafeInteger(committedOffset) || committedOffset < 0 || !Number.isSafeInteger(high) || high! < committedOffset) continue;
      topicTotal += high! - committedOffset;
      topicSamples++;
    }
    if (topicSamples > 0) result.push({ topic, lag: topicTotal });
  }
  return result;
}

export function calculateConsumerOffsetLag(committed: CommittedTopicOffsets, highWatermarks: HighWatermarks): number | null {
  const topicLags = calculateConsumerTopicLags(committed, highWatermarks);
  if (topicLags.length === 0) return null;
  return topicLags.reduce((sum, entry) => sum + entry.lag, 0);
}

const consumerGroups = new WeakMap<Consumer, string>();
const activeConsumerLag = new Map<Consumer, ConsumerLagState>();
const kafkaMeter = metrics.getMeter('@lms/kafka-client');
kafkaMeter.createObservableGauge('kafka.consumer.offset_lag', {
  unit: '{message}',
  description: 'Committed-versus-high-watermark offset lag for active consumer groups in this process.',
}).addCallback((result) => {
  const deduped = new Map<string, { groupId: string; topic: string; lag: number }>();
  for (const state of activeConsumerLag.values()) {
    if (!state.topicLags) continue;
    for (const entry of state.topicLags) {
      const safeTopic = telemetryTopics.has(entry.topic) ? entry.topic : 'unknown';
      deduped.set(`${state.groupId}\0${safeTopic}`, { groupId: state.groupId, topic: safeTopic, lag: entry.lag });
    }
  }
  for (const item of deduped.values()) {
    result.observe(item.lag, { consumer_group: item.groupId, topic: item.topic });
  }
});
kafkaMeter.createObservableGauge('kafka.broker.available', {
  unit: '{broker}', description: 'Kafka Admin connectivity sample for active consumer groups.',
}).addCallback((result) => {
  const samples = [...activeConsumerLag.values()].filter((state) => state.reachable !== undefined);
  if (samples.length) result.observe(samples.every((state) => state.reachable) ? 1 : 0);
});
kafkaMeter.createObservableGauge('nexedu.telemetry.snapshot.last_success', {
  unit: 's', description: 'Unix epoch seconds of the most recent successful Kafka consumer lag snapshot.',
}).addCallback((result) => {
  const latestByGroup = new Map<string, number>();
  for (const state of activeConsumerLag.values()) {
    if (state.lastSuccessEpochSeconds === undefined) continue;
    const prev = latestByGroup.get(state.groupId) ?? 0;
    if (state.lastSuccessEpochSeconds > prev) latestByGroup.set(state.groupId, state.lastSuccessEpochSeconds);
  }
  for (const [groupId, epochSeconds] of latestByGroup.entries()) {
    result.observe(epochSeconds, { capability: 'kafka_lag', consumer_group: groupId });
  }
});

async function sampleConsumerGroup(state: ConsumerLagState): Promise<void> {
  if (state.sampling) return;
  state.sampling = true;
  const admin = kafka.admin({ retry: { retries: 0 } });
  let timeout: NodeJS.Timeout | undefined;
  try {
    const sample = async () => {
      await admin.connect();
      const committed = await admin.fetchOffsets({ groupId: state.groupId, topics: state.topics });
      const highWatermarks = await Promise.all(state.topics.map(async (topic) => ({
        topic,
        partitions: await admin.fetchTopicOffsets(topic),
      })));
      const topicLags = calculateConsumerTopicLags(committed, highWatermarks);
      state.topicLags = topicLags;
      state.lag = topicLags.length > 0 ? topicLags.reduce((sum, entry) => sum + entry.lag, 0) : undefined;
      state.reachable = true;
      state.lastSuccessEpochSeconds = Math.floor(Date.now() / 1_000);
    };
    await Promise.race([sample(), new Promise<never>((_, reject) => {
      timeout = setTimeout(() => { void admin.disconnect().catch(() => undefined); reject(new Error('KAFKA_METRICS_SAMPLE_TIMEOUT')); }, 5_000);
      timeout.unref();
    })]);
  } catch {
    state.lag = undefined;
    state.topicLags = undefined;
    state.reachable = false;
  } finally {
    if (timeout) clearTimeout(timeout);
    await admin.disconnect().catch(() => undefined);
    state.sampling = false;
  }
}

function isPrivateOtlpEndpoint(value: string | undefined): boolean {
  if (!value?.trim()) return false;
  try {
    const endpoint = new URL(value.trim());
    const host = endpoint.hostname;
    const ip = host.replace(/^\[|\]$/g, '');
    const privateHost = ['localhost', 'otel-collector', 'opentelemetry-collector', '[::1]'].includes(host)
      || (isIP(ip) === 4 && (/^127\./.test(ip) || /^10\./.test(ip) || /^192\.168\./.test(ip) || /^172\.(1[6-9]|2\d|3[01])\./.test(ip)))
      || (isIP(ip) === 6 && /^f[cd]/i.test(ip));
    return privateHost && ['http:', 'https:'].includes(endpoint.protocol)
      && endpoint.pathname === '/' && !endpoint.username && !endpoint.password && !endpoint.search && !endpoint.hash;
  } catch {
    return false;
  }
}

export function isKafkaTelemetryEnabled(): boolean {
  return isPrivateOtlpEndpoint(process.env.OTEL_EXPORTER_OTLP_ENDPOINT)
    && process.env.OTEL_SDK_DISABLED?.toLowerCase() !== 'true';
}

function trackConsumerLag(consumer: Consumer, topics: string[]): void {
  if (!isKafkaTelemetryEnabled()) return;
  const groupId = consumerGroups.get(consumer);
  if (!groupId) return;
  const state: ConsumerLagState = { groupId, topics, sampling: false };
  activeConsumerLag.set(consumer, state);
  const sample = () => { void sampleConsumerGroup(state); };
  const startTimer = () => {
    if (state.timer) return;
    state.timer = setInterval(sample, 30_000);
    state.timer.unref();
  };
  const clear = () => {
    if (state.timer) clearInterval(state.timer);
    state.timer = undefined;
    activeConsumerLag.delete(consumer);
  };
  const events = consumer.events;
  consumer.on(events.GROUP_JOIN, () => {
    state.lag = undefined;
    if (!activeConsumerLag.has(consumer)) activeConsumerLag.set(consumer, state);
    sample();
    startTimer();
  });
  for (const event of [events.DISCONNECT, events.CRASH, events.STOP]) consumer.on(event, clear);
  sample();
  startTimer();
}

let topicsReadyPromise: Promise<void> | null = null;
let aiBackgroundTopicsReadyPromise: Promise<void> | null = null;

export const AI_BACKGROUND_TOPICS = {
  JOBS: 'ai.background.jobs.v2',
  RETRY_30S: 'ai.background.jobs.v2.retry-30s',
  RETRY_30S_2: 'ai.background.jobs.v2.retry-30s-2',
  DEAD_LETTER: 'ai.background.jobs.v2.dlq',
  QUARANTINE: 'ai.background.jobs.v2.quarantine',
} as const;
const AI_BACKGROUND_TOPIC_NAMES = Object.values(AI_BACKGROUND_TOPICS);
const AI_BACKGROUND_RETENTION_MS = '604800000';

async function createMissingTopics(admin: Admin, topics: ITopicConfig[]): Promise<void> {
  const existing = new Set(await admin.listTopics());
  const missing = topics.filter(({ topic }) => !existing.has(topic));
  if (missing.length > 0) await admin.createTopics({ topics: missing, waitForLeaders: true });
}

/**
 * Provision the platform topics before a consumer subscribes to them.
 *
 * Kafka auto-topic creation is eventually consistent on a fresh single-node
 * broker. Subscribing to a batch of topics while that metadata is converging
 * can return UNKNOWN_TOPIC_OR_PARTITION for the later topics in the batch.
 * Creating the complete, known topic set is idempotent and gives every local
 * service the same startup contract.
 */
export async function ensureKafkaTopics(): Promise<void> {
  if (topicsReadyPromise) return topicsReadyPromise;

  topicsReadyPromise = (async () => {
    const admin = kafka.admin();
    await admin.connect();
    try {
      await createMissingTopics(admin, Object.values(TOPICS).map((topic) => ({
        topic,
        numPartitions: 1,
        replicationFactor: 1,
      })));
    } finally {
      await admin.disconnect().catch(() => undefined);
    }
  })().catch((err) => {
    topicsReadyPromise = null;
    throw err;
  });

  return topicsReadyPromise;
}

/** Explicitly provision and verify the v2 topics; never rely on broker auto-creation. */
export async function ensureAiBackgroundTopics(): Promise<void> {
  if (aiBackgroundTopicsReadyPromise) return aiBackgroundTopicsReadyPromise;
  aiBackgroundTopicsReadyPromise = (async () => {
    const admin = kafka.admin();
    await admin.connect();
    try {
      await createMissingTopics(admin, AI_BACKGROUND_TOPIC_NAMES.map((topic) => ({ topic, numPartitions: 3, replicationFactor: 1,
        configEntries: [{ name: 'retention.ms', value: AI_BACKGROUND_RETENTION_MS }] })));
      const metadata = await admin.fetchTopicMetadata({ topics: AI_BACKGROUND_TOPIC_NAMES });
      for (const topic of AI_BACKGROUND_TOPIC_NAMES) {
        const actual = metadata.topics.find((candidate) => candidate.name === topic);
        if (!actual || actual.partitions.length !== 3 || actual.partitions.some((partition) => partition.replicas.length !== 1)) {
          throw new Error('AI_BACKGROUND_TOPIC_PARTITION_CONFIG_MISMATCH');
        }
      }
      const configs = await admin.describeConfigs({ resources: AI_BACKGROUND_TOPIC_NAMES.map((name) => ({
        type: ConfigResourceTypes.TOPIC, name, configNames: ['retention.ms'],
      })), includeSynonyms: true });
      for (const resource of configs.resources) {
        const retention = resource.configEntries.find((entry) => entry.configName === 'retention.ms');
        if (resource.errorCode !== 0 || retention?.configValue !== AI_BACKGROUND_RETENTION_MS) {
          throw new Error('AI_BACKGROUND_TOPIC_RETENTION_MISMATCH');
        }
      }
    } finally {
      await admin.disconnect().catch(() => undefined);
    }
  })().catch((error) => {
    aiBackgroundTopicsReadyPromise = null;
    throw error;
  });
  return aiBackgroundTopicsReadyPromise;
}

export const createProducer = async (options: { allowAutoTopicCreation?: boolean } = {}): Promise<Producer> => {
  if (options.allowAutoTopicCreation === false) await ensureAiBackgroundTopics();
  const producer = kafka.producer({
    createPartitioner: Partitioners.LegacyPartitioner,
    allowAutoTopicCreation: options.allowAutoTopicCreation ?? true,
    idempotent: false,
  });
  try {
    await producer.connect();
    return producer;
  } catch (err) {
    // Don producer loi de caller co the tao ket noi moi khi broker phuc hoi.
    await producer.disconnect().catch(() => undefined);
    throw err;
  }
};

export const createConsumer = async (groupId: string): Promise<Consumer> => {
  await ensureKafkaTopics();
  const consumer = kafka.consumer({
    groupId,
    allowAutoTopicCreation: true,
    sessionTimeout: 30_000,
    heartbeatInterval: 3_000,
  });
  await consumer.connect();
  consumerGroups.set(consumer, groupId);
  return consumer;
};

// ─── Topics ───────────────────────────────────────────────────────────────────
// Theo project_structure.md — Phase 15/16: payment + retry + DLQ.
// Giu lai cac topic learning.* legacy de backward-compatible.

export const TOPICS = {
  // Payment flow (Phase 15)
  PAYMENT_ORDER_COMPLETED: 'payment.order.completed',
  PAYMENT_ORDER_COMPLETED_RETRY_5S: 'payment.order.completed.retry-5s',
  PAYMENT_ORDER_COMPLETED_RETRY_30S: 'payment.order.completed.retry-30s',
  PAYMENT_ORDER_COMPLETED_RETRY_30S_2: 'payment.order.completed.retry-30s-2',
  PAYMENT_ORDER_COMPLETED_RETRY_1M: 'payment.order.completed.retry-1m',
  CREATOR_PATH_ORDER_COMPLETED: 'payment.creator-path.order.completed.v1',
  CREATOR_PATH_ORDER_COMPLETED_RETRY_5S: 'payment.creator-path.order.completed.retry-5s',
  CREATOR_PATH_ORDER_COMPLETED_RETRY_30S: 'payment.creator-path.order.completed.retry-30s',
  CREATOR_PATH_ORDER_COMPLETED_RETRY_30S_2: 'payment.creator-path.order.completed.retry-30s-2',
  CREATOR_PATH_ORDER_COMPLETED_RETRY_1M: 'payment.creator-path.order.completed.retry-1m',
  PAYMENT_ORDER_REFUNDED: 'payment.order.refunded.v1',
  PAYMENT_ORDER_REFUNDED_RETRY_5S: 'payment.order.refunded.retry-5s',
  PAYMENT_ORDER_REFUNDED_RETRY_30S: 'payment.order.refunded.retry-30s',
  PAYMENT_ORDER_REFUNDED_RETRY_30S_2: 'payment.order.refunded.retry-30s-2',
  PAYMENT_ORDER_REFUNDED_RETRY_1M: 'payment.order.refunded.retry-1m',
  CREATOR_PATH_ORDER_REFUNDED: 'payment.creator-path.order.refunded.v1',
  CREATOR_PATH_ORDER_REFUNDED_RETRY_5S: 'payment.creator-path.order.refunded.retry-5s',
  CREATOR_PATH_ORDER_REFUNDED_RETRY_30S: 'payment.creator-path.order.refunded.retry-30s',
  CREATOR_PATH_ORDER_REFUNDED_RETRY_30S_2: 'payment.creator-path.order.refunded.retry-30s-2',
  CREATOR_PATH_ORDER_REFUNDED_RETRY_1M: 'payment.creator-path.order.refunded.retry-1m',

  // Creator wallet and payout notifications
  PAYMENT_EARNING_HELD: 'payment.earning.held.v1',
  PAYMENT_EARNING_HELD_RETRY_30S: 'payment.earning.held.retry-30s',
  PAYMENT_EARNING_HELD_RETRY_30S_2: 'payment.earning.held.retry-30s-2',
  PAYMENT_EARNING_AVAILABLE: 'payment.earning.available.v1',
  PAYMENT_EARNING_AVAILABLE_RETRY_30S: 'payment.earning.available.retry-30s',
  PAYMENT_EARNING_AVAILABLE_RETRY_30S_2: 'payment.earning.available.retry-30s-2',
  PAYOUT_REQUESTED: 'payment.payout.requested.v1',
  PAYOUT_REQUESTED_RETRY_30S: 'payment.payout.requested.retry-30s',
  PAYOUT_REQUESTED_RETRY_30S_2: 'payment.payout.requested.retry-30s-2',
  PAYOUT_STATUS_CHANGED: 'payment.payout.status-changed.v1',
  PAYOUT_STATUS_CHANGED_RETRY_30S: 'payment.payout.status-changed.retry-30s',
  PAYOUT_STATUS_CHANGED_RETRY_30S_2: 'payment.payout.status-changed.retry-30s-2',

  // Enrollment flow (Phase 16)
  PATH_ENROLLED: 'learning.path.enrolled.v1',
  PATH_ENROLLED_RETRY_30S: 'learning.path.enrolled.retry-30s',
  PATH_ENROLLED_RETRY_30S_2: 'learning.path.enrolled.retry-30s-2',
  ENROLLMENT_CREATED: 'learning.enrollment.created',
  ENROLLMENT_CREATED_RETRY_5S: 'learning.enrollment.created.retry-5s',
  ENROLLMENT_CREATED_RETRY_30S: 'learning.enrollment.created.retry-30s',
  ENROLLMENT_CREATED_RETRY_30S_2: 'learning.enrollment.created.retry-30s-2',
  ENROLLMENT_CREATED_RETRY_1M: 'learning.enrollment.created.retry-1m',
  COMPLETION_DECIDED: 'learning.completion.decided.v1',
  CERTIFICATE_ISSUED: 'learning.certificate.issued.v1',
  QA_QUESTION_CREATED: 'learning.qa.question.created.v1',
  QA_ANSWER_CREATED: 'learning.qa.answer.created.v1',
  QA_FOLLOW_UP_CREATED: 'learning.qa.followup.created.v1',

  // Bounded AI owner-effect reconciliation jobs (G3-derived A0 slice).
  AI_AGENT_JOBS: 'ai.agent.jobs.v1',
  AI_AGENT_JOBS_RETRY_5S: 'ai.agent.jobs.v1.retry-5s',
  AI_AGENT_JOBS_RETRY_30S: 'ai.agent.jobs.v1.retry-30s',
  AI_AGENT_JOBS_RETRY_1M: 'ai.agent.jobs.v1.retry-1m',

  // Dead letter (Phase 15)
  DEAD_LETTER: 'system.dead-letter',
} as const;

export type KafkaTopic = (typeof TOPICS)[keyof typeof TOPICS];

const telemetryTopics = new Set<string>([...Object.values(TOPICS), ...AI_BACKGROUND_TOPIC_NAMES]);
const messagingMeter = metrics.getMeter('@lms/kafka-client');
const retryPublished = messagingMeter.createCounter('messaging.kafka.retry.published');
const deadLetterPublished = messagingMeter.createCounter('messaging.kafka.dlq.published');
const consumedMessages = messagingMeter.createCounter('messaging.kafka.consumed');

async function sendWithTelemetry(producer: Producer, record: Parameters<Producer['send']>[0], parentContext: Context = context.active()): Promise<void> {
  const topic = telemetryTopics.has(record.topic) ? record.topic : 'unknown';
  const span = trace.getTracer('@lms/kafka-client').startSpan(`publish ${topic}`, {
    kind: SpanKind.PRODUCER,
    attributes: { 'messaging.system': 'kafka', 'messaging.destination.name': topic },
  }, parentContext);
  await context.with(trace.setSpan(parentContext, span), async () => {
    try {
      const carrier: Record<string, string> = {};
      propagation.inject(context.active(), carrier);
      await producer.send({ ...record, messages: record.messages.map((message) => ({
        ...message, headers: { ...message.headers, ...carrier },
      })) });
      if (topic === TOPICS.DEAD_LETTER) deadLetterPublished.add(1, { outcome: 'published' });
      else if (topic.includes('.retry-')) retryPublished.add(1, { outcome: 'published' });
    } catch (error) {
      span.setStatus({ code: SpanStatusCode.ERROR });
      span.setAttribute('error.type', 'KAFKA_PUBLISH_FAILED');
      throw error;
    } finally { span.end(); }
  });
}

export const createAiBackgroundConsumer = async (groupId: string): Promise<Consumer> => {
  await ensureAiBackgroundTopics();
  const consumer = kafka.consumer({ groupId, allowAutoTopicCreation: false,
    sessionTimeout: 30_000, heartbeatInterval: 3_000 });
  await consumer.connect();
  consumerGroups.set(consumer, groupId);
  return consumer;
};

function deliveryFailure(code: string): void {
  const span = trace.getSpan(context.active());
  span?.setStatus({ code: SpanStatusCode.ERROR });
  span?.setAttribute('error.type', code);
}

// ─── Zod Schemas for Kafka Event Validation ───────────────────────────────────

const PaymentOrderCompletedCanonicalSchema = z.object({
  order_id: z.string().uuid(),
  user_id: z.string().min(1),
  course_id: z.string().uuid(),
  course_version_id: z.string().uuid(),
  instructor_id: z.string(),
  amount: z.number().positive(),
  currency: z.string(),
  payment_method: z.enum(['sepay', 'vnpay']),
  payment_reference: z.string().min(1),
  provider_transaction_id: z.string().min(1),
  paid_at: z.string().datetime(),
  instructor_share_ratio: z.number().gt(0).lt(1).optional(),
  platform_fee_ratio: z.number().gt(0).lt(1).optional(),
});

// Legacy VNPay messages already in Kafka remain consumable during rollout. New
// producers must emit only the provider-neutral canonical fields above.
export const PaymentOrderCompletedSchema = z.preprocess((input) => {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return input;
  const value = input as Record<string, unknown>;
  if (value.payment_reference && value.provider_transaction_id) return value;
  if (value.payment_method === 'vnpay') {
    return {
      ...value,
      payment_reference: value.vnp_txn_ref,
      provider_transaction_id: value.vnp_transaction_no,
    };
  }
  return value;
}, PaymentOrderCompletedCanonicalSchema) as z.ZodType<{
  order_id: string;
  user_id: string;
  course_id: string;
  course_version_id: string;
  instructor_id: string;
  amount: number;
  currency: string;
  payment_method: 'sepay' | 'vnpay';
  payment_reference: string;
  provider_transaction_id: string;
  paid_at: string;
  instructor_share_ratio?: number;
  platform_fee_ratio?: number;
}>;

export const PaymentOrderRefundedSchema = z.object({
  order_id: z.string().uuid(),
  user_id: z.string().min(1),
  course_id: z.string().uuid(),
  course_version_id: z.string().uuid(),
  refund_reason: z.string().min(1),
  external_refund_reference: z.string().min(1).nullable().optional(),
  refunded_at: z.string().datetime(),
});

const CreatorPathOrderLineSchema = z.object({
  line_id: z.string().min(1).max(160),
  content_id: z.string().uuid(),
  course_version_id: z.string().uuid(),
  content_title: z.string().min(1).max(200),
  content_slug: z.string().max(200).nullable(),
  unit_price_vnd: z.number().int().nonnegative(),
  charged_amount_vnd: z.number().int().nonnegative(),
  access_at_quote: z.enum(['NEW', 'ALREADY_OWNED']),
});

export const CreatorPathOrderCompletedSchema = z.object({
  pricing_model: z.literal('PATH_FIXED').optional(),
  path_price_vnd: z.number().int().positive().optional(),
  order_id: z.string().uuid(),
  user_id: z.string().min(1),
  creator_id: z.string().min(1),
  creator_path_id: z.string().uuid(),
  path_revision: z.number().int().nonnegative(),
  path_fingerprint: z.string().min(1).max(128),
  path_title: z.string().min(1).max(200),
  learning_mode: z.enum(['FREE', 'SEQUENTIAL']).optional(),
  content_order: z.array(z.string().min(1).max(160)).min(1).max(200).optional(),
  entries: z.array(CreatorPathOrderLineSchema).min(1).max(200),
  amount: z.number().positive(),
  currency: z.string().min(3).max(3),
  payment_method: z.enum(['sepay', 'vnpay']),
  payment_reference: z.string().min(1),
  provider_transaction_id: z.string().min(1),
  paid_at: z.string().datetime(),
  instructor_share_ratio: z.number().gt(0).lt(1).optional(),
  platform_fee_ratio: z.number().gt(0).lt(1).optional(),
}).superRefine((event, context) => {
  const lineIds = new Set<string>();
  const contentIds = new Set<string>();
  let total = 0;
  for (const [index, entry] of event.entries.entries()) {
    if (lineIds.has(entry.line_id) || contentIds.has(entry.content_id)) {
      context.addIssue({ code: z.ZodIssueCode.custom, path: ['entries', index], message: 'DUPLICATE_PATH_ORDER_LINE' });
    }
    lineIds.add(entry.line_id);
    contentIds.add(entry.content_id);
    if (event.pricing_model === 'PATH_FIXED' ? (entry.unit_price_vnd !== 0 || entry.charged_amount_vnd !== 0) : (entry.access_at_quote === 'ALREADY_OWNED' && entry.charged_amount_vnd !== 0)
      || (entry.access_at_quote === 'NEW' && entry.charged_amount_vnd !== entry.unit_price_vnd)) {
      context.addIssue({ code: z.ZodIssueCode.custom, path: ['entries', index], message: 'INVALID_PATH_ORDER_LINE_AMOUNT' });
    }
    total += entry.charged_amount_vnd;
  }
  if (event.content_order && (new Set(event.content_order).size !== event.content_order.length
    || event.content_order.length !== contentIds.size
    || event.content_order.some((contentId) => !contentIds.has(contentId)))) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['content_order'], message: 'PATH_ORDER_CONTENTS_MISMATCH' });
  }
  if (event.pricing_model === 'PATH_FIXED'
    ? event.path_price_vnd !== event.amount
    : total !== event.amount || event.path_price_vnd !== undefined) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['amount'], message: 'PATH_ORDER_TOTAL_MISMATCH' });
  }
});

export const CreatorPathOrderRefundedSchema = z.object({
  pricing_model: z.literal('PATH_FIXED').optional(),
  order_id: z.string().uuid(),
  user_id: z.string().min(1),
  creator_path_id: z.string().uuid(),
  path_revision: z.number().int().nonnegative(),
  path_fingerprint: z.string().min(1).max(128),
  entries: z.array(z.object({
    line_id: z.string().min(1).max(160),
    content_id: z.string().uuid(),
    course_version_id: z.string().uuid(),
    access_at_quote: z.enum(['NEW', 'ALREADY_OWNED']),
  }).strict()).min(1).max(200),
  refund_reason: z.string().min(1),
  external_refund_reference: z.string().min(1).nullable().optional(),
  refunded_at: z.string().datetime(),
});

const CreatorEarningNotificationSchema = z.object({
  earning_id: z.string().uuid(),
  order_id: z.string().uuid(),
  creator_id: z.string().min(1),
  amount_vnd: z.number().int().positive(),
  available_at: z.string().datetime(),
  gross_amount_vnd: z.number().int().positive().optional(),
  platform_fee_vnd: z.number().int().nonnegative().optional(),
}).strict().refine(data => (data.gross_amount_vnd === undefined && data.platform_fee_vnd === undefined)
  || (data.platform_fee_vnd !== undefined && data.gross_amount_vnd === data.amount_vnd + data.platform_fee_vnd));

export const PaymentEarningHeldSchema = CreatorEarningNotificationSchema;
export const PaymentEarningAvailableSchema = CreatorEarningNotificationSchema;

const PayoutStatusSchema = z.enum(['PENDING', 'APPROVED', 'REJECTED', 'PAID']);
export const PayoutRequestedSchema = z.object({
  payout_id: z.string().uuid(),
  creator_id: z.string().min(1),
  amount_vnd: z.number().int().positive(),
  requested_at: z.string().datetime(),
}).strict();

export const PayoutStatusChangedSchema = z.object({
  payout_id: z.string().uuid(),
  creator_id: z.string().min(1),
  amount_vnd: z.number().int().positive(),
  status: PayoutStatusSchema,
  changed_at: z.string().datetime(),
}).strict();

export const PathEnrolledSchema = z.object({
  user_id: z.string().min(1),
  creator_id: z.string().min(1),
  creator_path_id: z.string().uuid(),
  path_title: z.string().min(1),
  order_id: z.string().uuid().optional(),
  path_revision: z.number().int().nonnegative(),
}).strict();
export type PathEnrolledEvent = z.infer<typeof PathEnrolledSchema>;

export const EnrollmentCreatedSchema = z.object({
  creator_id: z.string().min(1).optional(),
  user_id: z.string().min(1),
  course_id: z.string().uuid(),
  course_version_id: z.string().uuid(),
  order_id: z.string(),
  enrolled_at: z.string().datetime(),
  enrollment_kind: z.enum(['TRIAL', 'FULL']).optional(),
  creator_path_id: z.string().uuid().optional(),
});

export const CompletionDecidedSchema = z.object({
  enrollment_id: z.string().uuid(),
  user_id: z.string().min(1),
  course_id: z.string().uuid(),
  course_version_id: z.string().optional(),
  outcome: z.enum(['COMPLETED', 'INELIGIBLE']),
  decision_fingerprint: z.string().min(1),
  evaluated_at: z.string().datetime(),
});

const CourseCertificateIssuedSchema = z.object({
  certificate_type: z.literal('COURSE').optional(),
  certificate_number: z.string().min(1),
  user_id: z.string().min(1),
  course_id: z.string().uuid(),
  course_version_id: z.string().optional(),
  enrollment_id: z.string().uuid(),
  completion_decision_id: z.string().uuid(),
  issued_at: z.string().datetime(),
});

const CreatorPathCertificateIssuedSchema = z.object({
  certificate_type: z.literal('CREATOR_PATH'),
  certificate_number: z.string().min(1),
  user_id: z.string().min(1),
  creator_path_id: z.string().min(1),
  creator_path_revision: z.number().int().nonnegative(),
  creator_path_title: z.string().trim().min(1).max(300),
  creator_path_enrollment_manifest_id: z.string().uuid(),
  completion_evidence_hash: z.string().min(1),
  issued_at: z.string().datetime(),
});

export const CertificateIssuedSchema = z.union([
  CourseCertificateIssuedSchema,
  CreatorPathCertificateIssuedSchema,
]);

export const QaQuestionCreatedSchema = z.object({
  question_id: z.string().min(1),
  actor_user_id: z.string().min(1),
  recipient_user_id: z.string().min(1),
  course_id: z.string().uuid(),
  course_version_id: z.string().uuid().optional(),
  creator_path_id: z.string().uuid().optional(),
  creator_path_revision: z.number().int().nonnegative().optional(),
  lesson_id: z.string().min(1).optional(),
  title: z.string().min(1),
  created_at: z.string().datetime(),
});

export const QaAnswerCreatedSchema = z.object({
  answer_id: z.string().min(1),
  question_id: z.string().min(1),
  actor_user_id: z.string().min(1),
  recipient_user_id: z.string().min(1),
  course_id: z.string().uuid(),
  course_version_id: z.string().uuid().optional(),
  creator_path_id: z.string().uuid().optional(),
  creator_path_revision: z.number().int().nonnegative().optional(),
  lesson_id: z.string().min(1).optional(),
  created_at: z.string().datetime(),
});

export const QaFollowUpCreatedSchema = z.object({
  activity_id: z.string().min(1),
  activity_type: z.enum(['FOLLOW_UP', 'REOPENED']),
  answer_id: z.string().min(1).nullable().optional(),
  question_id: z.string().min(1),
  actor_user_id: z.string().min(1),
  recipient_user_id: z.string().min(1),
  course_id: z.string().uuid(),
  course_version_id: z.string().uuid().optional(),
  creator_path_id: z.string().uuid().optional(),
  creator_path_revision: z.number().int().nonnegative().optional(),
  lesson_id: z.string().min(1).optional(),
  created_at: z.string().datetime(),
});

export type ValidatedPaymentOrderCompleted = z.infer<typeof PaymentOrderCompletedSchema>;
export type ValidatedPaymentOrderRefunded = z.infer<typeof PaymentOrderRefundedSchema>;
export type ValidatedCreatorPathOrderCompleted = z.infer<typeof CreatorPathOrderCompletedSchema>;
export type ValidatedCreatorPathOrderRefunded = z.infer<typeof CreatorPathOrderRefundedSchema>;
export type ValidatedEnrollmentCreated = z.infer<typeof EnrollmentCreatedSchema>;
export type ValidatedCompletionDecided = z.infer<typeof CompletionDecidedSchema>;
export type ValidatedCertificateIssued = z.infer<typeof CertificateIssuedSchema>;
export type ValidatedQaQuestionCreated = z.infer<typeof QaQuestionCreatedSchema>;
export type ValidatedQaAnswerCreated = z.infer<typeof QaAnswerCreatedSchema>;
export type ValidatedQaFollowUpCreated = z.infer<typeof QaFollowUpCreatedSchema>;


/**
 * Validate Kafka event payload against Zod schema.
 * Returns the parsed data on success, null on failure (and logs).
 */
export function validateKafkaEvent<T>(
  schema: z.ZodSchema<T>,
  data: unknown,
  eventType: string,
  logger: { warn: (args: object, msg: string) => void; error: (args: object, msg: string) => void },
): T | null {
  const result = schema.safeParse(data);
  if (!result.success) {
    const issues = result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    logger.warn(
      { eventType, issues, data },
      `Kafka event ${eventType} failed Zod validation — rejecting`,
    );
    return null;
  }
  return result.data;
}

// ─── Typed Events ─────────────────────────────────────────────────────────────

export interface KafkaEventEnvelope<T> {
  event_id: string;
  event_type: string;
  /** Optional only while consuming pre-Phase-4 envelopes. New producers emit 1. */
  schema_version?: number;
  timestamp: string;
  trace_id: string;
  /** Stable business journey identifier; defaults to the partition key or event ID. */
  correlation_id?: string;
  /** ID of the event or command that caused this event, when available. */
  causation_id?: string;
  data: T;
}

export interface PaymentOrderCompletedEvent {
  order_id: string;
  user_id: string;
  course_id: string;
  course_version_id: string;
  instructor_id: string;
  amount: number;
  currency: string;
  payment_method: 'sepay' | 'vnpay';
  payment_reference: string;
  provider_transaction_id: string;
  paid_at: string;
  instructor_share_ratio?: number;
  platform_fee_ratio?: number;
}

export interface PaymentOrderRefundedEvent {
  order_id: string;
  user_id: string;
  course_id: string;
  course_version_id: string;
  refund_reason: string;
  external_refund_reference?: string | null;
  refunded_at: string;
}

export type CreatorPathOrderLineEvent = z.infer<typeof CreatorPathOrderLineSchema>;

export interface CreatorPathOrderCompletedEvent {
  order_id: string;
  user_id: string;
  creator_id: string;
  creator_path_id: string;
  path_revision: number;
  path_fingerprint: string;
  path_title: string;
  learning_mode?: 'FREE' | 'SEQUENTIAL';
  content_order?: string[];
  entries: CreatorPathOrderLineEvent[];
  amount: number;
  currency: string;
  payment_method: 'sepay' | 'vnpay';
  payment_reference: string;
  provider_transaction_id: string;
  paid_at: string;
  instructor_share_ratio?: number;
  platform_fee_ratio?: number;
}

export interface CreatorPathOrderRefundedEvent {
  order_id: string;
  user_id: string;
  creator_path_id: string;
  path_revision: number;
  path_fingerprint: string;
  entries: Array<Pick<CreatorPathOrderLineEvent, 'line_id' | 'content_id' | 'course_version_id' | 'access_at_quote'>>;
  refund_reason: string;
  external_refund_reference?: string | null;
  refunded_at: string;
}

export type PaymentEarningHeldEvent = z.infer<typeof PaymentEarningHeldSchema>;

export type PaymentEarningAvailableEvent = PaymentEarningHeldEvent;

export interface PayoutRequestedEvent {
  payout_id: string;
  creator_id: string;
  amount_vnd: number;
  requested_at: string;
}

export interface PayoutStatusChangedEvent {
  payout_id: string;
  creator_id: string;
  amount_vnd: number;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'PAID';
  changed_at: string;
}

export type EnrollmentCreatedEvent = z.infer<typeof EnrollmentCreatedSchema>;

export interface CompletionDecidedEvent {
  enrollment_id: string;
  user_id: string;
  course_id: string;
  course_version_id: string;
  outcome: 'COMPLETED' | 'INELIGIBLE';
  decision_fingerprint: string;
  evaluated_at: string;
}

export interface CourseCertificateIssuedEvent {
  certificate_type?: 'COURSE';
  certificate_number: string;
  user_id: string;
  course_id: string;
  course_version_id: string;
  enrollment_id: string;
  completion_decision_id: string;
  issued_at: string;
}

export interface CreatorPathCertificateIssuedEvent {
  certificate_type: 'CREATOR_PATH';
  certificate_number: string;
  user_id: string;
  creator_path_id: string;
  creator_path_revision: number;
  creator_path_title: string;
  creator_path_enrollment_manifest_id: string;
  completion_evidence_hash: string;
  issued_at: string;
}

export type CertificateIssuedEvent = CourseCertificateIssuedEvent | CreatorPathCertificateIssuedEvent;

export interface QaQuestionCreatedEvent {
  question_id: string;
  actor_user_id: string;
  recipient_user_id: string;
  course_id: string;
  course_version_id?: string;
  creator_path_id?: string;
  creator_path_revision?: number;
  lesson_id?: string;
  title: string;
  created_at: string;
}

export interface QaAnswerCreatedEvent {
  answer_id: string;
  question_id: string;
  actor_user_id: string;
  recipient_user_id: string;
  course_id: string;
  course_version_id?: string;
  creator_path_id?: string;
  creator_path_revision?: number;
  lesson_id?: string;
  created_at: string;
}

export type QaFollowUpCreatedEvent = z.infer<typeof QaFollowUpCreatedSchema>;

// Ban do type theo topic de ep kieu khi publish/consume.
export interface TopicEventMap {
  [TOPICS.PAYMENT_ORDER_COMPLETED]: PaymentOrderCompletedEvent;
  [TOPICS.PAYMENT_ORDER_COMPLETED_RETRY_5S]: PaymentOrderCompletedEvent;
  [TOPICS.PAYMENT_ORDER_COMPLETED_RETRY_30S]: PaymentOrderCompletedEvent;
  [TOPICS.PAYMENT_ORDER_COMPLETED_RETRY_30S_2]: PaymentOrderCompletedEvent;
  [TOPICS.PAYMENT_ORDER_COMPLETED_RETRY_1M]: PaymentOrderCompletedEvent;
  [TOPICS.CREATOR_PATH_ORDER_COMPLETED]: CreatorPathOrderCompletedEvent;
  [TOPICS.CREATOR_PATH_ORDER_COMPLETED_RETRY_5S]: CreatorPathOrderCompletedEvent;
  [TOPICS.CREATOR_PATH_ORDER_COMPLETED_RETRY_30S]: CreatorPathOrderCompletedEvent;
  [TOPICS.CREATOR_PATH_ORDER_COMPLETED_RETRY_30S_2]: CreatorPathOrderCompletedEvent;
  [TOPICS.CREATOR_PATH_ORDER_COMPLETED_RETRY_1M]: CreatorPathOrderCompletedEvent;
  [TOPICS.PAYMENT_ORDER_REFUNDED]: PaymentOrderRefundedEvent;
  [TOPICS.PAYMENT_ORDER_REFUNDED_RETRY_5S]: PaymentOrderRefundedEvent;
  [TOPICS.PAYMENT_ORDER_REFUNDED_RETRY_30S]: PaymentOrderRefundedEvent;
  [TOPICS.PAYMENT_ORDER_REFUNDED_RETRY_30S_2]: PaymentOrderRefundedEvent;
  [TOPICS.PAYMENT_ORDER_REFUNDED_RETRY_1M]: PaymentOrderRefundedEvent;
  [TOPICS.CREATOR_PATH_ORDER_REFUNDED]: CreatorPathOrderRefundedEvent;
  [TOPICS.CREATOR_PATH_ORDER_REFUNDED_RETRY_5S]: CreatorPathOrderRefundedEvent;
  [TOPICS.CREATOR_PATH_ORDER_REFUNDED_RETRY_30S]: CreatorPathOrderRefundedEvent;
  [TOPICS.CREATOR_PATH_ORDER_REFUNDED_RETRY_30S_2]: CreatorPathOrderRefundedEvent;
  [TOPICS.CREATOR_PATH_ORDER_REFUNDED_RETRY_1M]: CreatorPathOrderRefundedEvent;
  [TOPICS.PAYMENT_EARNING_HELD]: PaymentEarningHeldEvent;
  [TOPICS.PAYMENT_EARNING_HELD_RETRY_30S]: PaymentEarningHeldEvent;
  [TOPICS.PAYMENT_EARNING_HELD_RETRY_30S_2]: PaymentEarningHeldEvent;
  [TOPICS.PAYMENT_EARNING_AVAILABLE]: PaymentEarningAvailableEvent;
  [TOPICS.PAYMENT_EARNING_AVAILABLE_RETRY_30S]: PaymentEarningAvailableEvent;
  [TOPICS.PAYMENT_EARNING_AVAILABLE_RETRY_30S_2]: PaymentEarningAvailableEvent;
  [TOPICS.PAYOUT_REQUESTED]: PayoutRequestedEvent;
  [TOPICS.PAYOUT_REQUESTED_RETRY_30S]: PayoutRequestedEvent;
  [TOPICS.PAYOUT_REQUESTED_RETRY_30S_2]: PayoutRequestedEvent;
  [TOPICS.PAYOUT_STATUS_CHANGED]: PayoutStatusChangedEvent;
  [TOPICS.PAYOUT_STATUS_CHANGED_RETRY_30S]: PayoutStatusChangedEvent;
  [TOPICS.PAYOUT_STATUS_CHANGED_RETRY_30S_2]: PayoutStatusChangedEvent;
  [TOPICS.PATH_ENROLLED]: PathEnrolledEvent;
  [TOPICS.PATH_ENROLLED_RETRY_30S]: PathEnrolledEvent;
  [TOPICS.PATH_ENROLLED_RETRY_30S_2]: PathEnrolledEvent;
  [TOPICS.ENROLLMENT_CREATED]: EnrollmentCreatedEvent;
  [TOPICS.ENROLLMENT_CREATED_RETRY_5S]: EnrollmentCreatedEvent;
  [TOPICS.ENROLLMENT_CREATED_RETRY_30S]: EnrollmentCreatedEvent;
  [TOPICS.ENROLLMENT_CREATED_RETRY_30S_2]: EnrollmentCreatedEvent;
  [TOPICS.ENROLLMENT_CREATED_RETRY_1M]: EnrollmentCreatedEvent;
  [TOPICS.COMPLETION_DECIDED]: CompletionDecidedEvent;
  [TOPICS.CERTIFICATE_ISSUED]: CertificateIssuedEvent;
  [TOPICS.QA_QUESTION_CREATED]: QaQuestionCreatedEvent;
  [TOPICS.QA_ANSWER_CREATED]: QaAnswerCreatedEvent;
  [TOPICS.QA_FOLLOW_UP_CREATED]: QaFollowUpCreatedEvent;
  [TOPICS.AI_AGENT_JOBS]: unknown;
  [TOPICS.AI_AGENT_JOBS_RETRY_5S]: unknown;
  [TOPICS.AI_AGENT_JOBS_RETRY_30S]: unknown;
  [TOPICS.AI_AGENT_JOBS_RETRY_1M]: unknown;
  [TOPICS.DEAD_LETTER]: unknown;
}

// ─── Publish helper ───────────────────────────────────────────────────────────

/**
 * Publish typed event voi envelope chuan (event_id, timestamp, trace_id).
 * Key message = entity id (order_id / user_id) de giu thu tu theo partition.
 */
export async function publishEvent<T extends KafkaTopic>(
  producer: Producer,
  topic: T,
  data: TopicEventMap[T],
  options: {
    traceId?: string;
    key?: string;
    eventId?: string;
    correlationId?: string;
    causationId?: string;
    traceParent?: string;
    headers?: Record<string, string>;
  } = {},
): Promise<void> {
  const eventId = options.eventId || randomUUID();
  const envelope: KafkaEventEnvelope<TopicEventMap[T]> = {
    event_id: eventId,
    event_type: topic,
    schema_version: 1,
    timestamp: new Date().toISOString(),
    trace_id: options.traceId || randomUUID(),
    correlation_id: options.correlationId || options.key || eventId,
    ...(options.causationId ? { causation_id: options.causationId } : {}),
    data,
  };

  const parentContext = options.traceParent
    ? propagation.extract(ROOT_CONTEXT, { traceparent: options.traceParent })
    : context.active();
  await sendWithTelemetry(producer, {
    topic,
    messages: [
      {
        key: options.key ?? null,
        value: JSON.stringify(envelope),
        headers: {
          'x-trace-id': envelope.trace_id,
          'x-event-id': envelope.event_id,
          'x-event-type': topic,
          'x-schema-version': String(envelope.schema_version),
          'x-correlation-id': envelope.correlation_id || '',
          ...(envelope.causation_id ? { 'x-causation-id': envelope.causation_id } : {}),
          ...(options.headers || {}),
        },
      },
    ],
  }, parentContext);
}

// ─── Retry + DLQ consumer wrapper ─────────────────────────────────────────────
//
// Kafka khong co native delayed queue. Pattern: initial attempt -> retry-30s -> retry-30s-2 -> DLQ.
// Retry topics keep dueAt in Kafka headers; only retry consumers wait, with heartbeats.

export interface RetryPolicy {
  /** Topic goc chinh (source of truth). */
  mainTopic: KafkaTopic;
  /** Retry deliveries in order; dueAt is durably stored in Kafka headers. */
  retryChain: Array<{ topic: KafkaTopic; delayMs: number }>;
  /** Topic cuoi khi het retry. */
  deadLetterTopic: KafkaTopic;
}

export interface ConsumeOptions<T> {
  /** Topic hien tai subscribe (main hoac mot retry topic). */
  topic: KafkaTopic;
  groupId: string;
  /** Handler xu ly event. Throw de kich hoat retry. */
  handler: (event: KafkaEventEnvelope<T>, raw: EachMessagePayload) => Promise<void>;
  /** Chinh sach retry. Neu bo qua, fail = throw ra khong retry. */
  retry?: RetryPolicy;
  /** Log callback (optional). */
  onError?: (err: unknown, raw: EachMessagePayload) => void;
}

export interface TopicConsumerRoute<T = unknown> {
  /** Topic to subscribe to. Multiple routes share one Kafka consumer. */
  topic: KafkaTopic;
  /** Stable business handler identity carried through retry and DLQ. */
  consumerId: string;
  /** Payload schema checked before invoking the registered handler. */
  schema?: z.ZodTypeAny;
  /** Handler for the decoded event envelope. Throw to activate retry/DLQ. */
  handler: (event: KafkaEventEnvelope<T>, raw: EachMessagePayload) => Promise<void>;
  /** Optional retry policy for this topic. */
  retry?: RetryPolicy;
  /** Optional error observer for this route. */
  onError?: (err: unknown, raw: EachMessagePayload) => void;
}

export interface ConsumeTopicRoutesOptions {
  routes: Array<TopicConsumerRoute<any>>;
  /** Number of partitions processed concurrently by KafkaJS. */
  partitionsConsumedConcurrently?: number;
}

export const KafkaEventEnvelopeSchema = z.object({
  event_id: z.string().min(1),
  event_type: z.string().min(1),
  schema_version: z.number().int().positive().optional(),
  timestamp: z.string().datetime(),
  trace_id: z.string().min(1),
  correlation_id: z.string().optional(),
  causation_id: z.string().optional(),
  data: z.unknown(),
}).passthrough();

function getNumberHeader(payload: EachMessagePayload, key: string): number {
  const raw = payload.message.headers?.[key];
  if (!raw) return 0;
  const s = Buffer.isBuffer(raw) ? raw.toString('utf-8') : String(raw);
  const n = parseInt(s, 10);
  return Number.isFinite(n) ? n : 0;
}

function getHeader(payload: EachMessagePayload, key: string): string | null {
  const raw = payload.message.headers?.[key];
  if (raw === undefined || raw === null) return null;
  return Buffer.isBuffer(raw) ? raw.toString('utf-8') : String(raw);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForRetry(ms: number, heartbeat: EachMessagePayload['heartbeat']): Promise<void> {
  // Only a retry topic waits. The source business topic has already been committed.
  for (let remaining = ms; remaining > 0; remaining -= 3_000) {
    await heartbeat();
    await sleep(Math.min(remaining, 3_000));
  }
  await heartbeat();
}

function stableFailureCode(err: unknown): string {
  if (err instanceof Error && err.message === 'INVALID_EVENT_ENVELOPE') return 'INVALID_EVENT_ENVELOPE';
  if (err instanceof Error && err.message === 'INVALID_EVENT_PAYLOAD') return 'INVALID_EVENT_PAYLOAD';
  return 'HANDLER_FAILED';
}

async function publishDeadLetter(
  consumer: Consumer,
  producer: Producer,
  retry: RetryPolicy,
  route: TopicConsumerRoute<any>,
  payload: EachMessagePayload,
  value: string,
  eventId: string,
  traceId: string,
  retryCount: number,
  failureCode: string,
): Promise<void> {
  await sendWithTelemetry(producer, {
    topic: retry.deadLetterTopic,
    messages: [{
      key: payload.message.key,
      value,
      headers: {
        'x-original-topic': retry.mainTopic,
        'x-consumer-id': route.consumerId,
        'x-event-id': eventId,
        'x-retry-count': String(retryCount),
        'x-trace-id': traceId,
      'x-failure-code': failureCode,
      },
    }],
  });
  await commitMessage(consumer, payload);
}

function getRetryStage(topic: KafkaTopic): string {
  const segments = topic.split('.');
  return segments[segments.length - 1] || topic;
}

function nextOffset(offset: string): string {
  return (BigInt(offset) + 1n).toString();
}

async function commitMessage(consumer: Consumer, payload: EachMessagePayload): Promise<void> {
  await consumer.commitOffsets([
    {
      topic: payload.topic,
      partition: payload.partition,
      offset: nextOffset(payload.message.offset),
    },
  ]);
}

async function processRoutedMessage(
  consumer: Consumer,
  producer: Producer,
  route: TopicConsumerRoute<any>,
  payload: EachMessagePayload,
): Promise<void> {
  const { topic, handler, retry, onError } = route;
  const rawRecipient = payload.message.headers?.['x-consumer-id'];
  const recipient = Array.isArray(rawRecipient) ? rawRecipient[0]?.toString() : rawRecipient?.toString();
  if (retry && topic !== retry.mainTopic && recipient && recipient !== route.consumerId) {
    await commitMessage(consumer, payload);
    return;
  }

  if (retry && topic !== retry.mainTopic) {
    const dueAt = getHeader(payload, 'x-due-at');
    const dueAtMs = dueAt ? Date.parse(dueAt) : Number.NaN;
    if (Number.isFinite(dueAtMs) && dueAtMs > Date.now()) {
      await waitForRetry(dueAtMs - Date.now(), payload.heartbeat);
    }
  }

  const value = payload.message.value?.toString('utf-8') || '{}';
  let envelope: KafkaEventEnvelope<any> | null = null;
  const retryCount = getNumberHeader(payload, 'x-retry-count');
  const eventIdFromHeader = getHeader(payload, 'x-event-id') || createHash('sha256').update(value).digest('hex');
  const traceIdFromHeader = getHeader(payload, 'x-trace-id') || '';

  try {
    envelope = JSON.parse(value) as KafkaEventEnvelope<any>;
  } catch {
    deliveryFailure('INVALID_EVENT_JSON');
    if (retry) {
      await publishDeadLetter(consumer, producer, retry, route, payload, value, eventIdFromHeader, traceIdFromHeader, retryCount, 'INVALID_EVENT_JSON');
      console.warn(JSON.stringify({
        event: 'kafka.dlq',
        message: 'kafka.dlq message handed off',
        sourceTopic: topic,
        failureCode: 'INVALID_EVENT_JSON',
      }));
      return;
    }
    throw new Error('INVALID_EVENT_JSON');
  }

  const envelopeResult = KafkaEventEnvelopeSchema.safeParse(envelope);
  if (!envelopeResult.success) {
    deliveryFailure('INVALID_EVENT_ENVELOPE');
    if (retry) {
      await publishDeadLetter(consumer, producer, retry, route, payload, value, eventIdFromHeader, traceIdFromHeader, retryCount, 'INVALID_EVENT_ENVELOPE');
      return;
    }
    throw new Error('INVALID_EVENT_ENVELOPE');
  }
  envelope = envelopeResult.data as KafkaEventEnvelope<unknown>;
  if (route.schema) {
    const payloadResult = route.schema.safeParse(envelope.data);
    if (!payloadResult.success) {
      deliveryFailure('INVALID_EVENT_PAYLOAD');
      if (retry) {
        await publishDeadLetter(
          consumer,
          producer,
          retry,
          route,
          payload,
          value,
          envelope.event_id,
          envelope.trace_id,
          retryCount,
          'INVALID_EVENT_PAYLOAD',
        );
        return;
      }
      throw new Error('INVALID_EVENT_PAYLOAD');
    }
    envelope = { ...envelope, data: payloadResult.data };
  }

  const metricTopic = telemetryTopics.has(route.topic) ? route.topic : 'unknown';
  try {
    await handler(envelope, payload);
    await commitMessage(consumer, payload);
    consumedMessages.add(1, { topic: metricTopic, outcome: 'success' });
  } catch (err) {
    consumedMessages.add(1, { topic: metricTopic, outcome: 'error' });
    const failureCode = stableFailureCode(err);
    deliveryFailure(failureCode);
    onError?.(new Error(failureCode), payload);
    if (!retry) throw err;

    const nextStep = retry.retryChain[retryCount];
    const eventId = envelope.event_id;
    const traceId = envelope.trace_id;
    const failureHeaders = {
      'x-original-topic': retry.mainTopic,
      'x-consumer-id': route.consumerId,
      'x-event-id': eventId,
      'x-retry-count': String(retryCount),
      'x-trace-id': traceId,
      'x-failure-code': failureCode,
    };
    if (!nextStep) {
      await publishDeadLetter(consumer, producer, retry, route, payload, value, eventId, traceId, retryCount, failureCode);
      console.warn(JSON.stringify({
        event: 'kafka.dlq',
        message: 'kafka.dlq message handed off',
        sourceTopic: retry.mainTopic,
        failureCode,
        retryCount,
      }));
      return;
    }

    const dueAt = new Date(Date.now() + nextStep.delayMs).toISOString();
    await sendWithTelemetry(producer, {
      topic: nextStep.topic,
      messages: [{
        key: payload.message.key,
        value,
        headers: {
          'x-retry-count': String(retryCount + 1),
          'x-original-topic': retry.mainTopic,
          'x-consumer-id': route.consumerId,
          'x-event-id': eventId,
          'x-trace-id': traceId,
          'x-failure-code': failureCode,
          'x-due-at': dueAt,
        },
      }],
    });
    console.warn(JSON.stringify({
      event: 'kafka.retry',
      message: `kafka.retry scheduled ${getRetryStage(nextStep.topic)}`,
      sourceTopic: retry.mainTopic,
      retryTopic: nextStep.topic,
      retryCount: retryCount + 1,
      delayMs: nextStep.delayMs,
      dueAt,
    }));
    await commitMessage(consumer, payload);
  }
}

/** Subscribe one consumer to several topics and dispatch each message by route. */
export async function consumeTopicRoutes(
  consumer: Consumer,
  producer: Producer,
  options: ConsumeTopicRoutesOptions,
): Promise<void> {
  if (options.routes.length === 0) throw new Error('At least one Kafka consumer route is required');
  trackConsumerLag(consumer, [...new Set(options.routes.map(({ topic }) => topic))]);
  const routes = new Map<KafkaTopic, TopicConsumerRoute<any>>();
  for (const route of options.routes) {
    if (routes.has(route.topic)) throw new Error(`Duplicate Kafka consumer route: ${route.topic}`);
    routes.set(route.topic, route);
    // A crash before the first commit must not discard queued retries on restart.
    await consumer.subscribe({ topic: route.topic, fromBeginning: Boolean(route.retry && route.topic !== route.retry.mainTopic) });
  }

  await consumer.run({
    autoCommit: false,
    partitionsConsumedConcurrently: Math.max(1, options.partitionsConsumedConcurrently ?? options.routes.length),
    eachMessage: async (payload: EachMessagePayload) => {
      const route = routes.get(payload.topic as KafkaTopic);
      if (!route) throw new Error(`No Kafka consumer route configured for ${payload.topic}`);
      const producingContext = propagation.extract(ROOT_CONTEXT, {
        traceparent: getHeader(payload, 'traceparent'), tracestate: getHeader(payload, 'tracestate'),
      });
      const producingSpan = trace.getSpanContext(producingContext);
      const topic = telemetryTopics.has(route.topic) ? route.topic : 'unknown';
      const span = trace.getTracer('@lms/kafka-client').startSpan(`process ${topic}`, {
        kind: SpanKind.CONSUMER,
        attributes: { 'messaging.system': 'kafka', 'messaging.destination.name': topic },
        links: producingSpan ? [{ context: producingSpan }] : [],
      }, ROOT_CONTEXT);
      await context.with(trace.setSpan(ROOT_CONTEXT, span), async () => {
        try { await processRoutedMessage(consumer, producer, route, payload); }
        catch (error) { deliveryFailure('KAFKA_CONSUME_FAILED'); throw error; }
        finally { span.end(); }
      });
    },
  });
}

/** Backward-compatible single-topic wrapper. */
export async function consumeWithRetry<T = unknown>(
  consumer: Consumer,
  producer: Producer,
  options: ConsumeOptions<T>,
): Promise<void> {
  await consumeTopicRoutes(consumer, producer, {
    routes: [{ ...options, consumerId: options.groupId }],
  });
}

// ─── Default retry policy cho payment.order.completed ─────────────────────────

export const PAYMENT_ORDER_COMPLETED_RETRY: RetryPolicy = {
  mainTopic: TOPICS.PAYMENT_ORDER_COMPLETED,
  retryChain: [
    { topic: TOPICS.PAYMENT_ORDER_COMPLETED_RETRY_30S, delayMs: 30_000 },
    { topic: TOPICS.PAYMENT_ORDER_COMPLETED_RETRY_30S_2, delayMs: 30_000 },
  ],
  deadLetterTopic: TOPICS.DEAD_LETTER,
};

export const PAYMENT_ORDER_REFUNDED_RETRY: RetryPolicy = {
  mainTopic: TOPICS.PAYMENT_ORDER_REFUNDED,
  retryChain: [
    { topic: TOPICS.PAYMENT_ORDER_REFUNDED_RETRY_30S, delayMs: 30_000 },
    { topic: TOPICS.PAYMENT_ORDER_REFUNDED_RETRY_30S_2, delayMs: 30_000 },
  ],
  deadLetterTopic: TOPICS.DEAD_LETTER,
};

export const CREATOR_PATH_ORDER_COMPLETED_RETRY: RetryPolicy = {
  mainTopic: TOPICS.CREATOR_PATH_ORDER_COMPLETED,
  retryChain: [
    { topic: TOPICS.CREATOR_PATH_ORDER_COMPLETED_RETRY_30S, delayMs: 30_000 },
    { topic: TOPICS.CREATOR_PATH_ORDER_COMPLETED_RETRY_30S_2, delayMs: 30_000 },
  ],
  deadLetterTopic: TOPICS.DEAD_LETTER,
};

export const CREATOR_PATH_ORDER_REFUNDED_RETRY: RetryPolicy = {
  mainTopic: TOPICS.CREATOR_PATH_ORDER_REFUNDED,
  retryChain: [
    { topic: TOPICS.CREATOR_PATH_ORDER_REFUNDED_RETRY_30S, delayMs: 30_000 },
    { topic: TOPICS.CREATOR_PATH_ORDER_REFUNDED_RETRY_30S_2, delayMs: 30_000 },
  ],
  deadLetterTopic: TOPICS.DEAD_LETTER,
};

export const PATH_ENROLLED_RETRY: RetryPolicy = {
  mainTopic: TOPICS.PATH_ENROLLED,
  retryChain: [
    { topic: TOPICS.PATH_ENROLLED_RETRY_30S, delayMs: 30_000 },
    { topic: TOPICS.PATH_ENROLLED_RETRY_30S_2, delayMs: 30_000 },
  ],
  deadLetterTopic: TOPICS.DEAD_LETTER,
};

export const ENROLLMENT_CREATED_RETRY: RetryPolicy = {
  mainTopic: TOPICS.ENROLLMENT_CREATED,
  retryChain: [
    { topic: TOPICS.ENROLLMENT_CREATED_RETRY_30S, delayMs: 30_000 },
    { topic: TOPICS.ENROLLMENT_CREATED_RETRY_30S_2, delayMs: 30_000 },
  ],
  deadLetterTopic: TOPICS.DEAD_LETTER,
};

export const PAYMENT_EARNING_HELD_RETRY: RetryPolicy = {
  mainTopic: TOPICS.PAYMENT_EARNING_HELD,
  retryChain: [
    { topic: TOPICS.PAYMENT_EARNING_HELD_RETRY_30S, delayMs: 30_000 },
    { topic: TOPICS.PAYMENT_EARNING_HELD_RETRY_30S_2, delayMs: 30_000 },
  ],
  deadLetterTopic: TOPICS.DEAD_LETTER,
};

export const PAYMENT_EARNING_AVAILABLE_RETRY: RetryPolicy = {
  mainTopic: TOPICS.PAYMENT_EARNING_AVAILABLE,
  retryChain: [
    { topic: TOPICS.PAYMENT_EARNING_AVAILABLE_RETRY_30S, delayMs: 30_000 },
    { topic: TOPICS.PAYMENT_EARNING_AVAILABLE_RETRY_30S_2, delayMs: 30_000 },
  ],
  deadLetterTopic: TOPICS.DEAD_LETTER,
};

export const PAYOUT_REQUESTED_RETRY: RetryPolicy = {
  mainTopic: TOPICS.PAYOUT_REQUESTED,
  retryChain: [
    { topic: TOPICS.PAYOUT_REQUESTED_RETRY_30S, delayMs: 30_000 },
    { topic: TOPICS.PAYOUT_REQUESTED_RETRY_30S_2, delayMs: 30_000 },
  ],
  deadLetterTopic: TOPICS.DEAD_LETTER,
};

export const PAYOUT_STATUS_CHANGED_RETRY: RetryPolicy = {
  mainTopic: TOPICS.PAYOUT_STATUS_CHANGED,
  retryChain: [
    { topic: TOPICS.PAYOUT_STATUS_CHANGED_RETRY_30S, delayMs: 30_000 },
    { topic: TOPICS.PAYOUT_STATUS_CHANGED_RETRY_30S_2, delayMs: 30_000 },
  ],
  deadLetterTopic: TOPICS.DEAD_LETTER,
};

export const AI_AGENT_JOBS_RETRY: RetryPolicy = {
  mainTopic: TOPICS.AI_AGENT_JOBS,
  retryChain: [
    { topic: TOPICS.AI_AGENT_JOBS_RETRY_5S, delayMs: 5_000 },
    { topic: TOPICS.AI_AGENT_JOBS_RETRY_30S, delayMs: 30_000 },
    { topic: TOPICS.AI_AGENT_JOBS_RETRY_1M, delayMs: 60_000 },
  ],
  deadLetterTopic: TOPICS.DEAD_LETTER,
};

export { kafka };
export type { Consumer, Producer } from 'kafkajs';
export default kafka;

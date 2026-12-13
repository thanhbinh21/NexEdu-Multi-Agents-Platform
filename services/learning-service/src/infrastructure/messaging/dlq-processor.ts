import { createConsumer, TOPICS, type Consumer } from '@lms/kafka-client';
import { logger } from '@lms/logger';
import { hashEvidence } from '@lms/nestjs-common';
import { createHash } from 'node:crypto';
import type { PrismaService } from '../../prisma/prisma.service.js';

let consumer: Consumer | null = null;
let startPromise: Promise<void> | null = null;
let stopPromise: Promise<void> | null = null;
let stopping = false;
const activeHandlers = new Set<Promise<unknown>>();

function runDlqHandler<T>(handler: () => Promise<T>): Promise<T> {
  if (stopping) return Promise.reject(new Error('LEARNING_DLQ_PROCESSOR_STOPPING'));
  const active = Promise.resolve().then(handler).finally(() => activeHandlers.delete(active));
  activeHandlers.add(active);
  return active;
}

async function drainDlqHandlers(): Promise<void> {
  while (activeHandlers.size) await Promise.allSettled([...activeHandlers]);
}

function headerToString(raw: Buffer | string | Array<Buffer | string> | undefined): string | undefined {
  if (!raw) return undefined;
  if (Array.isArray(raw)) return headerToString(raw[0]);
  return Buffer.isBuffer(raw) ? raw.toString('utf-8') : String(raw);
}

function nextOffset(offset: string): string {
  return (BigInt(offset) + 1n).toString();
}

function parseJson(value: string): { parsed: unknown; eventId?: string; traceId?: string; eventType?: string } {
  try {
    const parsed = JSON.parse(value) as unknown;
    const record = typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)
      ? parsed as Record<string, unknown>
      : {};
    return {
      parsed,
      eventId: typeof record.event_id === 'string' ? record.event_id : undefined,
      traceId: typeof record.trace_id === 'string' ? record.trace_id : undefined,
      eventType: typeof record.event_type === 'string' ? record.event_type : undefined,
    };
  } catch {
    return { parsed: { raw: value } };
  }
}

export function startDlqProcessor(prisma: PrismaService): Promise<void> {
  if (stopping) return Promise.reject(new Error('LEARNING_DLQ_PROCESSOR_STOPPING'));
  if (startPromise) return startPromise;
  startPromise = (async () => {
    let nextConsumer: Consumer | null = null;
    try {
      nextConsumer = await createConsumer('learning-service.dlq-processor');
      consumer = nextConsumer;
      if (stopping) return;
      const activeConsumer = nextConsumer;
      await activeConsumer.subscribe({ topic: TOPICS.DEAD_LETTER, fromBeginning: true });
      if (stopping) return;

      await activeConsumer.run({
        autoCommit: false,
        partitionsConsumedConcurrently: 1,
        eachMessage: async (payload) => runDlqHandler(async () => {
          const value = payload.message.value?.toString('utf-8') || '{}';
          const headers = payload.message.headers || {};
          const parsed = parseJson(value);
          const originalTopic =
            headerToString(headers['x-original-topic']) || parsed.eventType || TOPICS.DEAD_LETTER;
          const consumerId = headerToString(headers['x-consumer-id']) || 'unknown';
          const eventId = headerToString(headers['x-event-id'])
            || parsed.eventId
            || createHash('sha256').update(value).digest('hex');
          const traceId = headerToString(headers['x-trace-id']) || parsed.traceId;
          const retryCount = Number(headerToString(headers['x-retry-count']) || 0);
          const failureCode = headerToString(headers['x-failure-code']) || '';
          const errorMessage = [
            'INVALID_EVENT_JSON', 'INVALID_EVENT_ENVELOPE', 'INVALID_EVENT_PAYLOAD',
            'HANDLER_FAILED', 'OWNER_REPLAY_FAILED', 'OWNER_REPLAY_UNAVAILABLE',
          ].includes(failureCode) ? failureCode : 'KAFKA_EVENT_MOVED_TO_DLQ';
          const originalKey = payload.message.key?.toString('utf-8');

          const failedEvent = await prisma.failedEvent.upsert({
            where: { topic_consumerId_eventId: { topic: originalTopic, consumerId, eventId } },
            create: {
              topic: originalTopic,
              consumerId,
              eventId,
              traceId,
              originalKey,
              payload: parsed.parsed as object,
              errorMessage,
              retryCount,
              status: 'PENDING',
            },
            update: {},
          });

          if (hashEvidence(failedEvent.payload) !== hashEvidence(parsed.parsed)) {
            logger.error(
              { errorCode: 'DLQ_EVENT_CONTENT_MISMATCH', topic: originalTopic, consumerId, eventId, traceId },
              '[learning-service] Duplicate DLQ identity has conflicting content; original evidence retained',
            );
          }

          await activeConsumer.commitOffsets([
            {
              topic: payload.topic,
              partition: payload.partition,
              offset: nextOffset(payload.message.offset),
            },
          ]);

          logger.warn(
            { originalTopic, consumerId, eventId, traceId, retryCount: failedEvent.retryCount },
            '[learning-service] DLQ event persisted',
          );
        }),
      });

      logger.info('[learning-service] DLQ processor running');
    } catch (error) {
      let cleanupFailed = false;
      if (nextConsumer) {
        try {
          await nextConsumer.disconnect();
          if (consumer === nextConsumer) consumer = null;
        } catch {
          consumer = nextConsumer;
          cleanupFailed = true;
        }
      }
      if (cleanupFailed) stopping = true;
      else if (!stopping) startPromise = null;
      throw cleanupFailed ? new Error('DLQ_START_CLEANUP_FAILED') : error;
    }
  })();
  return startPromise;
}

export function stopDlqProcessor(): Promise<void> {
  if (stopPromise) return stopPromise;
  stopping = true;
  const starting = startPromise;
  stopPromise = (async () => {
    let startFailed = false;
    try {
      await starting;
    } catch {
      startFailed = true;
    }

    let consumerFailed = false;
    if (consumer) {
      const activeConsumer = consumer;
      try {
        await activeConsumer.disconnect();
        if (consumer === activeConsumer) consumer = null;
      } catch {
        consumerFailed = true;
      }
    }
    await drainDlqHandlers();
    if (startFailed || consumerFailed || activeHandlers.size) {
      throw new Error('LEARNING_DLQ_PROCESSOR_SHUTDOWN_FAILED');
    }
  })();
  return stopPromise;
}

import { createConsumer, TOPICS, type Consumer } from '@lms/kafka-client';
import { logger } from '@lms/logger';
import { createHash } from 'node:crypto';
import prisma from './prisma.js';

let started = false;
let consumer: Consumer | null = null;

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

export async function startDlqProcessor(): Promise<void> {
  if (started) return;
  started = true;

  let nextConsumer: Consumer | null = null;
  try {
    const activeConsumer = await createConsumer('learning-service.dlq-processor');
    nextConsumer = activeConsumer;
    consumer = activeConsumer;
    await activeConsumer.subscribe({ topic: TOPICS.DEAD_LETTER, fromBeginning: true });

    await activeConsumer.run({
      autoCommit: false,
      partitionsConsumedConcurrently: 1,
      eachMessage: async (payload) => {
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

        await prisma.failedEvent.upsert({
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
          update: {
            traceId,
            originalKey,
            payload: parsed.parsed as object,
            errorMessage,
            retryCount,
          },
        });

        await activeConsumer.commitOffsets([
          {
            topic: payload.topic,
            partition: payload.partition,
            offset: nextOffset(payload.message.offset),
          },
        ]);

        logger.warn(
          { originalTopic, consumerId, eventId, traceId, retryCount },
          '[learning-service] DLQ event persisted',
        );
      },
    });

    logger.info('[learning-service] DLQ processor running');
  } catch (err) {
    started = false;
    consumer = null;
    await nextConsumer?.disconnect().catch(() => undefined);
    throw err;
  }
}

export async function stopDlqProcessor(): Promise<void> {
  const activeConsumer = consumer;
  consumer = null;
  started = false;
  await activeConsumer?.disconnect().catch(() => undefined);
}

import { createAiBackgroundConsumer } from '@lms/kafka-client';
import { serviceBodyHash } from '@lms/nestjs-common';
import { parseAiBackgroundJobEnvelope, type AiBackgroundJob } from '@lms/types';
import type { BackgroundJobDispatcherService } from '../learning-operator/jobs/background-job-dispatcher.service.js';
import { AI_BACKGROUND_TOPICS } from '../learning-operator/jobs/background-job-outbox.js';

type BoundSource = {
  encoded: string;
  topic: string;
  partition: number;
  offset: string;
  heartbeat: () => Promise<void>;
};

export async function deliverBoundBackgroundJob(
  dispatcher: Pick<BackgroundJobDispatcherService, 'publishBoundJob'>,
  job: AiBackgroundJob,
  runId: string,
  execute: (job: AiBackgroundJob, source: BoundSource, signal: AbortSignal) => Promise<void>,
  signal: AbortSignal,
): Promise<void> {
  signal.throwIfAborted();
  const consumer = await createAiBackgroundConsumer(`ai-qualification-${runId}-${job.jobId}`);
  type Result = { ok: true } | { ok: false; error: unknown };
  let settle!: (value: Result) => void;
  const result = new Promise<Result>(resolve => { settle = resolve; });
  const stop = () => settle({ ok: false, error: signal.reason });
  signal.addEventListener('abort', stop, { once: true });
  const expectedHash = serviceBodyHash(job);
  let claimed = false;
  try {
    signal.throwIfAborted();
    // A new group can read before the publisher connects, without moving the regular worker's offsets.
    await consumer.subscribe({ topic: AI_BACKGROUND_TOPICS.jobs, fromBeginning: true });
    await consumer.run({ autoCommit: false, eachMessage: async ({ topic, partition, message, heartbeat }) => {
      if (claimed || signal.aborted || message.headers?.['x-event-id']?.toString() !== `${job.jobId}:${job.deliveryRevision}`) return;
      claimed = true;
      try {
        const encoded = message.value?.toString('utf8') ?? '';
        const envelope = parseAiBackgroundJobEnvelope(encoded);
        if (envelope.event_type !== topic || envelope.data.schemaVersion !== 2 || serviceBodyHash(envelope.data) !== expectedHash) {
          throw new Error('QUALIFICATION_KAFKA_JOB_MISMATCH');
        }
        await execute(envelope.data, { encoded, topic, partition, offset: message.offset, heartbeat }, signal);
        await consumer.commitOffsets([{ topic, partition, offset: (BigInt(message.offset) + 1n).toString() }]);
        settle({ ok: true });
      } catch (error) {
        settle({ ok: false, error });
      }
    } });
    await dispatcher.publishBoundJob(job, signal);
    const outcome = await result;
    if (!outcome.ok) throw outcome.error;
  } finally {
    signal.removeEventListener('abort', stop);
    await consumer.disconnect();
  }
}

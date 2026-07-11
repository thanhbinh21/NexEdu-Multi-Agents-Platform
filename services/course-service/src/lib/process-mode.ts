/**
 * Process ownership for course-service background work.
 *
 * - HTTP (`main.ts`): API only unless embedded workers enabled.
 * - Separate processes:
 *   - enrollment consumer (`workers/enrollment.worker.ts`)
 *   - read-model consumer (`workers/read-model.worker.ts`)
 *   - transcript worker (`workers/transcript.worker.ts`)
 *
 * COURSE_EMBEDDED_WORKERS:
 *   - "true"  → HTTP process also runs kafka + read-model (+ transcript if flags allow)
 *   - "false" → HTTP process never starts those workers
 *   - unset   → embed in non-production (local DX), separate in production
 */
export function isCourseEmbeddedWorkersEnabled(): boolean {
  if (process.env.COURSE_EMBEDDED_WORKERS === 'true') return true;
  if (process.env.COURSE_EMBEDDED_WORKERS === 'false') return false;
  return process.env.NODE_ENV !== 'production';
}

export function isTranscriptWorkerEnabled(): boolean {
  const provider = process.env.TRANSCRIPT_STT_PROVIDER || 'disabled';
  return (
    process.env.TRANSCRIPT_AUTO_STT_ENABLED === 'true'
    && process.env.TRANSCRIPT_WORKER_ENABLED === 'true'
    && provider !== 'disabled'
  );
}

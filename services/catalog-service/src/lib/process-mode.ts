/**
 * Process ownership for course-service background work.
 *
 * - HTTP (`main.ts`): API only unless embedded workers enabled.
 * - Separate processes:
 *   - enrollment consumer (`infrastructure/jobs/enrollment.worker.ts`)
 *
 * COURSE_EMBEDDED_WORKERS:
 *   - "true"  → HTTP process also runs kafka enrollment
 *   - "false" → HTTP process never starts those workers
 *   - unset   → embed in non-production (local DX), separate in production
 */
export function isCourseEmbeddedWorkersEnabled(): boolean {
  if (process.env.COURSE_EMBEDDED_WORKERS === 'true') return true;
  if (process.env.COURSE_EMBEDDED_WORKERS === 'false') return false;
  return process.env.NODE_ENV !== 'production';
}


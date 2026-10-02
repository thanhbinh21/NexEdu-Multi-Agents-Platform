import { afterEach, describe, expect, it, vi } from 'vitest';
import { checkEnrollmentStatus } from '../../src/lib/learning-client.js';

describe('Learning enrollment check contract', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it.each([
    ['active enrollment with a pinned version', { enrolled: true, courseVersionId: 'version-1', reason: 'ACTIVE' }, 'ACTIVE'],
    ['not enrolled', { enrolled: false, courseVersionId: null, reason: 'NOT_ENROLLED' }, 'NOT_ENROLLED'],
    ['revoked enrollment', { enrolled: false, courseVersionId: 'version-1', reason: 'REVOKED' }, 'REVOKED'],
    ['active reason with false enrolled flag', { enrolled: false, courseVersionId: 'version-1', reason: 'ACTIVE' }, 'UNAVAILABLE'],
    ['active reason without a version', { enrolled: true, courseVersionId: null, reason: 'ACTIVE' }, 'UNAVAILABLE'],
    ['active reason with malformed version', { enrolled: true, courseVersionId: '', reason: 'ACTIVE' }, 'UNAVAILABLE'],
    ['revoked reason with true enrolled flag', { enrolled: true, courseVersionId: 'version-1', reason: 'REVOKED' }, 'UNAVAILABLE'],
    ['not-enrolled reason with true enrolled flag', { enrolled: true, courseVersionId: null, reason: 'NOT_ENROLLED' }, 'UNAVAILABLE'],
    ['version mismatch without a requested version', { enrolled: false, courseVersionId: 'version-1', reason: 'COURSE_VERSION_MISMATCH' }, 'UNAVAILABLE'],
    ['missing course version field', { enrolled: true, reason: 'ACTIVE' }, 'UNAVAILABLE'],
  ] as const)('accepts only a coherent response: %s', async (_name, data, expected) => {
    vi.stubEnv('INTERNAL_SERVICE_SECRET', 'test-internal-secret');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ success: true, data }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    })));

    await expect(checkEnrollmentStatus('learner-1', 'course-1', 'trace-learning-check')).resolves.toBe(expected);
  });
});

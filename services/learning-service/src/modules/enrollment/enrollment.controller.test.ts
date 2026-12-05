import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ course: vi.fn(), manifest: vi.fn(), enrollmentEvent: vi.fn() }));
vi.mock('../../infrastructure/clients/course-client.js', async original => ({
  ...await original<typeof import('../../infrastructure/clients/course-client.js')>(),
  getCourseById: mocks.course,
  getCreatorPathPurchaseManifest: mocks.manifest,
}));
vi.mock('../../infrastructure/messaging/outbox.js', async original => ({
  ...await original<typeof import('../../infrastructure/messaging/outbox.js')>(),
  enqueueEnrollmentCreatedOutbox: mocks.enrollmentEvent,
}));
import { EnrollmentController } from './enrollment.controller.js';

const pathId = '10000000-0000-4000-8000-000000000001';
const contentId = '20000000-0000-4000-8000-000000000001';
const versionId = '30000000-0000-4000-8000-000000000001';

describe('legacy Creator Path enrollment event semantics', () => {
  const tx = {
    enrollment: { create: vi.fn().mockResolvedValue({ id: 'enrollment-1', enrolledAt: new Date('2026-12-06T12:00:00.000Z') }) },
    enrollmentEntitlementSource: { create: vi.fn().mockResolvedValue({}) },
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.course.mockResolvedValue({
      id: contentId, status: 'PUBLISHED', price: 0, creatorResourceKind: 'CONTENT',
      activeVersionId: versionId, servingStatus: 'AVAILABLE',
    });
    mocks.manifest.mockImplementation(async (priceVnd: number | null) => ({
      priceVnd, trialContentId: contentId,
      contents: [{ contentId, courseVersionId: versionId, available: true }],
    }));
    mocks.enrollmentEvent.mockResolvedValue({ id: 'outbox-1', created: true });
    tx.enrollment.create.mockResolvedValue({ id: 'enrollment-1', enrolledAt: new Date('2026-12-06T12:00:00.000Z') });
  });

  async function enrollThroughLegacyPath(priceVnd: number | null) {
    mocks.manifest.mockResolvedValueOnce({
      priceVnd, trialContentId: contentId,
      contents: [{ contentId, courseVersionId: versionId, available: true }],
    });
    const controller = new EnrollmentController({
      enrollment: { findUnique: vi.fn().mockResolvedValue(null) },
      $transaction: vi.fn((operation: (value: typeof tx) => unknown) => operation(tx)),
    } as never);
    return controller.enrollCourse({
      headers: { 'x-trace-id': 'trace-1' }, user: { userId: 'learner-1' }, params: { courseId: contentId },
      query: {}, method: 'POST', url: '', body: { creatorPathId: pathId, expectedCourseVersionId: versionId },
    } as never);
  }

  it('marks the selected Content from a paid Path as a trial', async () => {
    await enrollThroughLegacyPath(125_000);

    expect(mocks.enrollmentEvent).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
      course_id: contentId, course_version_id: versionId, enrollment_kind: 'TRIAL',
    }), 'trace-1');
  });

  it('keeps a zero-price Path registration classified as non-trial', async () => {
    await enrollThroughLegacyPath(0);

    expect(mocks.enrollmentEvent).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
      course_id: contentId, course_version_id: versionId, enrollment_kind: 'FULL',
    }), 'trace-1');
  });

  it('does not classify a selected Content from an unknown-price Path as full access', async () => {
    await enrollThroughLegacyPath(null);

    expect(mocks.enrollmentEvent).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
      course_id: contentId, course_version_id: versionId, enrollment_kind: 'TRIAL',
    }), 'trace-1');
  });
});

import { describe, expect, it, vi } from 'vitest';
import { CompletionService } from './completion.service.js';

const mocks = vi.hoisted(() => ({ version: vi.fn(), decided: vi.fn(), issued: vi.fn() }));
vi.mock('../../infrastructure/clients/course-client.js', () => ({ getCourseVersionById: mocks.version }));
vi.mock('../../infrastructure/clients/auth-client.js', () => ({ getUserDisplayName: async () => 'Learner' }));
vi.mock('../../infrastructure/messaging/outbox.js', () => ({
  enqueueCompletionDecidedOutbox: mocks.decided, enqueueCertificateIssuedOutbox: mocks.issued,
}));

describe('path completion after a shared Content assessment', () => {
  it('only issues for complete, exactly pinned paths and never rewrites an existing certificate', async () => {
    const [a, b, c] = [1, 2, 3].map(i => '10000000-0000-4000-8000-00000000000' + i);
    const enrollments = [a, b, c].map(courseId => ({ id: courseId, userId: 'learner', courseId, courseVersionId: courseId }));
    const paths = [[a, b], [a, c], [a]].map((contentOrder, index) => ({
      id: 'registration-' + index, pathId: 'path-' + index, pathRevision: 1, pathFingerprint: 'fingerprint',
      manifest: { contentOrder, pathTitle: 'Original title', pathSlug: 'slug',
        entries: contentOrder.map(contentId => ({ contentId, learnedCourseVersionId: index === 2 ? 'other-version' : contentId })) },
    }));
    const certificates = new Map();
    const decisions = new Map<string, any>();
    const passed = new Set<string>();
    const db = {
      $transaction: (fn: (tx: unknown) => unknown) => fn(db), $queryRaw: vi.fn(),
      enrollment: {
        findUnique: async ({ where }: any) => enrollments.find(e => e.id === where.id),
        findMany: async ({ where }: any) => enrollments.filter(e => where.courseId.in.includes(e.id)),
      },
      lessonCompletionEvidence: { findMany: async ({ where }: any) => [{ lessonVersionId: where.enrollmentId, stableLessonKey: 'lesson' }] },
      assessmentAttempt: { findMany: async ({ where }: any) => passed.has(where.enrollmentId) ? [{ assessmentVersionId: 'exam' }] : [] },
      completionDecision: {
        findUnique: async ({ where }: any) => [...decisions.values()].find(d => d.decisionFingerprint === where.decisionFingerprint),
        create: async ({ data }: any) => {
          const row = { ...data, evaluatedAt: new Date() };
          decisions.set(data.enrollmentId, row);
          return row;
        },
        findMany: async () => [...decisions.values()],
      },
      creatorPathEnrollmentManifest: {
        findMany: async () => paths,
        findFirst: async ({ where }: any) => paths.find(path => path.pathId === where.pathId),
      },
      certificate: {
        findFirst: async ({ where }: any) => [...certificates.values()].find(certificate =>
          certificate.userId === where.userId && certificate.creatorPathId === where.creatorPathId && certificate.status === where.status),
        findUnique: async ({ where }: any) => certificates.get(where.userId_creatorPathId_creatorPathRevision.creatorPathId),
        create: vi.fn(async ({ data }) => {
          const certificate = { ...data, status: 'ISSUED', issuedAt: new Date() };
          certificates.set(data.creatorPathId, certificate);
          return certificate;
        }),
        update: vi.fn(),
      },
    };
    mocks.version.mockImplementation(async id => ({
      id, courseId: id, creatorResourceKind: 'CONTENT', sections: [{ lessons: [{ id }] }],
      completionPolicy: { schemaVersion: 2, certificateEligible: false, requiredLessonKeys: ['lesson'], requiredAssessmentKeys: ['exam'] },
    }));
    const service = new CompletionService(db as never);
    passed.add(b);
    await service.reconcileEnrollment(b);
    await service.reconcileEnrollment(a);
    expect(mocks.issued).not.toHaveBeenCalled();
    passed.add(a);
    await service.reconcileEnrollment(a);
    expect([...certificates.keys()]).toEqual(['path-0']);
    expect(mocks.decided).not.toHaveBeenCalled();
    paths[0].manifest.pathTitle = 'Edited';
    await service.reconcileEnrollment(a);
    expect(db.certificate.update).not.toHaveBeenCalled();
    passed.add(c);
    await service.reconcileEnrollment(c);
    expect([...certificates.keys()]).toEqual(['path-0', 'path-1']);
    expect(db.certificate.create).toHaveBeenCalledTimes(2);
    expect(mocks.issued).toHaveBeenCalledTimes(2);
  });
});

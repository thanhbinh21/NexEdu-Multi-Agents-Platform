import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CreatorPathCompletion } from './creator-path-completion.js';

const mocks = vi.hoisted(() => ({ issued: vi.fn() }));
vi.mock('../../infrastructure/clients/auth-client.js', () => ({ getUserDisplayName: vi.fn().mockResolvedValue('Learner') }));
vi.mock('../../infrastructure/clients/course-client.js', () => ({
  getCreatorPathPurchaseManifest: vi.fn(),
}));
vi.mock('../../infrastructure/clients/payment-client.js', () => ({
  getPaymentCreatorPathOrderTitle: vi.fn(),
}));
vi.mock('../../infrastructure/messaging/outbox.js', () => ({ enqueueCertificateIssuedOutbox: mocks.issued }));

const completedRevision = {
  registration: { id: 'registration-v2', pathId: 'path-1', pathRevision: 2, pathFingerprint: 'fingerprint-v2', sourceOrderId: null },
  snapshot: { pathTitle: 'Updated path', pathSlug: 'updated-path' },
  contentOrder: ['content-1'],
  completedContentIds: ['content-1'],
  completionEvidence: [{ contentId: 'content-1', courseVersionId: 'content-v2', decisionFingerprint: 'decision-v2', evaluatedAt: new Date('2026-12-19T00:00:00Z') }],
};

describe('Creator Path certificate idempotency', () => {
  beforeEach(() => vi.clearAllMocks());

  it('reuses the earliest issued certificate when the same path has a newer revision', async () => {
    const earliest = { id: 'certificate-v1', certificateNumber: 'CERT-EARLIEST', status: 'ISSUED', issuedAt: new Date('2026-01-01T00:00:00Z') };
    const prisma = {
      $transaction: vi.fn(async (work: (tx: unknown) => unknown) => work(prisma)),
      certificate: {
        findFirst: vi.fn().mockResolvedValue(earliest),
        findUnique: vi.fn().mockResolvedValue(null),
        create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => ({ ...data, issuedAt: new Date('2026-12-19T00:00:00Z') })),
      },
    };

    const result = await new CreatorPathCompletion(prisma as never).ensureCreatorPathCertificate('learner-1', 'trace-1', completedRevision);

    expect(result).toBe(earliest);
    expect(prisma.certificate.create).not.toHaveBeenCalled();
    expect(mocks.issued).not.toHaveBeenCalled();
  });

  it('returns the winner after a concurrent revision insert hits the per-path unique index', async () => {
    const winner = { id: 'certificate-v1', certificateNumber: 'CERT-EARLIEST', status: 'ISSUED', issuedAt: new Date('2026-01-01T00:00:00Z') };
    const prisma = {
      $transaction: vi.fn(async (work: (tx: unknown) => unknown) => work(prisma)),
      certificate: {
        findFirst: vi.fn().mockResolvedValueOnce(null).mockResolvedValueOnce(winner),
        findUnique: vi.fn().mockResolvedValue(null),
        create: vi.fn().mockRejectedValue({ code: 'P2002' }),
      },
    };

    const result = await new CreatorPathCompletion(prisma as never).ensureCreatorPathCertificate('learner-1', 'trace-1', completedRevision);

    expect(result).toBe(winner);
    expect(prisma.certificate.create).toHaveBeenCalledOnce();
    expect(mocks.issued).not.toHaveBeenCalled();
  });
});

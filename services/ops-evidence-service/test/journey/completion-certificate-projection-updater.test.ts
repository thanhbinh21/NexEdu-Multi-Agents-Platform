import { describe, expect, it, vi } from 'vitest';
import { CompletionCertificateProjectionUpdater } from '../../src/journey/completion-certificate-projection-updater.js';

describe('CompletionCertificateProjectionUpdater', () => {
  it('uses only local completion/certificate evidence and upserts by enrollment', async () => {
    const findMany = vi.fn().mockResolvedValue([
      { eventId: 'certificate-1', evidenceType: 'learning.certificate.issued.v1', occurredAt: new Date('2026-08-20T10:00:30.000Z'), payload: { enrollment_id: 'enrollment-1', course_version_id: 'version-1', certificate_number: 'CERT-001' } },
      { eventId: 'completion-1', evidenceType: 'learning.completion.decided.v1', occurredAt: new Date('2026-08-20T10:00:00.000Z'), payload: { enrollment_id: 'enrollment-1', course_version_id: 'version-1', outcome: 'COMPLETED' } },
    ]);
    const upsertCompletionCertificate = vi.fn().mockResolvedValue({ id: 'projection-1' });
    const updater = new CompletionCertificateProjectionUpdater(
      { evidenceItem: { findMany } } as never,
      { upsertCompletionCertificate } as never,
    );

    await expect(updater.refresh('enrollment-1', new Date('2026-08-20T10:01:00.000Z'))).resolves.toEqual({ id: 'projection-1' });
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { correlationId: 'enrollment-1', evidenceType: { in: ['learning.completion.decided.v1', 'learning.certificate.issued.v1'] } },
    }));
    expect(upsertCompletionCertificate).toHaveBeenCalledWith(expect.objectContaining({
      enrollmentId: 'enrollment-1', quality: 'FRESH',
    }), 'enrollment-1');
  });
});

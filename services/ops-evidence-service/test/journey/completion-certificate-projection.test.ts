import { describe, expect, it } from 'vitest';
import { buildCompletionCertificateProjection } from '../../src/journey/completion-certificate-projection.js';

describe('buildCompletionCertificateProjection', () => {
  const decision = {
    kind: 'COMPLETION_DECIDED' as const,
    eventId: 'completion-1',
    enrollmentId: 'enrollment-1',
    courseVersionId: 'version-1',
    outcome: 'COMPLETED' as const,
    occurredAt: '2026-08-20T10:00:00.000Z',
  };
  const certificate = {
    kind: 'CERTIFICATE_ISSUED' as const,
    eventId: 'certificate-1',
    enrollmentId: 'enrollment-1',
    courseVersionId: 'version-1',
    certificateNumber: 'CERT-001',
    occurredAt: '2026-08-20T10:00:30.000Z',
  };
  const observedAt = new Date('2026-08-20T10:01:00.000Z');

  it('is deterministic across input order and becomes FRESH when a completed decision has a certificate', () => {
    const first = buildCompletionCertificateProjection([decision, certificate], observedAt, 5 * 60_000);
    const reordered = buildCompletionCertificateProjection([certificate, decision], observedAt, 5 * 60_000);

    expect(first).toEqual(reordered);
    expect(first).toMatchObject({
      enrollmentId: 'enrollment-1',
      quality: 'FRESH',
      completion: { outcome: 'COMPLETED', eventId: 'completion-1' },
      certificate: { certificateNumber: 'CERT-001', eventId: 'certificate-1' },
    });
  });

  it('keeps an eligible but uncertified journey PARTIAL and does not treat an ineligible decision as incomplete', () => {
    expect(buildCompletionCertificateProjection([decision], observedAt, 5 * 60_000).quality).toBe('PARTIAL');
    expect(buildCompletionCertificateProjection([{ ...decision, outcome: 'INELIGIBLE' }], observedAt, 5 * 60_000).quality).toBe('FRESH');
  });

  it('rejects facts from different enrollments', () => {
    expect(() => buildCompletionCertificateProjection([decision, { ...certificate, enrollmentId: 'enrollment-2' }], observedAt, 5 * 60_000))
      .toThrow('A completion certificate projection must contain one enrollment');
  });
});

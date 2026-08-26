import { describe, expect, it } from 'vitest';
import { createResearchBundle } from '../../src/research/research-bundle.js';
import { PHASE4_COMPLETION_CERTIFICATE_MANIFEST } from '../../src/research/phase4-completion-certificate-manifest.js';
import { PHASE4_PAYMENT_ENROLLMENT_MANIFEST } from '../../src/research/phase4-payment-enrollment-manifest.js';

describe('createResearchBundle', () => {
  it('freezes deterministic pseudonymous ground truth without raw evidence payloads', () => {
    const bundle = createResearchBundle({
      sourceRevision: 'a1b2c3d4e5f6a7b8',
      frozenAt: '2026-08-20T12:00:00.000Z',
      manifests: [
        { name: 'completion-certificate', manifest: PHASE4_COMPLETION_CERTIFICATE_MANIFEST },
        { name: 'payment-enrollment', manifest: PHASE4_PAYMENT_ENROLLMENT_MANIFEST },
      ],
    });

    expect(bundle).toMatchObject({
      schemaVersion: 1,
      sourceRevision: 'a1b2c3d4e5f6a7b8',
      frozenAt: '2026-08-20T12:00:00.000Z',
      manifests: [
        { name: 'completion-certificate', caseCount: 3, passed: true },
        { name: 'payment-enrollment', caseCount: 4, passed: true },
      ],
    });
    expect(bundle.bundleChecksum).toMatch(/^[a-f0-9]{64}$/);
    expect(JSON.stringify(bundle)).not.toContain('paymentEnrollmentSnapshots');
    expect(JSON.stringify(bundle)).not.toContain('completionCertificateSnapshots');
    expect(bundle).toEqual(createResearchBundle({
      sourceRevision: 'a1b2c3d4e5f6a7b8', frozenAt: '2026-08-20T12:00:00.000Z',
      manifests: [
        { name: 'payment-enrollment', manifest: PHASE4_PAYMENT_ENROLLMENT_MANIFEST },
        { name: 'completion-certificate', manifest: PHASE4_COMPLETION_CERTIFICATE_MANIFEST },
      ],
    }));
  });
});

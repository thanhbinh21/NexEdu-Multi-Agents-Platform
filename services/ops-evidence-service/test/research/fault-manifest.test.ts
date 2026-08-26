import { describe, expect, it } from 'vitest';
import { freezeFaultManifest, scoreFaultManifest } from '../../src/research/fault-manifest.js';
import { PHASE4_PAYMENT_ENROLLMENT_MANIFEST, PHASE4_PAYMENT_ENROLLMENT_MANIFEST_CHECKSUM } from '../../src/research/phase4-payment-enrollment-manifest.js';
import { PHASE4_COMPLETION_CERTIFICATE_MANIFEST, PHASE4_COMPLETION_CERTIFICATE_MANIFEST_CHECKSUM } from '../../src/research/phase4-completion-certificate-manifest.js';

describe('fault manifest', () => {
  const manifest = PHASE4_PAYMENT_ENROLLMENT_MANIFEST;

  it('freezes a canonical checksum independently of case ordering', () => {
    expect(freezeFaultManifest(manifest)).toEqual({ manifestChecksum: PHASE4_PAYMENT_ENROLLMENT_MANIFEST_CHECKSUM, caseCount: 4 });
    expect(freezeFaultManifest(manifest)).toEqual(freezeFaultManifest({ ...manifest, cases: [...manifest.cases].reverse() }));
  });

  it('scores seeded missing and duplicate ground truth deterministically', () => {
    expect(scoreFaultManifest(manifest)).toMatchObject({ passed: true, cases: [
      { id: 'payment-enrollment-delayed-within-grace', passed: true, actualCodes: [] },
      { id: 'payment-enrollment-duplicate-outcome', passed: true, actualCodes: ['ENROLLMENT_EVENT_DUPLICATE'] },
      { id: 'payment-enrollment-missing-after-grace', passed: true, actualCodes: ['PAYMENT_COMPLETED_ENROLLMENT_MISSING'] },
      { id: 'payment-enrollment-version-conflict', passed: true, actualCodes: ['ENROLLMENT_VERSION_MISMATCH'] },
    ] });
  });

  it('freezes and scores completion-to-certificate ground truth deterministically', () => {
    expect(freezeFaultManifest(PHASE4_COMPLETION_CERTIFICATE_MANIFEST)).toEqual({ manifestChecksum: PHASE4_COMPLETION_CERTIFICATE_MANIFEST_CHECKSUM, caseCount: 3 });
    expect(scoreFaultManifest(PHASE4_COMPLETION_CERTIFICATE_MANIFEST)).toMatchObject({ passed: true, cases: [
      { id: 'completion-certificate-delayed-within-grace', passed: true, actualCodes: [] },
      { id: 'completion-certificate-missing-after-grace', passed: true, actualCodes: ['COMPLETION_ELIGIBLE_CERTIFICATE_MISSING'] },
      { id: 'completion-certificate-without-completion', passed: true, actualCodes: ['CERTIFICATE_ISSUED_COMPLETION_MISSING'] },
    ] });
  });
});

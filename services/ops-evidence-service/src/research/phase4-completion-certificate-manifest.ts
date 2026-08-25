import type { FaultManifest } from './fault-manifest.js';

/** Pseudonymous, deterministic Phase 4 ground truth for the second hero journey. */
export const PHASE4_COMPLETION_CERTIFICATE_MANIFEST_CHECKSUM = 'd1d22f6b3825999ec71abe7004c86c1a348b0d136e44bdc596fcf5c789a12e61';

export const PHASE4_COMPLETION_CERTIFICATE_MANIFEST: FaultManifest = {
  schemaVersion: 1,
  cases: [
    {
      id: 'completion-certificate-delayed-within-grace', observedAt: '2026-08-20T10:02:00.000Z', graceMs: 300_000,
      paymentEnrollmentSnapshots: [], duplicateEnrollmentSnapshots: [],
      completionCertificateSnapshots: [{
        enrollmentId: 'enrollment-pseudo-delayed', courseVersionId: 'version-pseudo-1',
        completion: { outcome: 'COMPLETED', decidedAt: '2026-08-20T10:00:00.000Z' }, certificate: null,
      }],
      expectedCodes: [],
    },
    {
      id: 'completion-certificate-missing-after-grace', observedAt: '2026-08-20T10:10:00.000Z', graceMs: 300_000,
      paymentEnrollmentSnapshots: [], duplicateEnrollmentSnapshots: [],
      completionCertificateSnapshots: [{
        enrollmentId: 'enrollment-pseudo-missing', courseVersionId: 'version-pseudo-1',
        completion: { outcome: 'COMPLETED', decidedAt: '2026-08-20T10:00:00.000Z' }, certificate: null,
      }],
      expectedCodes: ['COMPLETION_ELIGIBLE_CERTIFICATE_MISSING'],
    },
    {
      id: 'completion-certificate-without-completion', observedAt: '2026-08-20T10:10:00.000Z', graceMs: 300_000,
      paymentEnrollmentSnapshots: [], duplicateEnrollmentSnapshots: [],
      completionCertificateSnapshots: [{
        enrollmentId: 'enrollment-pseudo-orphan', courseVersionId: 'version-pseudo-1', completion: null,
        certificate: { certificateNumber: 'CERT-PSEUDO-001', courseVersionId: 'version-pseudo-1', issuedAt: '2026-08-20T10:00:00.000Z' },
      }],
      expectedCodes: ['CERTIFICATE_ISSUED_COMPLETION_MISSING'],
    },
  ],
};

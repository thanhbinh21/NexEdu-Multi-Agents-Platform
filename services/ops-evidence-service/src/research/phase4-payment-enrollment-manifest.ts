import type { FaultManifest } from './fault-manifest.js';

/** Pseudonymous, deterministic Phase 4 ground truth for the first hero journey. */
export const PHASE4_PAYMENT_ENROLLMENT_MANIFEST_CHECKSUM = '4ef0d6f2aa1d7c5a1f586848f675ee42615602540613348e1e6c9f74d71ef1de';

export const PHASE4_PAYMENT_ENROLLMENT_MANIFEST: FaultManifest = {
  schemaVersion: 1,
  cases: [
    {
      id: 'payment-enrollment-delayed-within-grace', observedAt: '2026-08-20T10:02:00.000Z', graceMs: 300_000,
      paymentEnrollmentSnapshots: [{ orderId: 'order-pseudo-delayed', courseVersionId: 'version-pseudo-1', paidAt: '2026-08-20T10:00:00.000Z', enrollment: null }],
      duplicateEnrollmentSnapshots: [], expectedCodes: [],
    },
    {
      id: 'payment-enrollment-missing-after-grace', observedAt: '2026-08-20T10:10:00.000Z', graceMs: 300_000,
      paymentEnrollmentSnapshots: [{ orderId: 'order-pseudo-missing', courseVersionId: 'version-pseudo-1', paidAt: '2026-08-20T10:00:00.000Z', enrollment: null }],
      duplicateEnrollmentSnapshots: [], expectedCodes: ['PAYMENT_COMPLETED_ENROLLMENT_MISSING'],
    },
    {
      id: 'payment-enrollment-duplicate-outcome', observedAt: '2026-08-20T10:10:00.000Z', graceMs: 300_000,
      paymentEnrollmentSnapshots: [],
      duplicateEnrollmentSnapshots: [{ orderId: 'order-pseudo-duplicate', enrollmentIds: ['enrollment-pseudo-a', 'enrollment-pseudo-b'] }],
      expectedCodes: ['ENROLLMENT_EVENT_DUPLICATE'],
    },
    {
      id: 'payment-enrollment-version-conflict', observedAt: '2026-08-20T10:10:00.000Z', graceMs: 300_000,
      paymentEnrollmentSnapshots: [{
        orderId: 'order-pseudo-conflict', courseVersionId: 'version-pseudo-1', paidAt: '2026-08-20T10:00:00.000Z',
        enrollment: { courseVersionId: 'version-pseudo-2' },
      }],
      duplicateEnrollmentSnapshots: [], expectedCodes: ['ENROLLMENT_VERSION_MISMATCH'],
    },
  ],
};

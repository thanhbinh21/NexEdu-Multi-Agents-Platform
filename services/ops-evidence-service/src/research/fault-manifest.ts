import { createHash } from 'node:crypto';
import {
  detectEnrollmentDuplicateAnomalies,
  detectPaymentEnrollmentAnomalies,
  type EnrollmentDuplicateSnapshot,
  type PaymentEnrollmentSnapshot,
  type CompletionCertificateSnapshot,
  detectCompletionCertificateAnomalies,
} from '../anomaly/payment-enrollment-detector.js';

export type FaultCase = {
  id: string;
  observedAt: string;
  graceMs: number;
  paymentEnrollmentSnapshots: PaymentEnrollmentSnapshot[];
  duplicateEnrollmentSnapshots: EnrollmentDuplicateSnapshot[];
  completionCertificateSnapshots?: CompletionCertificateSnapshot[];
  expectedCodes: string[];
};

export type FaultManifest = { schemaVersion: 1; cases: FaultCase[] };

function canonicalize(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonicalize);
  if (value && typeof value === 'object') {
    return Object.keys(value as Record<string, unknown>).sort().reduce<Record<string, unknown>>((result, key) => {
      result[key] = canonicalize((value as Record<string, unknown>)[key]);
      return result;
    }, {});
  }
  return value;
}

function sortedCases(manifest: FaultManifest): FaultCase[] {
  const ids = new Set<string>();
  for (const item of manifest.cases) {
    if (!item.id || ids.has(item.id)) throw new Error('Fault manifest case IDs must be unique and non-empty');
    if (!Number.isFinite(item.graceMs) || item.graceMs < 0) throw new Error(`Fault manifest has invalid graceMs: ${item.id}`);
    if (Number.isNaN(new Date(item.observedAt).getTime())) throw new Error(`Fault manifest has invalid observedAt: ${item.id}`);
    ids.add(item.id);
  }
  return [...manifest.cases].sort((left, right) => left.id.localeCompare(right.id));
}

export function freezeFaultManifest(manifest: FaultManifest): { manifestChecksum: string; caseCount: number } {
  const cases = sortedCases(manifest).map((item) => canonicalize(item));
  const canonical = JSON.stringify({ schemaVersion: manifest.schemaVersion, cases });
  return { manifestChecksum: createHash('sha256').update(canonical).digest('hex'), caseCount: cases.length };
}

export function scoreFaultManifest(manifest: FaultManifest): {
  manifestChecksum: string;
  passed: boolean;
  cases: Array<{ id: string; expectedCodes: string[]; actualCodes: string[]; passed: boolean }>;
} {
  const frozen = freezeFaultManifest(manifest);
  const cases = sortedCases(manifest).map((item) => {
    const actualCodes = [
      ...detectPaymentEnrollmentAnomalies(item.paymentEnrollmentSnapshots, new Date(item.observedAt), item.graceMs),
      ...detectEnrollmentDuplicateAnomalies(item.duplicateEnrollmentSnapshots),
      ...detectCompletionCertificateAnomalies(item.completionCertificateSnapshots ?? [], new Date(item.observedAt), item.graceMs),
    ].map((anomaly) => anomaly.code).sort();
    const expectedCodes = [...item.expectedCodes].sort();
    const passed = JSON.stringify(actualCodes) === JSON.stringify(expectedCodes);
    return { id: item.id, expectedCodes, actualCodes, passed };
  });
  return { manifestChecksum: frozen.manifestChecksum, passed: cases.every((item) => item.passed), cases };
}

import {
  checksumResearchArtifact,
  hasTypedEvidenceProvenance,
  validateObservationBundleV2,
  type EvidenceAvailability,
  type EvidenceFreshness,
  type ObservationBundleV2,
  type ObservationKind,
  type PublicEvidence,
  type ResearchJourney,
} from './research-contract-v2.js';

/** Redacted owner/ops row used by the runtime capture boundary. Raw payloads
 * never cross into a treatment; only the bounded facts supplied by the owner
 * adapter are serialized. */
export type RuntimeEvidenceRowV22 = {
  evidenceId: string;
  evidenceType: string;
  sourceService: string;
  sourceEventId: string;
  sourceSchemaVersion: number;
  occurredAt: string;
  observedAt: string;
  correlationId: string | null;
  causationId: string | null;
  freshness: EvidenceFreshness;
  payloadChecksum: string;
  facts: Record<string, string | number | boolean | null>;
};

const EVENT_KIND: Record<string, ObservationKind> = {
  'payment.order.completed': 'PAYMENT_STATE',
  'learning.enrollment.created': 'ENROLLMENT_STATE',
  'learning.completion.decided.v1': 'COMPLETION_STATE',
  'learning.certificate.issued.v1': 'CERTIFICATE_STATE',
};

function eventKind(eventType: string): ObservationKind {
  const kind = EVENT_KIND[eventType];
  if (!kind) throw new Error(`Unsupported runtime evidence event type: ${eventType}`);
  return kind;
}

export function toPublicEvidenceV22(row: RuntimeEvidenceRowV22): PublicEvidence {
  const factChecksum = checksumResearchArtifact(row.facts);
  const evidence: PublicEvidence = {
    evidenceId: row.evidenceId,
    kind: eventKind(row.evidenceType),
    observedAt: row.observedAt,
    freshness: row.freshness,
    facts: structuredClone(row.facts),
    provenance: {
      sourceService: row.sourceService,
      sourceEventType: row.evidenceType,
      sourceEventId: row.sourceEventId,
      sourceSchemaVersion: row.sourceSchemaVersion,
      occurredAt: row.occurredAt,
      correlationId: row.correlationId,
      causationId: row.causationId,
      payloadChecksum: row.payloadChecksum,
      factChecksum,
    },
  };
  if (!hasTypedEvidenceProvenance(evidence)) throw new Error('Runtime evidence provenance was not attached');
  return evidence;
}

export function captureObservationBundleV22(input: {
  caseId: string;
  journey: ResearchJourney;
  fixtureRevision: string;
  capturedAt: string;
  graceMs: number;
  elapsedMs: number;
  rows: RuntimeEvidenceRowV22[];
}): ObservationBundleV2 {
  const evidence = input.rows.map(toPublicEvidenceV22);
  const qualities = new Set(evidence.map((item) => item.freshness));
  const evidenceAvailability: EvidenceAvailability = qualities.has('UNKNOWN')
    ? 'PARTIAL'
    : qualities.has('STALE')
      ? 'STALE'
      : 'COMPLETE';
  const observation = validateObservationBundleV2({
    schemaVersion: 2,
    caseId: input.caseId,
    journey: input.journey,
    fixtureRevision: input.fixtureRevision,
    evidenceAvailability,
    capturedAt: input.capturedAt,
    observationWindow: { graceMs: input.graceMs, elapsedMs: input.elapsedMs },
    evidence,
  });
  if (observation.evidence.some((item) => !hasTypedEvidenceProvenance(item))) {
    throw new Error('Runtime capture requires typed provenance for every evidence item');
  }
  return observation;
}

export function runtimeOwnerEvidenceChecksum(rows: RuntimeEvidenceRowV22[]): string {
  return checksumResearchArtifact(rows.map((row) => ({
    evidenceId: row.evidenceId,
    sourceService: row.sourceService,
    sourceEventId: row.sourceEventId,
    payloadChecksum: row.payloadChecksum,
    facts: row.facts,
  })));
}


import { createHash } from 'node:crypto';
import { Client } from 'pg';

const dbUrl = process.env.OPS_DATABASE_URL || process.env.DATABASE_URL_OPS_EVIDENCE || process.env.DATABASE_URL;
const caseId = process.env.PHASE5_CASE_ID;
const correlationId = process.env.PHASE5_CORRELATION_ID;
const journey = process.env.PHASE5_JOURNEY;
const runId = process.env.PHASE5_CAPTURE_RUN_ID;
const sourceRevision = process.env.PHASE5_SOURCE_REVISION;
const graceMsInput = process.env.PHASE5_GRACE_MS ?? '300000';

function checksum(value) {
  const canonical = (input) => Array.isArray(input)
    ? input.map(canonical)
    : input && typeof input === 'object'
      ? Object.keys(input).sort().reduce((result, key) => ({ ...result, [key]: canonical(input[key]) }), {})
      : input;
  return createHash('sha256').update(JSON.stringify(canonical(value))).digest('hex');
}
function requireLocal(url) {
  if (!url) throw new Error('OPS_DATABASE_URL (or DATABASE_URL_OPS_EVIDENCE) is required');
  const parsed = new URL(url);
  if (!['127.0.0.1', 'localhost', '::1'].includes(parsed.hostname)) throw new Error('Runtime capture refuses non-local database targets');
}
function evidenceKind(eventType) {
  const kinds = {
    'payment.order.completed': 'PAYMENT_STATE',
    'learning.enrollment.created': 'ENROLLMENT_STATE',
    'learning.completion.decided.v1': 'COMPLETION_STATE',
    'learning.certificate.issued.v1': 'CERTIFICATE_STATE',
    'journey.projection.payment_enrollment': 'PROJECTION_STATE',
    'journey.projection.completion_certificate': 'PROJECTION_STATE',
  };
  const kind = kinds[eventType];
  if (!kind) throw new Error(`Unsupported runtime evidence event type: ${eventType}`);
  return kind;
}
function assertBounded(value, label, max) {
  if (typeof value !== 'string' || value.length === 0 || value.length > max) throw new Error(`${label} is invalid`);
}
function assertIdentifier(value, label, max = 128) {
  assertBounded(value, label, max);
  if (!/^[a-z0-9][a-z0-9._-]{2,127}$/.test(value)) throw new Error(`${label} must be a bounded lowercase identifier`);
}
function assertTimestamp(value, label) {
  if (Number.isNaN(new Date(value).getTime())) throw new Error(`${label} is not an ISO timestamp`);
}
function runtimeFreshness(row, capturedAt) {
  if (row.quality === 'STALE' || (row.fresh_until && new Date(row.fresh_until).getTime() < capturedAt.getTime())) return 'STALE';
  return 'FRESH';
}
const journeyEventTypes = {
  PAYMENT_ENROLLMENT: new Set(['payment.order.completed', 'learning.enrollment.created']),
  COMPLETION_CERTIFICATE: new Set(['learning.completion.decided.v1', 'learning.certificate.issued.v1']),
};
const expectedSourceService = {
  'payment.order.completed': 'payment-service',
  'learning.enrollment.created': 'learning-service',
  'learning.completion.decided.v1': 'learning-service',
  'learning.certificate.issued.v1': 'learning-service',
};
if (!caseId || !correlationId || !runId || !sourceRevision || !['PAYMENT_ENROLLMENT', 'COMPLETION_CERTIFICATE'].includes(journey)) {
  throw new Error('PHASE5_CASE_ID, PHASE5_CORRELATION_ID, PHASE5_JOURNEY, PHASE5_CAPTURE_RUN_ID and PHASE5_SOURCE_REVISION are required');
}
assertIdentifier(caseId, 'PHASE5_CASE_ID', 80);
assertBounded(correlationId, 'PHASE5_CORRELATION_ID', 128);
assertIdentifier(runId, 'PHASE5_CAPTURE_RUN_ID');
if (!/^[a-f0-9]{40}$/.test(sourceRevision)) throw new Error('PHASE5_SOURCE_REVISION must be a clean Git commit SHA');
const graceMs = Number(graceMsInput);
if (!Number.isInteger(graceMs) || graceMs < 0 || graceMs > 86_400_000) throw new Error('PHASE5_GRACE_MS must be an integer between 0 and 86400000');
requireLocal(dbUrl);

const client = new Client({ connectionString: dbUrl });
try {
  await client.connect();
  const capturedAt = new Date();
  const result = await client.query(`
    SELECT id, evidence_type, source_service, event_id, schema_version,
           occurred_at, observed_at, correlation_id, causation_id,
           fresh_until, quality, payload_hash, payload
    FROM evidence_items
    WHERE correlation_id = $1
    ORDER BY occurred_at ASC, event_id ASC
  `, [correlationId]);
  if (result.rows.length === 0) throw new Error('No runtime evidence found for correlation; execute the real service/Kafka journey first');
  const rows = result.rows.map((row) => {
    if (!journeyEventTypes[journey].has(row.evidence_type)) {
      throw new Error(`Evidence event type ${row.evidence_type} does not belong to ${journey}`);
    }
    if (row.source_service !== expectedSourceService[row.evidence_type]) {
      throw new Error(`Evidence source service does not match event type: ${row.event_id}`);
    }
    assertBounded(row.source_service, 'Evidence source service', 64);
    assertBounded(row.event_id, 'Evidence event ID', 128);
    if (!Number.isInteger(row.schema_version) || row.schema_version < 1 || row.schema_version > 100) {
      throw new Error(`Evidence schema version is invalid: ${row.event_id}`);
    }
    assertTimestamp(row.occurred_at, `Evidence occurredAt ${row.event_id}`);
    assertTimestamp(row.observed_at, `Evidence observedAt ${row.event_id}`);
    if (row.fresh_until !== null) assertTimestamp(row.fresh_until, `Evidence freshUntil ${row.event_id}`);
    if (!['FRESH', 'STALE', 'PARTIAL', 'UNKNOWN'].includes(row.quality)) throw new Error(`Evidence quality is invalid: ${row.event_id}`);
    if (row.correlation_id !== null) assertBounded(row.correlation_id, 'Evidence correlation ID', 128);
    if (row.causation_id !== null) assertBounded(row.causation_id, 'Evidence causation ID', 128);
    if (typeof row.payload_hash !== 'string' || !/^[a-f0-9]{64}$/.test(row.payload_hash)) {
      throw new Error(`Evidence payload checksum is invalid: ${row.event_id}`);
    }
    const payload = row.payload && typeof row.payload === 'object' && !Array.isArray(row.payload) ? row.payload : {};
    if (checksum(payload) !== row.payload_hash) {
      throw new Error(`Evidence payload checksum does not match stored payload: ${row.event_id}`);
    }
    const facts = row.evidence_type === 'payment.order.completed'
      ? { status: 'COMPLETED', courseVersionId: payload.course_version_id ?? null }
      : row.evidence_type === 'learning.enrollment.created'
        ? { status: 'PRESENT', courseVersionId: payload.course_version_id ?? null }
        : row.evidence_type === 'learning.completion.decided.v1'
          ? { status: payload.outcome ?? 'UNKNOWN', courseVersionId: payload.course_version_id ?? null }
          : row.evidence_type === 'learning.certificate.issued.v1'
            ? { status: 'PRESENT', courseVersionId: payload.course_version_id ?? null }
            : { status: 'UNKNOWN' };
    if (Object.keys(facts).length > 32) throw new Error(`Runtime evidence facts exceed bound: ${row.event_id}`);
    return {
      evidenceId: `runtime-${row.id}`,
      evidenceType: row.evidence_type,
      sourceService: row.source_service,
      sourceEventId: row.event_id,
      sourceSchemaVersion: row.schema_version,
      occurredAt: new Date(row.occurred_at).toISOString(),
      observedAt: new Date(row.observed_at).toISOString(),
      correlationId: row.correlation_id,
      causationId: row.causation_id,
      freshness: runtimeFreshness(row, capturedAt),
      payloadChecksum: row.payload_hash,
      facts,
    };
  });
  for (const eventType of journeyEventTypes[journey]) {
    if (!rows.some((row) => row.evidenceType === eventType)) {
      throw new Error(`Runtime capture is incomplete; missing ${eventType} for ${journey}`);
    }
  }
  const courseVersionIds = rows.map((row) => row.facts.courseVersionId).filter((value) => typeof value === 'string');
  if (courseVersionIds.length > 1 && new Set(courseVersionIds).size !== 1) {
    throw new Error('Runtime capture contains inconsistent courseVersionId facts');
  }
  const projectionResult = await client.query(`
    SELECT id, journey_type, business_key, correlation_id, checksum,
           quality, latest_occurred_at, observed_at, fresh_until, projection
    FROM journey_projections
    WHERE correlation_id = $1 AND journey_type = $2
    ORDER BY observed_at DESC, id DESC
    LIMIT 1
  `, [correlationId, journey === 'PAYMENT_ENROLLMENT' ? 'PAYMENT_ENROLLMENT' : 'COMPLETION_CERTIFICATE']);
  if (projectionResult.rows.length === 0) throw new Error(`No journey projection found for ${journey}; owner/Kafka path has not converged`);
  const projectionRow = projectionResult.rows[0];
  assertBounded(projectionRow.business_key, 'Projection business key', 128);
  assertBounded(projectionRow.journey_type, 'Projection journey type', 64);
  assertTimestamp(projectionRow.observed_at, `Projection observedAt ${projectionRow.id}`);
  if (projectionRow.latest_occurred_at !== null) assertTimestamp(projectionRow.latest_occurred_at, `Projection latestOccurredAt ${projectionRow.id}`);
  if (projectionRow.fresh_until !== null) assertTimestamp(projectionRow.fresh_until, `Projection freshUntil ${projectionRow.id}`);
  if (!['FRESH', 'STALE', 'PARTIAL', 'UNKNOWN'].includes(projectionRow.quality)) throw new Error(`Projection quality is invalid: ${projectionRow.id}`);
  if (typeof projectionRow.checksum !== 'string' || !/^[a-f0-9]{64}$/.test(projectionRow.checksum)) throw new Error(`Projection checksum is invalid: ${projectionRow.id}`);
  const projection = projectionRow.projection && typeof projectionRow.projection === 'object' && !Array.isArray(projectionRow.projection) ? projectionRow.projection : {};
  const projectionFacts = {
    quality: projectionRow.quality,
    projectionChecksum: projectionRow.checksum,
    hasPayment: Boolean(projection.payment),
    hasEnrollment: Boolean(projection.enrollment),
    hasCompletion: Boolean(projection.completion),
    hasCertificate: Boolean(projection.certificate),
  };
  const projectionEvidence = {
    evidenceId: `runtime-projection-${projectionRow.id}`,
    evidenceType: `journey.projection.${projectionRow.journey_type.toLowerCase()}`,
    sourceService: 'ops-evidence-service',
    sourceEventId: `projection-${projectionRow.id}`,
    sourceSchemaVersion: 2,
    occurredAt: new Date(projectionRow.latest_occurred_at ?? projectionRow.observed_at).toISOString(),
    observedAt: new Date(projectionRow.observed_at).toISOString(),
    correlationId: projectionRow.correlation_id,
    causationId: null,
    freshness: projectionRow.quality === 'STALE' ? 'STALE' : projectionRow.quality === 'FRESH' ? 'FRESH' : 'UNKNOWN',
    payloadChecksum: checksum(projection),
    facts: projectionFacts,
  };
  const earliestOccurredAt = rows.reduce((earliest, row) => {
    const occurredAt = new Date(row.occurredAt).getTime();
    return Math.min(earliest, occurredAt);
  }, capturedAt.getTime());
  const elapsedMs = Math.min(86_400_000, Math.max(0, capturedAt.getTime() - earliestOccurredAt));
  const publicEvidence = rows.concat(projectionEvidence).map((row) => ({
    evidenceId: row.evidenceId,
    kind: evidenceKind(row.evidenceType),
    observedAt: row.observedAt,
    freshness: row.freshness,
    facts: row.facts,
    provenance: {
      sourceService: row.sourceService, sourceEventType: row.evidenceType, sourceEventId: row.sourceEventId,
      sourceSchemaVersion: row.sourceSchemaVersion, occurredAt: row.occurredAt,
      correlationId: row.correlationId, causationId: row.causationId,
      payloadChecksum: row.payloadChecksum, factChecksum: checksum(row.facts),
    },
  }));
  const observation = {
    schemaVersion: 2, caseId, journey, fixtureRevision: `runtime-${sourceRevision.slice(0, 12)}`,
    evidenceAvailability: publicEvidence.some((item) => item.freshness === 'UNKNOWN') ? 'PARTIAL'
      : publicEvidence.some((item) => item.freshness === 'STALE') ? 'STALE' : 'COMPLETE', capturedAt: capturedAt.toISOString(),
    observationWindow: { graceMs, elapsedMs }, evidence: publicEvidence,
  };
  const ownerEvidenceChecksum = checksum(rows.map((row) => ({ evidenceId: row.evidenceId, sourceEventId: row.sourceEventId, payloadChecksum: row.payloadChecksum, facts: row.facts })));
  const runtimeFingerprint = checksum({ sourceRevision, caseId, journey, correlationId, eventIds: rows.map((row) => row.sourceEventId), projectionId: projectionRow.id });
  console.log(JSON.stringify({
    artifactPurpose: 'RUNTIME_CAPTURE', captureStatus: 'OBSERVATION_ONLY', captureRunId: runId, sourceRevision, caseId, journey,
    checksums: { ownerEvidenceChecksum, projectionChecksum: projectionRow.checksum, runtimeFingerprint },
    cleanupAssertion: { asserted: false, reason: 'Adapter reads an existing run and does not own fixture lifecycle' },
    observation,
  }, null, 2));
} finally {
  await client.end().catch(() => undefined);
}

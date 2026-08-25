import { createHash } from 'node:crypto';

export type EvidenceQuality = 'FRESH' | 'STALE' | 'PARTIAL' | 'UNKNOWN';

export interface EvidenceEnvelopeInput {
  event_id?: unknown;
  event_type?: unknown;
  schema_version?: unknown;
  timestamp?: unknown;
  trace_id?: unknown;
  correlation_id?: unknown;
  causation_id?: unknown;
  data?: unknown;
}

export interface NormalizedEvidence {
  evidenceType: string;
  schemaVersion: number;
  sourceService: string;
  sourceResourceType: string;
  sourceResourceId: string;
  eventId: string;
  traceId: string | null;
  correlationId: string | null;
  causationId: string | null;
  occurredAt: Date;
  freshUntil: Date | null;
  quality: EvidenceQuality;
  redactionClass: string;
  payloadHash: string;
  payload: Record<string, unknown>;
}

const REDACTED_KEY = /email|password|token|secret|authorization|answer|phone|address/i;

function asNonEmptyString(value: unknown, label: string): string {
  if (typeof value !== 'string' || value.trim() === '') throw new Error(`${label} is required`);
  return value;
}

function asRecord(value: unknown, label: string): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new Error(`${label} must be an object`);
  return value as Record<string, unknown>;
}

function optionalString(value: unknown): string | null {
  return typeof value === 'string' && value.trim() !== '' ? value : null;
}

function canonicalize(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonicalize);
  if (value && typeof value === 'object') {
    return Object.keys(value as Record<string, unknown>)
      .sort()
      .reduce<Record<string, unknown>>((result, key) => {
        result[key] = canonicalize((value as Record<string, unknown>)[key]);
        return result;
      }, {});
  }
  return value;
}

function redact(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(redact);
  if (value && typeof value === 'object') {
    return Object.entries(value as Record<string, unknown>).reduce<Record<string, unknown>>((result, [key, nested]) => {
      if (!REDACTED_KEY.test(key)) result[key] = redact(nested);
      return result;
    }, {});
  }
  return value;
}

function resolveResource(eventType: string, data: Record<string, unknown>): { type: string; id: string } {
  const candidates: Array<{ type: string; key: string }> = eventType.startsWith('payment.')
    ? [{ type: 'order', key: 'order_id' }]
    : eventType.startsWith('learning.enrollment.')
      ? [{ type: 'enrollment', key: 'enrollment_id' }, { type: 'order', key: 'order_id' }]
      : eventType.startsWith('learning.completion.')
        ? [{ type: 'enrollment', key: 'enrollment_id' }]
        : eventType.startsWith('learning.certificate.')
          ? [{ type: 'certificate', key: 'certificate_number' }]
          : [{ type: 'aggregate', key: 'aggregate_id' }];

  for (const candidate of candidates) {
    const id = optionalString(data[candidate.key]);
    if (id) return { type: candidate.type, id };
  }
  throw new Error('A stable source resource identifier is required');
}

export function normalizeEvidenceEnvelope(input: EvidenceEnvelopeInput, sourceService: string): NormalizedEvidence {
  const eventId = asNonEmptyString(input.event_id, 'event_id');
  const eventType = asNonEmptyString(input.event_type, 'event_type');
  const occurredAt = new Date(asNonEmptyString(input.timestamp, 'timestamp'));
  if (Number.isNaN(occurredAt.getTime())) throw new Error('timestamp must be an ISO date');

  const data = asRecord(input.data, 'data');
  const resource = resolveResource(eventType, data);
  const payload = redact(data) as Record<string, unknown>;
  const schemaVersion = typeof input.schema_version === 'number' && Number.isInteger(input.schema_version) && input.schema_version > 0
    ? input.schema_version
    : 1;
  const correlationId = optionalString(input.correlation_id) ?? resource.id;

  return {
    evidenceType: eventType,
    schemaVersion,
    sourceService: asNonEmptyString(sourceService, 'source service'),
    sourceResourceType: resource.type,
    sourceResourceId: resource.id,
    eventId,
    traceId: optionalString(input.trace_id),
    correlationId,
    causationId: optionalString(input.causation_id),
    occurredAt,
    freshUntil: null,
    quality: 'UNKNOWN',
    redactionClass: 'INTERNAL',
    payloadHash: createHash('sha256').update(JSON.stringify(canonicalize(payload))).digest('hex'),
    payload,
  };
}

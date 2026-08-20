import type { KafkaEventEnvelope } from '@lms/kafka-client';
import { normalizeEvidenceEnvelope } from './evidence-normalizer.js';

type ParseResult = { ok: true; envelope: KafkaEventEnvelope<unknown> } | { ok: false; reason: string };

function isBoundedText(value: unknown, maxLength = 256): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= maxLength;
}

/** Accepts legacy envelopes during the cutover but enforces Phase 4 metadata for schema v1. */
export function parseEvidenceKafkaEnvelope(rawValue: string, topic: string): ParseResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawValue);
  } catch {
    return { ok: false, reason: 'INVALID_JSON' };
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return { ok: false, reason: 'INVALID_ENVELOPE' };
  const envelope = parsed as Record<string, unknown>;
  if (!isBoundedText(envelope.event_id)) return { ok: false, reason: 'MISSING_EVENT_ID' };
  if (!isBoundedText(envelope.event_type)) return { ok: false, reason: 'MISSING_EVENT_TYPE' };
  if (envelope.event_type !== topic) return { ok: false, reason: 'EVENT_TYPE_TOPIC_MISMATCH' };
  if (!isBoundedText(envelope.trace_id)) return { ok: false, reason: 'MISSING_TRACE_ID' };
  if (!isBoundedText(envelope.timestamp) || Number.isNaN(new Date(envelope.timestamp).getTime())) return { ok: false, reason: 'INVALID_TIMESTAMP' };
  if (!envelope.data || typeof envelope.data !== 'object' || Array.isArray(envelope.data)) return { ok: false, reason: 'INVALID_DATA' };
  if (envelope.schema_version !== undefined && (!Number.isInteger(envelope.schema_version) || (envelope.schema_version as number) < 1)) {
    return { ok: false, reason: 'INVALID_SCHEMA_VERSION' };
  }
  if (envelope.schema_version !== undefined && envelope.schema_version !== 1) return { ok: false, reason: 'UNSUPPORTED_SCHEMA_VERSION' };
  if (envelope.schema_version === 1 && !isBoundedText(envelope.correlation_id)) return { ok: false, reason: 'MISSING_CORRELATION_ID' };
  if (envelope.correlation_id !== undefined && !isBoundedText(envelope.correlation_id)) return { ok: false, reason: 'INVALID_CORRELATION_ID' };
  if (envelope.causation_id !== undefined && !isBoundedText(envelope.causation_id)) return { ok: false, reason: 'INVALID_CAUSATION_ID' };
  return {
    ok: true,
    envelope: {
      event_id: envelope.event_id as string,
      event_type: envelope.event_type as string,
      ...(envelope.schema_version !== undefined ? { schema_version: envelope.schema_version as number } : {}),
      timestamp: envelope.timestamp as string,
      trace_id: envelope.trace_id as string,
      ...(envelope.correlation_id !== undefined ? { correlation_id: envelope.correlation_id as string } : {}),
      ...(envelope.causation_id !== undefined ? { causation_id: envelope.causation_id as string } : {}),
      data: envelope.data,
    },
  };
}

export function isEvidenceEnvelopeIngestible(envelope: KafkaEventEnvelope<unknown>, sourceService: string): { ok: true } | { ok: false; reason: string } {
  try {
    normalizeEvidenceEnvelope(envelope, sourceService);
    return { ok: true };
  } catch {
    return { ok: false, reason: 'INVALID_EVIDENCE_PAYLOAD' };
  }
}

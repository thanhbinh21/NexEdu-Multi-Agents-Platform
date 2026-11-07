const ORDER_CORRELATED_TOPIC = 'learning.enrollment.created';
const ENROLLMENT_CORRELATED_TOPICS = new Set([
  'learning.completion.decided.v1',
  'learning.certificate.issued.v1',
]);

/**
 * Kafka partitioning can remain user-oriented while correlation follows the
 * business journey used by reconciliation and tracing.
 */
export function correlationForOutboxEvent(topic: string, payload: unknown, fallback: string): string {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return fallback;
  const data = payload as Record<string, unknown>;
  const key = topic === ORDER_CORRELATED_TOPIC
    ? data.order_id
    : ENROLLMENT_CORRELATED_TOPICS.has(topic)
      ? (data.certificate_type === 'CREATOR_PATH'
        ? data.creator_path_enrollment_manifest_id
        : data.enrollment_id)
      : null;
  return typeof key === 'string' && key.length > 0 ? key : fallback;
}

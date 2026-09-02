import { describe, expect, it, vi } from 'vitest';
import { EvidenceIngestionService } from '../../src/evidence/evidence-ingestion.service.js';

describe('EvidenceIngestionService', () => {
  const envelope = {
    event_id: 'evt-1',
    event_type: 'payment.order.completed',
    timestamp: '2026-08-20T10:00:00.000Z',
    trace_id: 'trace-1',
    data: { order_id: 'order-1', amount: 200000 },
  };

  it('uses source service and event ID as the idempotency boundary', async () => {
    const findUnique = vi.fn().mockResolvedValue(null);
    const create = vi.fn().mockResolvedValue({ id: 'evidence-1' });
    const service = new EvidenceIngestionService({ evidenceItem: { findUnique, create } } as never);

    await expect(service.ingest(envelope, 'payment-service')).resolves.toEqual({ id: 'evidence-1', created: true });
    expect(findUnique).toHaveBeenCalledWith(expect.objectContaining({
      where: { sourceService_eventId: { sourceService: 'payment-service', eventId: 'evt-1' } },
    }));
  });

  it('records created, duplicate, and rejected outcomes without customer identifiers', async () => {
    const increment = vi.fn();
    const metrics = { increment };
    const created = new EvidenceIngestionService({ evidenceItem: { findUnique: vi.fn().mockResolvedValue(null), create: vi.fn().mockResolvedValue({ id: 'created' }) } } as never, metrics as never);
    const duplicate = new EvidenceIngestionService({ evidenceItem: { findUnique: vi.fn().mockResolvedValue({ id: 'duplicate' }), create: vi.fn() } } as never, metrics as never);
    const rejected = new EvidenceIngestionService({ evidenceItem: { findUnique: vi.fn(), create: vi.fn() } } as never, metrics as never);

    await created.ingest(envelope, 'payment-service');
    await duplicate.ingest(envelope, 'payment-service');
    await expect(rejected.ingest(envelope, 'browser-client')).rejects.toThrow('not allowed');
    expect(increment).toHaveBeenCalledWith('evidence_ingested_total');
    expect(increment).toHaveBeenCalledWith('evidence_duplicate_total');
    expect(increment).toHaveBeenCalledWith('evidence_rejected_total');
  });

  it('counts a malformed envelope from an allowed source as rejected', async () => {
    const increment = vi.fn();
    const service = new EvidenceIngestionService({ evidenceItem: { findUnique: vi.fn(), create: vi.fn() } } as never, { increment } as never);

    await expect(service.ingest({ ...envelope, data: {} }, 'payment-service')).rejects.toThrow('resource identifier');
    expect(increment).toHaveBeenCalledWith('evidence_rejected_total');
  });

  it('returns the prior item without writing when the event was already ingested', async () => {
    const create = vi.fn();
    const service = new EvidenceIngestionService({
      evidenceItem: { findUnique: vi.fn().mockResolvedValue({ id: 'evidence-existing' }), create },
    } as never);

    await expect(service.ingest(envelope, 'payment-service')).resolves.toEqual({ id: 'evidence-existing', created: false });
    expect(create).not.toHaveBeenCalled();
  });

  it('rejects untrusted source service names before persistence', async () => {
    const service = new EvidenceIngestionService({ evidenceItem: { findUnique: vi.fn(), create: vi.fn() } } as never);
    await expect(service.ingest(envelope, 'browser-client')).rejects.toThrow('not allowed');
  });

  it('maps a Kafka envelope to the same idempotent evidence boundary', async () => {
    const findUnique = vi.fn().mockResolvedValue(null);
    const create = vi.fn().mockResolvedValue({ id: 'evidence-kafka-1' });
    const service = new EvidenceIngestionService({ evidenceItem: { findUnique, create } } as never);

    await expect(service.ingestKafkaEnvelope({
      ...envelope, schema_version: 1, correlation_id: 'order-1', causation_id: 'command-1',
    }, 'payment-service')).resolves.toEqual({ id: 'evidence-kafka-1', created: true });
    expect(findUnique).toHaveBeenCalledWith(expect.objectContaining({
      where: { sourceService_eventId: { sourceService: 'payment-service', eventId: 'evt-1' } },
    }));
    expect(create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ correlationId: 'order-1', causationId: 'command-1' }),
    }));
  });

  it('uses order_id as the journey correlation for enrollment facts even when transport correlation differs', async () => {
    const findUnique = vi.fn().mockResolvedValue(null);
    const create = vi.fn().mockResolvedValue({ id: 'evidence-enrollment-1' });
    const service = new EvidenceIngestionService({ evidenceItem: { findUnique, create } } as never);

    await service.ingestKafkaEnvelope({
      event_id: 'enrollment-event-1', event_type: 'learning.enrollment.created', timestamp: '2026-08-20T10:00:30.000Z', trace_id: 'trace-1', correlation_id: 'user-1',
      data: { order_id: 'order-1', enrollment_id: 'enrollment-1', course_version_id: 'version-1' },
    }, 'learning-service');
    expect(create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ correlationId: 'order-1' }),
    }));
  });

  it('uses enrollment_id as the journey correlation for completion and certificate facts', async () => {
    const findUnique = vi.fn().mockResolvedValue(null);
    const create = vi.fn().mockResolvedValue({ id: 'evidence-completion-1' });
    const service = new EvidenceIngestionService({ evidenceItem: { findUnique, create } } as never);

    await service.ingestKafkaEnvelope({
      event_id: 'completion-event-1', event_type: 'learning.completion.decided.v1', timestamp: '2026-08-20T10:00:00.000Z', trace_id: 'trace-1', correlation_id: 'user-1',
      data: { enrollment_id: 'enrollment-1', course_version_id: 'version-1', outcome: 'COMPLETED' },
    }, 'learning-service');
    expect(create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ correlationId: 'enrollment-1' }),
    }));
  });
});

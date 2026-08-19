import { describe, it, expect, vi } from 'vitest';
import { EnrollmentCreatedSchema, validateKafkaEvent } from '@lms/kafka-client';

describe('Course Service Kafka Consumer DLQ & Event Handling (IMP-030)', () => {
  it('should validate valid learning.enrollment.created event data', () => {
    const validData = {
      order_id: 'order-123',
      user_id: 'user-456',
      course_id: '22222222-2222-4222-8222-222222222222',
      course_version_id: '33333333-3333-4333-8333-333333333333',
      enrolled_at: '2026-05-23T00:00:05.000Z',
    };

    const validated = validateKafkaEvent(
      EnrollmentCreatedSchema,
      validData,
      'learning.enrollment.created',
      { error: vi.fn(), warn: vi.fn(), info: vi.fn() } as any,
    );

    expect(validated).toBeDefined();
    expect(validated?.order_id).toBe('order-123');
    expect(validated?.user_id).toBe('user-456');
    expect(validated?.course_id).toBe('22222222-2222-4222-8222-222222222222');
    expect(validated?.enrolled_at).toBe('2026-05-23T00:00:05.000Z');
  });

  it('should reject malformed learning.enrollment.created event data', () => {
    const invalidData = {
      order_id: 'order-123',
      // missing user_id and course_id
    };

    const validated = validateKafkaEvent(
      EnrollmentCreatedSchema,
      invalidData,
      'learning.enrollment.created',
      { error: vi.fn(), warn: vi.fn(), info: vi.fn() } as any,
    );

    expect(validated).toBeNull();
  });
});

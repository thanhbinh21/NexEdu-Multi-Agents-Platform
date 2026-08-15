import { describe, it, expect, vi } from 'vitest';
import { EnrollmentCreatedSchema, validateKafkaEvent } from '@lms/kafka-client';

describe('Course Service Kafka Consumer DLQ & Event Handling (IMP-030)', () => {
  it('should validate valid learning.enrollment.created event data', () => {
    const validData = {
      order_id: 'order-123',
      user_id: 'user-456',
      course_id: 'course-789',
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
    expect(validated?.course_id).toBe('course-789');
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

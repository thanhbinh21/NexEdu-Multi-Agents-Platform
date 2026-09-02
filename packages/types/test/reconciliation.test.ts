import { describe, it, expect } from 'vitest';
import { reconcilePaymentAndEnrollments, type OrderRecord, type EnrollmentRecord } from '../src/reconciliation.js';

describe('Payment–Learning Reconciliation (IMP-041)', () => {
  it('should identify paid orders missing corresponding enrollments', () => {
    const orders: OrderRecord[] = [
      { id: 'order-1', userId: 'user-1', courseId: 'course-1', status: 'COMPLETED' },
      { id: 'order-2', userId: 'user-2', courseId: 'course-2', status: 'COMPLETED' },
      { id: 'order-3', userId: 'user-3', courseId: 'course-3', status: 'PENDING' },
    ];

    const enrollments: EnrollmentRecord[] = [
      { id: 'enr-1', orderId: 'order-1', userId: 'user-1', courseId: 'course-1' },
    ];

    const report = reconcilePaymentAndEnrollments(orders, enrollments);

    expect(report.missingEnrollments).toHaveLength(1);
    expect(report.missingEnrollments[0].orderId).toBe('order-2');
    expect(report.mismatches).toHaveLength(0);
    expect(report.totalCompletedOrders).toBe(2);
    expect(report.totalMatched).toBe(1);
  });

  it('should detect mismatch if enrollment courseId or userId does not match order', () => {
    const orders: OrderRecord[] = [
      { id: 'order-1', userId: 'user-1', courseId: 'course-1', status: 'COMPLETED' },
    ];

    const enrollments: EnrollmentRecord[] = [
      { id: 'enr-1', orderId: 'order-1', userId: 'user-1', courseId: 'wrong-course' },
    ];

    const report = reconcilePaymentAndEnrollments(orders, enrollments);

    expect(report.mismatches).toHaveLength(1);
    expect(report.mismatches[0].orderId).toBe('order-1');
    expect(report.mismatches[0].expectedCourseId).toBe('course-1');
    expect(report.mismatches[0].actualCourseId).toBe('wrong-course');
  });

  it('should return 100% match when all completed orders have valid enrollments', () => {
    const orders: OrderRecord[] = [
      { id: 'order-1', userId: 'user-1', courseId: 'course-1', status: 'COMPLETED' },
    ];

    const enrollments: EnrollmentRecord[] = [
      { id: 'enr-1', orderId: 'order-1', userId: 'user-1', courseId: 'course-1' },
    ];

    const report = reconcilePaymentAndEnrollments(orders, enrollments);

    expect(report.missingEnrollments).toHaveLength(0);
    expect(report.mismatches).toHaveLength(0);
    expect(report.isClean).toBe(true);
  });
});

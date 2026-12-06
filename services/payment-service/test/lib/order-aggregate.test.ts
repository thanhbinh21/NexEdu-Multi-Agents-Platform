import { describe, expect, it } from 'vitest';
import { foldOrderEvents, ORDER_EVENT_TYPES, type StoredOrderEvent } from '../../src/lib/order-aggregate.js';

function event(version: number, eventType: string, payload: Record<string, unknown>): StoredOrderEvent {
  return {
    orderId: 'order-1',
    eventType,
    version,
    payload: payload as StoredOrderEvent['payload'],
    occurredAt: new Date(`2026-05-23T00:00:0${version}.000Z`),
  };
}

describe('foldOrderEvents', () => {
  it('rebuilds a completed order from payment events', () => {
    const state = foldOrderEvents([
      event(1, ORDER_EVENT_TYPES.ORDER_CREATED, {
        orderId: 'order-1',
        userId: 'user-1',
        courseId: 'course-1',
        instructorId: 'instructor-1',
        courseTitle: 'Course title',
        amount: 150000,
        currency: 'VND',
        paymentCode: 'NEXEDU-ORDER-1',
        traceId: 'trace-1',
      }),
      event(2, ORDER_EVENT_TYPES.PAYMENT_INSTRUCTIONS_GENERATED, {
        orderId: 'order-1',
        qrCodeUrl: 'https://vietqr.app/img?amount=150000',
        expiresAt: '2026-05-23T00:15:00.000Z',
      }),
      event(3, ORDER_EVENT_TYPES.PAYMENT_CALLBACK_RECEIVED, {
        orderId: 'order-1',
        callbackKind: 'IPN',
        responseCode: '00',
        transactionStatus: '00',
        providerTransactionId: 'sepay-1',
        bankCode: 'NCB',
      }),
      event(4, ORDER_EVENT_TYPES.PAYMENT_VERIFIED, {
        orderId: 'order-1',
        providerTransactionId: 'sepay-1',
        providerBankCode: 'SEPAY',
        amountVerified: true,
      }),
      event(5, ORDER_EVENT_TYPES.ORDER_COMPLETED, {
        orderId: 'order-1',
        paidAt: '2026-05-23T00:00:05.000Z',
      }),
    ]);

    expect(state.status).toBe('COMPLETED');
    expect(state.version).toBe(5);
    expect(state.providerTransactionId).toBe('sepay-1');
    expect(state.providerBankCode).toBe('SEPAY');
    expect(state.paidAt?.toISOString()).toBe('2026-05-23T00:00:05.000Z');
  });

  it('rebuilds a failed order without losing callback response code', () => {
    const state = foldOrderEvents([
      event(1, ORDER_EVENT_TYPES.ORDER_CREATED, {
        orderId: 'order-1',
        userId: 'user-1',
        courseId: 'course-1',
        instructorId: 'instructor-1',
        amount: 150000,
        currency: 'VND',
        paymentCode: 'NEXEDU-ORDER-1',
      }),
      event(2, ORDER_EVENT_TYPES.PAYMENT_CALLBACK_RECEIVED, {
        orderId: 'order-1',
        callbackKind: 'IPN',
        responseCode: '24',
        transactionStatus: '02',
      }),
      event(3, ORDER_EVENT_TYPES.ORDER_FAILED, {
        orderId: 'order-1',
        reason: 'code=24 status=02',
        responseCode: '24',
      }),
    ]);

    expect(state.status).toBe('FAILED');
    expect(state.failureReason).toBe('code=24 status=02');
    expect(state.providerResponseCode).toBe('24');
  });

  it('rebuilds a refunded order with refunded event', () => {
    const state = foldOrderEvents([
      event(1, ORDER_EVENT_TYPES.ORDER_CREATED, {
        orderId: 'order-1',
        userId: 'user-1',
        courseId: 'course-1',
        instructorId: 'instructor-1',
        amount: 150000,
        currency: 'VND',
        paymentCode: 'NEXEDU-ORDER-1',
      }),
      event(2, ORDER_EVENT_TYPES.ORDER_COMPLETED, {
        orderId: 'order-1',
        paidAt: '2026-05-23T00:00:05.000Z',
      }),
      event(3, ORDER_EVENT_TYPES.ORDER_REFUNDED, {
        orderId: 'order-1',
        adminId: 'admin-1',
        refundReason: 'Customer request within 7 days',
      }),
    ]);

    expect(state.status).toBe('REFUNDED');
    expect(state.version).toBe(3);
  });

  it('preserves CREATOR_PATH productType, creatorPathId, and creatorPathTitle when folding events', () => {
    const state = foldOrderEvents([
      event(1, ORDER_EVENT_TYPES.ORDER_CREATED, {
        orderId: 'path-order-1',
        userId: 'user-1',
        productType: 'CREATOR_PATH',
        creatorPathId: 'path-1',
        productTitle: 'System Design Path',
        instructorId: 'creator-1',
        amount: 300_000,
        currency: 'VND',
        paymentCode: 'NEXEDU-PATH-1',
      }),
    ]);

    expect(state.productType).toBe('CREATOR_PATH');
    expect(state.creatorPathId).toBe('path-1');
    expect(state.creatorPathTitle).toBe('System Design Path');
  });
});

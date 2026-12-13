import 'reflect-metadata';
import { PATH_METADATA } from '@nestjs/common/constants';
import { describe, expect, it } from 'vitest';
import { OrderController } from '../../src/order/order.controller.js';

const retiredRefundRoutes = [
  'api/admin/orders/:orderId/refunds',
  'api/admin/orders/:orderId/refund',
  'api/admin/refunds/:refundId/confirm',
  'api/admin/refunds/:refundId/fail',
];

describe('retired voluntary refund routes', () => {
  it.each(retiredRefundRoutes)('does not register %s', (retiredRoute) => {
    const routePaths = Object.getOwnPropertyNames(OrderController.prototype).map((methodName) => {
      const handler = (OrderController.prototype as Record<string, unknown>)[methodName];
      return typeof handler === 'function' ? Reflect.getMetadata(PATH_METADATA, handler) : undefined;
    });

    expect(routePaths).not.toContain(retiredRoute);
  });
});

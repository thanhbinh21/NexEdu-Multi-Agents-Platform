import { describe, expect, it } from 'vitest';
import { PATH_METADATA } from '@nestjs/common/constants';
import { OrderController } from '../../src/order/order.controller.js';

describe('OrderController route precedence', () => {
  it('declares the collection route before the dynamic order id route', () => {
    const methods = Object.getOwnPropertyNames(OrderController.prototype);
    const getMyOrdersIndex = methods.indexOf('getMyOrders');
    const getOrderIndex = methods.indexOf('getOrder');

    expect(Reflect.getMetadata(PATH_METADATA, OrderController.prototype.getMyOrders)).toBe('api/orders/my');
    expect(Reflect.getMetadata(PATH_METADATA, OrderController.prototype.getOrder)).toBe('api/orders/:id');
    expect(getMyOrdersIndex).toBeGreaterThan(-1);
    expect(getOrderIndex).toBeGreaterThan(-1);
    expect(getMyOrdersIndex).toBeLessThan(getOrderIndex);
  });
});

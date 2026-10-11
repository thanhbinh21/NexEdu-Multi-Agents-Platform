import { describe, expect, it } from 'vitest';
import { GUARDS_METADATA, MODULE_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { AdminGuard, AuthGuard } from '@lms/nestjs-common';
import { ActiveAccountGuard } from '../../src/auth/active-account.guard.js';
import { OrderModule } from '../../src/order/order.module.js';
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

  it('revalidates the current account on every protected API order route', () => {
    const protectedApiMethods = Object.getOwnPropertyNames(OrderController.prototype).filter((methodName) => {
      const handler = OrderController.prototype[methodName as keyof OrderController.prototype];
      return typeof handler === 'function' && String(Reflect.getMetadata(PATH_METADATA, handler)).startsWith('api/');
    });

    expect(protectedApiMethods.length).toBeGreaterThan(0);
    for (const methodName of protectedApiMethods) {
      const handler = OrderController.prototype[methodName as keyof OrderController.prototype] as Function;
      const guards = Reflect.getMetadata(GUARDS_METADATA, handler) as unknown[];
      expect(guards).toContain(ActiveAccountGuard);
      expect(guards.some((guard) => guard === AuthGuard || guard === AdminGuard)).toBe(true);
    }
    expect(Reflect.getMetadata(MODULE_METADATA.PROVIDERS, OrderModule)).toContain(ActiveAccountGuard);
  });
});

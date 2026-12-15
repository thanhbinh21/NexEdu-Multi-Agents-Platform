import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { PaymentQr } from './PaymentQr';
import { resolveCourseCheckoutOutcome } from './CourseCheckoutModal';

describe('course checkout payment and access outcomes', () => {
  it('never loads a bank QR for a demo build or a test order', () => {
    const info = { amount: 200000, paymentCode: 'NEX' + 'A'.repeat(30), qrCodeUrl: 'https://vietqr.app/img?acc=12345678' };
    const render = (environment: 'test' | 'live') => renderToStaticMarkup(createElement(PaymentQr, {
      info: { ...info, environment }, label: 'Mã QR', className: 'size-44',
    }));
    try {
      vi.stubEnv('NEXT_PUBLIC_SEPAY_MODE', 'test');
      expect(render('live')).toContain('<svg');
      expect(render('live')).not.toContain('vietqr.app');
      vi.stubEnv('NEXT_PUBLIC_SEPAY_MODE', 'live');
      expect(render('test')).toContain('<svg');
      expect(render('test')).not.toContain('vietqr.app');
      expect(render('live')).toContain('<img');
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it('does not infer successful payment from ACTIVE access when the order is pending or unreadable', () => {
    expect(resolveCourseCheckoutOutcome('PENDING', 'ACTIVE')).toBe('ACCESS_ACTIVE');
    expect(resolveCourseCheckoutOutcome(null, 'ACTIVE')).toBe('ACCESS_ACTIVE');
  });

  it('reports payment only after the exact order is COMPLETED and keeps pending access in a waiting state', () => {
    expect(resolveCourseCheckoutOutcome('COMPLETED', 'ACTIVE')).toBe('PAYMENT_AND_ACCESS_ACTIVE');
    expect(resolveCourseCheckoutOutcome('COMPLETED', 'NOT_ENROLLED')).toBe('PAYMENT_PENDING_ACCESS');
  });
});

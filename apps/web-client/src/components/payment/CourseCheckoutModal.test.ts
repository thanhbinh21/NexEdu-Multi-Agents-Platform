import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { PaymentQr } from './PaymentQr';
import { resolveCourseCheckoutOutcome } from './CourseCheckoutModal';

describe('course checkout payment and access outcomes', () => {
  it('renders the dynamic VietQR image from paymentInfo.qrCodeUrl in both test and live environments', () => {
    const info = { amount: 200000, paymentCode: 'NEX' + 'A'.repeat(30), qrCodeUrl: 'https://vietqr.app/img?acc=6529473109&bank=VPBank&amount=200000' };
    const render = (environment: 'test' | 'live', qrCodeUrl: string | null = info.qrCodeUrl) => renderToStaticMarkup(createElement(PaymentQr, {
      info: { ...info, environment, qrCodeUrl }, label: 'Mã QR', className: 'size-44',
    }));
    try {
      vi.stubEnv('NEXT_PUBLIC_SEPAY_MODE', 'test');
      expect(render('test')).toContain('<img');
      expect(render('test')).toContain('https://vietqr.app/img');
      expect(render('test')).not.toContain('<svg');
      expect(render('test', null)).toBe('');

      vi.stubEnv('NEXT_PUBLIC_SEPAY_MODE', 'live');
      expect(render('live')).toContain('<img');
      expect(render('live')).toContain('https://vietqr.app/img');
      expect(render('live', null)).toBe('');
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
    expect(resolveCourseCheckoutOutcome('COMPLETED', 'UNKNOWN')).toBe('PAYMENT_PENDING_ACCESS');
  });

  it('PAY-08: maps REVOKED enrollment distinctly instead of infinite pending-access waiting', () => {
    expect(resolveCourseCheckoutOutcome('COMPLETED', 'REVOKED')).toBe('PAYMENT_ACCESS_REVOKED');
    expect(resolveCourseCheckoutOutcome('PENDING', 'REVOKED')).toBe('ACCESS_REVOKED');
    expect(resolveCourseCheckoutOutcome(null, 'REVOKED')).toBe('ACCESS_REVOKED');
  });
});

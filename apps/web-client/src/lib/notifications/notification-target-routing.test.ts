import { describe, expect, it } from 'vitest';
import { resolveNotificationTarget } from './notification-target';

const ticketId = 'f8e8fa88-dcbf-4bc3-8501-0ae9aa9a4b0a';

describe('notification in-app targets', () => {
  it('opens learning for enrollment updates even when the payload includes an order ID', () => {
    expect(resolveNotificationTarget({ type: 'ENROLLMENT_CREATED', metadata: { courseId: 'course-1', orderId: 'order-1' } }, 'STUDENT')).toBe('/learn/course-1');
    expect(resolveNotificationTarget({ type: 'PAYMENT_SUCCESS', metadata: { courseId: 'course-1', orderId: 'order-1' } }, 'STUDENT')).toBe('/dashboard/orders');
  });
  it('opens the issued certificate when old metadata lacks an explicit route', () => {
    expect(resolveNotificationTarget({ type: 'CERTIFICATE_ISSUED', metadata: { certificateNumber: 'CERT-2026-1', courseId: 'course-1' } }, 'STUDENT')).toBe('/certificates/CERT-2026-1');
  });
  it('adapts legacy support ticket links to the existing role-specific pages', () => {
    expect(resolveNotificationTarget({ type: 'SUPPORT_CASE_UPDATED', metadata: { route: `/support/${ticketId}` } }, 'STUDENT'))
      .toBe(`/dashboard/support?ticketId=${ticketId}`);
    expect(resolveNotificationTarget({ type: 'SUPPORT_CASE_UPDATED', metadata: { route: `/admin/support/${ticketId}` } }, 'ADMIN'))
      .toBe(`/admin/support?ticketId=${ticketId}`);
  });

  it('opens a private support ticket in the current Creator or Learner workspace', () => {
    const metadata = { route: `/support/${ticketId}` };
    expect(resolveNotificationTarget({ type: 'SUPPORT_CASE_UPDATED', metadata }, 'CREATOR'))
      .toBe(`/creator/studio/support?ticketId=${ticketId}`);
    expect(resolveNotificationTarget({ type: 'SUPPORT_CASE_UPDATED', metadata }, 'LEARNER'))
      .toBe(`/dashboard/support?ticketId=${ticketId}`);
  });

  it('rejects support links that do not match the ticket route contract', () => {
    expect(resolveNotificationTarget({ type: 'SUPPORT_CASE_UPDATED', metadata: { route: `/support/${ticketId}/replies` } }, 'STUDENT'))
      .toBe('/dashboard');
    expect(resolveNotificationTarget({ type: 'SUPPORT_CASE_UPDATED', metadata: { route: '/admin/support/not-a-ticket' } }, 'ADMIN'))
      .toBe('/admin');
  });

  it('accepts only known same-origin relative metadata routes', () => {
    expect(resolveNotificationTarget({ type: 'SYSTEM', metadata: { route: '/dashboard/orders?tab=history' } }, 'STUDENT'))
      .toBe('/dashboard/orders?tab=history');
    for (const route of ['https://evil.example', '//evil.example/steal', '/unknown/path', '/dashboardevil']) {
      expect(resolveNotificationTarget({ type: 'SYSTEM', metadata: { route } }, 'STUDENT')).toBe('/dashboard');
    }
  });

  it('preserves exact Creator application routes and falls back for unsupported routes', () => {
    expect(resolveNotificationTarget({ type: 'CREATOR_CREDENTIAL', metadata: { route: '/creator/status' } }, 'CREATOR'))
      .toBe('/creator/status');
    expect(resolveNotificationTarget({ type: 'CREATOR_CREDENTIAL', metadata: { route: '/contribute?tab=status' } }, 'CREATOR'))
      .toBe('/contribute?tab=status');
    for (const route of ['/creator', '/creator/profile', '/creator/apply/history']) {
      expect(resolveNotificationTarget({ type: 'CREATOR_CREDENTIAL', metadata: { route } }, 'CREATOR')).toBe('/creator');
    }
  });

  it('does not send non-admin users into admin routes', () => {
    expect(resolveNotificationTarget({ type: 'SYSTEM', metadata: { route: `/admin/support/${ticketId}` } }, 'STUDENT'))
      .toBe('/dashboard');
  });
});

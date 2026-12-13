import { DrainTracker } from '@lms/nestjs-common';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { EmailDeliveryService } from '../../src/notification/email-delivery.service.js';

const mail = vi.hoisted(() => ({
  sendAuthEmail: vi.fn(),
  sendCreatorInvitationEmail: vi.fn(),
  sendEmail: vi.fn(),
  sendAdminNotificationEmail: vi.fn(),
  closeMailTransports: vi.fn(),
  EmailDeliveryError: class EmailDeliveryError extends Error {
    constructor(readonly code = 'EMAIL_DELIVERY_UNCERTAIN') {
      super(code);
      this.name = 'EmailDeliveryError';
    }
  },
}));
vi.mock('../../src/notification/resend.adapter.js', () => mail);

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => { resolve = done; });
  return { promise, resolve };
}

describe('EmailDeliveryService bounded delivery lanes', () => {
  afterEach(() => vi.clearAllMocks());

  it('keeps two critical email slots separate from the one-slot bulk lane', async () => {
    const first = deferred<{ simulated: boolean }>();
    const second = deferred<{ simulated: boolean }>();
    mail.sendAuthEmail.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    mail.sendCreatorInvitationEmail.mockResolvedValue({ simulated: false, messageId: 'message-1' });
    mail.sendEmail.mockResolvedValue({ skippedByConfig: true, reason: 'MOCKED' });
    const service = new EmailDeliveryService(new DrainTracker());
    const criticalA = service.sendAuthEmail({ to: 'a@example.com', idempotencyKey: 'critical-a', subject: '', text: '', html: '' });
    const criticalB = service.sendAuthEmail({ to: 'b@example.com', idempotencyKey: 'critical-b', subject: '', text: '', html: '' });

    await expect(service.sendAuthEmail({ to: 'c@example.com', idempotencyKey: 'critical-c', subject: '', text: '', html: '' }))
      .rejects.toThrow('AUTH_EMAIL_UNAVAILABLE');
    await expect(service.sendNotificationEmail('bulk@example.com', 'subject', '<p>body</p>'))
      .resolves.toEqual({ skippedByConfig: true, reason: 'MOCKED' });
    expect(mail.sendAuthEmail).toHaveBeenCalledTimes(2);
    expect(mail.sendEmail).toHaveBeenCalledOnce();

    first.resolve({ simulated: true });
    second.resolve({ simulated: true });
    await Promise.all([criticalA, criticalB]);
  });

  it('rejects saturated bulk work as retryable while the critical lane remains available', async () => {
    const bulk = deferred<{ skippedByConfig: true; reason: 'MOCKED' }>();
    mail.sendEmail.mockReturnValueOnce(bulk.promise);
    mail.sendAuthEmail.mockResolvedValue({ simulated: true });
    const service = new EmailDeliveryService(new DrainTracker());
    const activeBulk = service.sendNotificationEmail('bulk@example.com', 'subject', '<p>body</p>');

    await expect(service.sendNotificationEmail('bulk-2@example.com', 'subject', '<p>body</p>'))
      .rejects.toMatchObject({ name: 'EmailDeliveryError', code: 'EMAIL_DELIVERY_RETRYABLE' });
    await expect(service.sendAuthEmail({ to: 'critical@example.com', idempotencyKey: 'critical', subject: '', text: '', html: '' }))
      .resolves.toMatchObject({ simulated: true });
    expect(mail.sendEmail).toHaveBeenCalledOnce();
    expect(mail.sendAuthEmail).toHaveBeenCalledOnce();

    bulk.resolve({ skippedByConfig: true, reason: 'MOCKED' });
    await activeBulk;
  });

  it('routes admin notification email through bulk lane and returns DEV_SINK receipt', async () => {
    mail.sendAdminNotificationEmail.mockResolvedValueOnce({
      deliveryMode: 'DEV_SINK',
      sinkRecordedAt: '2026-12-05T00:00:00.000Z',
      simulated: true,
    });
    const service = new EmailDeliveryService(new DrainTracker());

    const receipt = await service.sendAdminNotificationEmail(
      'learner@example.com',
      'Subject',
      '<p>Body</p>',
      'admin-direct:1:email',
    );

    expect(receipt).toEqual({
      deliveryMode: 'DEV_SINK',
      sinkRecordedAt: '2026-12-05T00:00:00.000Z',
      simulated: true,
    });
    expect(mail.sendAdminNotificationEmail).toHaveBeenCalledWith(
      'learner@example.com',
      'Subject',
      '<p>Body</p>',
      'admin-direct:1:email',
    );
  });
});

import { Injectable } from '@nestjs/common';
import { DrainTracker } from '@lms/nestjs-common';
import { ConcurrencyGate } from '../lib/concurrency-gate.js';
import { closeMailTransports, EmailDeliveryError, sendAuthEmail, sendCreatorInvitationEmail, sendEmail, type AuthEmailContent } from './smtp.adapter.js';

const CRITICAL_SMTP_CONCURRENCY = 2;
const BULK_SMTP_CONCURRENCY = 1;

@Injectable()
export class EmailDeliveryService {
  private readonly criticalDelivery = new ConcurrencyGate(CRITICAL_SMTP_CONCURRENCY);
  private readonly bulkDelivery = new ConcurrencyGate(BULK_SMTP_CONCURRENCY);

  constructor(private readonly drain: DrainTracker) {}

  sendNotificationEmail(to: string, subject: string, html: string): Promise<void> {
    return this.drain.track(this.runWithSlot(this.bulkDelivery, () => sendEmail(to, subject, html),
      () => new EmailDeliveryError('EMAIL_DELIVERY_RETRYABLE')));
  }

  sendAuthEmail(input: AuthEmailContent & { to: string; idempotencyKey: string }): Promise<{ simulated: boolean; messageId?: string }> {
    return this.drain.track(this.runWithSlot(this.criticalDelivery, () => sendAuthEmail(input),
      () => new Error('AUTH_EMAIL_UNAVAILABLE')));
  }

  sendCreatorInvitationEmail(input: AuthEmailContent & { to: string; idempotencyKey: string }): Promise<{ simulated: false; messageId: string }> {
    return this.drain.track(this.runWithSlot(this.criticalDelivery, () => sendCreatorInvitationEmail(input),
      () => new Error('AUTH_EMAIL_UNAVAILABLE')));
  }

  close(): void {
    closeMailTransports();
  }

  private async runWithSlot<T>(gate: ConcurrencyGate, send: () => Promise<T>, onBusy: () => Error): Promise<T> {
    const release = gate.tryAcquire();
    if (!release) throw onBusy();
    try {
      return await send();
    } finally {
      release();
    }
  }
}

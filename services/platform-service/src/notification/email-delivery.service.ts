import { Injectable } from '@nestjs/common';
import { DrainTracker } from '@lms/nestjs-common';
import { ConcurrencyGate } from '../lib/concurrency-gate.js';
import {
  EmailDeliveryError,
  sendAdminNotificationEmail,
  sendAuthEmail,
  sendCreatorInvitationEmail,
  sendEmail,
  type AdminEmailDeliveryReceipt,
  type AuthEmailContent,
  type NotificationEmailDeliveryResult,
} from './resend.adapter.js';

const CRITICAL_EMAIL_CONCURRENCY = 2;
const BULK_EMAIL_CONCURRENCY = 1;

@Injectable()
export class EmailDeliveryService {
  private readonly criticalDelivery = new ConcurrencyGate(CRITICAL_EMAIL_CONCURRENCY);
  private readonly bulkDelivery = new ConcurrencyGate(BULK_EMAIL_CONCURRENCY);

  constructor(private readonly drain: DrainTracker) {}

  sendNotificationEmail(to: string, subject: string, html: string, idempotencyKey?: string): Promise<NotificationEmailDeliveryResult> {
    return this.drain.track(this.runWithSlot(this.bulkDelivery, () => sendEmail(to, subject, html, idempotencyKey),
      () => new EmailDeliveryError('EMAIL_DELIVERY_RETRYABLE')));
  }

  sendAdminNotificationEmail(to: string, subject: string, html: string, idempotencyKey?: string): Promise<AdminEmailDeliveryReceipt> {
    return this.drain.track(this.runWithSlot(this.bulkDelivery, () => sendAdminNotificationEmail(to, subject, html, idempotencyKey),
      () => new EmailDeliveryError('EMAIL_DELIVERY_RETRYABLE')));
  }

  sendAuthEmail(input: AuthEmailContent & { to: string; idempotencyKey: string }): Promise<{ simulated: boolean; messageId?: string }> {
    return this.drain.track(this.runWithSlot(this.criticalDelivery, () => sendAuthEmail(input),
      () => new Error('AUTH_EMAIL_UNAVAILABLE')));
  }

  sendCreatorInvitationEmail(input: AuthEmailContent & { to: string; idempotencyKey: string }): Promise<{ simulated: boolean; messageId?: string }> {
    return this.drain.track(this.runWithSlot(this.criticalDelivery, () => sendCreatorInvitationEmail(input),
      () => new Error('AUTH_EMAIL_UNAVAILABLE')));
  }

  close(): void {}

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

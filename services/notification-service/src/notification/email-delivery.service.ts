import { Injectable } from '@nestjs/common';
import { DrainTracker } from '@lms/nestjs-common';
import { closeMailTransports, sendAuthEmail, sendCreatorInvitationEmail, sendEmail, type AuthEmailContent } from './smtp.adapter.js';

@Injectable()
export class EmailDeliveryService {
  constructor(private readonly drain: DrainTracker) {}

  sendNotificationEmail(to: string, subject: string, html: string): Promise<void> {
    return this.drain.track(sendEmail(to, subject, html));
  }

  sendAuthEmail(input: AuthEmailContent & { to: string; idempotencyKey: string }): Promise<{ simulated: boolean; messageId?: string }> {
    return this.drain.track(sendAuthEmail(input));
  }

  sendCreatorInvitationEmail(input: AuthEmailContent & { to: string; idempotencyKey: string }): Promise<{ simulated: false; messageId: string }> {
    return this.drain.track(sendCreatorInvitationEmail(input));
  }

  close(): void {
    closeMailTransports();
  }
}

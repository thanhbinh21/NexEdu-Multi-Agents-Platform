import { Injectable } from '@nestjs/common';
import { closeMailTransports, sendAuthEmail, sendEmail, type AuthEmailContent } from './smtp.adapter.js';

@Injectable()
export class EmailDeliveryService {
  sendNotificationEmail(to: string, subject: string, html: string): Promise<void> {
    return sendEmail(to, subject, html);
  }

  sendAuthEmail(input: AuthEmailContent & { to: string; idempotencyKey: string }): Promise<{ simulated: boolean; messageId?: string }> {
    return sendAuthEmail(input);
  }

  close(): void {
    closeMailTransports();
  }
}

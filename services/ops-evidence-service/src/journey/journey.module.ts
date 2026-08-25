import { Module } from '@nestjs/common';
import { PaymentEnrollmentProjectionUpdater } from './payment-enrollment-projection-updater.js';
import { CompletionCertificateProjectionUpdater } from './completion-certificate-projection-updater.js';
import { JourneyProjectionService } from './journey-projection.service.js';

@Module({
  providers: [JourneyProjectionService, PaymentEnrollmentProjectionUpdater, CompletionCertificateProjectionUpdater],
  exports: [JourneyProjectionService, PaymentEnrollmentProjectionUpdater, CompletionCertificateProjectionUpdater],
})
export class JourneyModule {}

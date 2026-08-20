import { Injectable } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/index.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { PaymentEnrollmentProjection } from './payment-enrollment-projection.js';
import type { CompletionCertificateProjection } from './completion-certificate-projection.js';

@Injectable()
export class JourneyProjectionService {
  constructor(private readonly prisma: PrismaService) {}

  async upsertPaymentEnrollment(
    projection: PaymentEnrollmentProjection,
    correlationId: string | null,
  ): Promise<{ id: string; quality: string; checksum: string }> {
    if (!projection.orderId) throw new Error('A journey projection requires an order id');

    const data = {
      correlationId,
      checksum: projection.checksum,
      quality: projection.quality,
      latestOccurredAt: projection.latestOccurredAt ? new Date(projection.latestOccurredAt) : null,
      freshUntil: projection.freshUntil ? new Date(projection.freshUntil) : null,
      projection: {
        payment: projection.payment,
        enrollment: projection.enrollment,
      } as Prisma.InputJsonValue,
    };
    return this.prisma.journeyProjection.upsert({
      where: { journeyType_businessKey: { journeyType: 'PAYMENT_ENROLLMENT', businessKey: projection.orderId } },
      create: { journeyType: 'PAYMENT_ENROLLMENT', businessKey: projection.orderId, ...data },
      update: data,
      select: { id: true, quality: true, checksum: true },
    });
  }

  async upsertCompletionCertificate(
    projection: CompletionCertificateProjection,
    correlationId: string | null,
  ): Promise<{ id: string; quality: string; checksum: string }> {
    if (!projection.enrollmentId) throw new Error('A journey projection requires an enrollment id');

    const data = {
      correlationId,
      checksum: projection.checksum,
      quality: projection.quality,
      latestOccurredAt: projection.latestOccurredAt ? new Date(projection.latestOccurredAt) : null,
      freshUntil: projection.freshUntil ? new Date(projection.freshUntil) : null,
      projection: {
        completion: projection.completion,
        certificate: projection.certificate,
      } as Prisma.InputJsonValue,
    };
    return this.prisma.journeyProjection.upsert({
      where: { journeyType_businessKey: { journeyType: 'COMPLETION_CERTIFICATE', businessKey: projection.enrollmentId } },
      create: { journeyType: 'COMPLETION_CERTIFICATE', businessKey: projection.enrollmentId, ...data },
      update: data,
      select: { id: true, quality: true, checksum: true },
    });
  }
}

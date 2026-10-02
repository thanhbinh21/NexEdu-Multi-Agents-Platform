import { internalHeaders } from '@lms/nestjs-common';

const PAYMENT_SERVICE_URL = (process.env.PAYMENT_SERVICE_URL || 'http://localhost:3003').replace(/\/$/, '');

export type PaymentEntitlementEvidence = {
  orderId: string;
  userId: string;
  courseId: string;
  courseVersionId: string;
  amount: string;
  currency: string;
  status: 'COMPLETED';
  paidAt: string | null;
  providerTransactionId: string | null;
  authoritative: true;
  evidenceHash: string;
};

export async function getPaymentEntitlementEvidence(input: {
  orderId: string;
  userId: string;
  courseId: string;
  courseVersionId: string;
  traceId: string;
}): Promise<{ ok: true; data: PaymentEntitlementEvidence } | { ok: false; status: number; message: string }> {
  try {
    const params = new URLSearchParams({ userId: input.userId, courseId: input.courseId, courseVersionId: input.courseVersionId });
    const response = await fetch(`${PAYMENT_SERVICE_URL}/internal/orders/${encodeURIComponent(input.orderId)}/entitlement-evidence?${params.toString()}`, {
      headers: { ...internalHeaders('learning-service', input.traceId) },
      signal: AbortSignal.timeout(8000),
    });
    const body = await response.json().catch(() => null) as { data?: PaymentEntitlementEvidence; message?: string } | null;
    if (!response.ok || !body?.data) return { ok: false, status: response.status || 503, message: body?.message || 'Payment evidence unavailable' };
    return { ok: true, data: body.data };
  } catch {
    return { ok: false, status: 503, message: 'Payment evidence unavailable' };
  }
}

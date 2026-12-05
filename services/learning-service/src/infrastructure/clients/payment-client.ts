import { fetchWithTimeout } from './http.js';
import { internalHeaders } from '@lms/nestjs-common';

const PAYMENT_SERVICE_URL = (process.env.PAYMENT_SERVICE_URL || 'http://localhost:3003').replace(/\/$/, '');

export type PaymentCreatorPathOrderProof = {
  orderId: string; userId: string; creatorPathId: string; status: 'COMPLETED'; authoritative: true;
};

export async function getPaymentCreatorPathOrderProof(input: {
  orderId: string; userId: string; creatorPathId: string; traceId: string;
}): Promise<{ ok: true; data: PaymentCreatorPathOrderProof } | { ok: false; status: number }> {
  try {
    const params = new URLSearchParams({ userId: input.userId, creatorPathId: input.creatorPathId });
    const response = await fetchWithTimeout(`${PAYMENT_SERVICE_URL}/internal/orders/${encodeURIComponent(input.orderId)}/creator-path-entitlement?${params}`, {
      headers: internalHeaders('learning-service', input.traceId),
    });
    if (!response.ok) return { ok: false, status: response.status };
    const body = await response.json() as { success?: boolean; data?: PaymentCreatorPathOrderProof };
    const data = body.data;
    if (body.success !== true || !data || data.orderId !== input.orderId || data.userId !== input.userId
      || data.creatorPathId !== input.creatorPathId || data.status !== 'COMPLETED' || data.authoritative !== true) return { ok: false, status: 503 };
    return { ok: true, data };
  } catch { return { ok: false, status: 503 }; }
}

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

export async function getPaymentCreatorPathOrderTitle(input: {
  orderId: string;
  userId: string;
  creatorPathId: string;
  traceId: string;
}): Promise<string | null> {
  try {
    const params = new URLSearchParams({ userId: input.userId, creatorPathId: input.creatorPathId });
    const response = await fetchWithTimeout(`${PAYMENT_SERVICE_URL}/internal/orders/${encodeURIComponent(input.orderId)}/creator-path-title?${params.toString()}`, {
      headers: { ...internalHeaders('learning-service', input.traceId) },
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) return null;
    const body: unknown = await response.json().catch(() => null);
    if (!body || typeof body !== 'object' || Array.isArray(body) || !('data' in body)) return null;
    const data = body.data;
    if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
    const title = 'title' in data ? data.title : null;
    return typeof title === 'string' && title.trim() ? title.trim().slice(0, 300) : null;
  } catch {
    return null;
  }
}

export async function getPaymentEntitlementEvidence(input: {
  orderId: string;
  userId: string;
  courseId: string;
  courseVersionId: string;
  traceId: string;
}): Promise<{ ok: true; data: PaymentEntitlementEvidence } | { ok: false; status: number; message: string }> {
  try {
    const params = new URLSearchParams({ userId: input.userId, courseId: input.courseId, courseVersionId: input.courseVersionId });
    const response = await fetchWithTimeout(`${PAYMENT_SERVICE_URL}/internal/orders/${encodeURIComponent(input.orderId)}/entitlement-evidence?${params.toString()}`, {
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

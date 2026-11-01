'use server';

import { callApi } from '@/lib/server/api-client';
import type { CreatorPathPurchaseQuoteDto } from '@lms/types';

// ─── Types ───────────────────────────────────────────────────────────────────

export type OrderStatus = 'PENDING' | 'COMPLETED' | 'FAILED' | 'EXPIRED' | 'REFUNDED';

export interface OrderDto {
  id: string;
  userId: string;
  courseId: string | null;
  courseTitle?: string | null;
  productType?: 'COURSE' | 'CREATOR_PATH';
  creatorPathId?: string | null;
  creatorPathSlug?: string | null;
  productTitle?: string | null;
  lines?: Array<{
    lineId: string;
    contentId: string;
    courseVersionId: string;
    contentTitle: string;
    contentSlug: string | null;
    unitPrice: number;
    chargedAmount: number;
    accessAtQuote: 'NEW' | 'ALREADY_OWNED';
  }>;
  amount: number;
  currency: string;
  status: OrderStatus;
  paymentMethod: 'sepay' | 'vnpay';
  paymentCode: string;
  paymentQrUrl?: string | null;
  checkoutEnabled?: boolean;
  expiresAt: string | null;
  createdAt: string;
  updatedAt: string;
  paidAt?: string | null;
}

export interface PaymentInfo {
  provider: 'sepay';
  paymentCode: string;
  qrCodeUrl: string;
  accountNumber: string;
  accountName: string;
  bankName: string;
  amount: number;
  currency: string;
  expiresAt: string;
}

export interface CreateOrderResult {
  orderId: string;
  paymentInfo: PaymentInfo;
  amount: number;
  currency: string;
  productType?: 'COURSE' | 'CREATOR_PATH';
  creatorPathId?: string | null;
}

export interface ContinuePaymentResult {
  action: 'PAY' | 'LEARN';
  orderId: string;
  courseId: string | null;
  productType?: 'COURSE' | 'CREATOR_PATH';
  creatorPathId?: string | null;
  paymentInfo: PaymentInfo | null;
  amount: number;
  currency: string;
}

// ─── Actions ─────────────────────────────────────────────────────────────────

/** Tao order va nhan QR/payment information; webhook la nguon xac nhan duy nhat. */
export async function createOrderAction(courseId: string) {
  return callApi<CreateOrderResult>(
    `/payment/api/orders`,
    {
      method: 'POST',
      body: JSON.stringify({ courseId }),
    },
    true,
  );
}

export async function getCreatorPathQuoteAction(pathId: string) {
  return callApi<CreatorPathPurchaseQuoteDto>(`/payment/api/creator-paths/${encodeURIComponent(pathId)}/quote`, { method: 'GET' }, true);
}

export async function createCreatorPathOrderAction(pathId: string, quoteId: string) {
  return callApi<CreateOrderResult>(`/payment/api/creator-paths/${encodeURIComponent(pathId)}/orders`, {
    method: 'POST',
    body: JSON.stringify({ quoteId }),
  }, true);
}

/** Xem chi tiet mot order. */
export async function getOrderAction(orderId: string) {
  return callApi<OrderDto>(`/payment/api/orders/${orderId}`, { method: 'GET' }, true);
}

/** Tiep tuc thanh toan voi SePay QR con han hoac order moi neu QR cu da het han. */
export async function continuePaymentAction(orderId: string) {
  return callApi<ContinuePaymentResult>(
    `/payment/api/orders/${orderId}/continue`,
    { method: 'POST', body: JSON.stringify({}) },
    true,
  );
}

/** Lich su order cua user hien tai. */
export async function getMyOrdersAction(expectedUserId?: string) {
  return callApi<OrderDto[]>(`/payment/api/orders/my`, { method: 'GET' }, true, undefined, expectedUserId);
}

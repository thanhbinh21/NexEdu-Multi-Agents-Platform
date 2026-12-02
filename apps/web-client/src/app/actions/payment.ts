'use server';

import { callApi, type ApiResponse } from '@/lib/server/api-client';
import { refreshAuthSession } from '@/lib/auth/server-session';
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
  environment: 'test' | 'live';
  paymentCode: string;
  qrCodeUrl: string | null;
  accountNumber: string | null;
  accountName: string | null;
  bankName: string | null;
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

function safePaymentActionResponse<T>(
  response: ApiResponse<T>,
  fallback: string,
  overrides: { notFound?: string; conflict?: string } = {},
): ApiResponse<T> {
  if (response.success) return response;
  const message = response.code === 401
    ? 'Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại rồi thử tiếp.'
    : response.code === 403
      ? 'Bạn không có quyền thực hiện thao tác thanh toán này.'
      : response.code === 404
        ? overrides.notFound ?? 'Không tìm thấy đơn hàng. Hãy tải lại trang để kiểm tra.'
        : response.code === 409
          ? overrides.conflict ?? 'Trạng thái đơn hàng vừa thay đổi. Hãy kiểm tra lại trước khi tiếp tục.'
          : response.code === 503
            ? 'Thanh toán tạm thời chưa khả dụng. Hãy thử lại sau.'
            : fallback;
  return { ...response, message, data: null };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isCreatorPathQuoteContent(value: unknown): value is CreatorPathPurchaseQuoteDto['contents'][number] {
  if (!isRecord(value)) return false;
  return typeof value.contentId === 'string'
    && typeof value.courseVersionId === 'string'
    && typeof value.title === 'string'
    && (value.slug === null || typeof value.slug === 'string')
    && typeof value.unitPriceVnd === 'number'
    && Number.isFinite(value.unitPriceVnd)
    && typeof value.chargedAmountVnd === 'number'
    && Number.isFinite(value.chargedAmountVnd)
    && (value.accessAtQuote === 'NEW' || value.accessAtQuote === 'ALREADY_OWNED');
}

function isCreatorPathPurchaseQuote(value: unknown): value is CreatorPathPurchaseQuoteDto {
  if (!isRecord(value)) return false;
  return (value.quoteId === null || typeof value.quoteId === 'string')
    && typeof value.pathId === 'string'
    && typeof value.slug === 'string'
    && typeof value.pathRevision === 'number'
    && Number.isInteger(value.pathRevision)
    && typeof value.pathFingerprint === 'string'
    && typeof value.creatorId === 'string'
    && typeof value.title === 'string'
    && typeof value.amount === 'number'
    && Number.isFinite(value.amount)
    && typeof value.currency === 'string'
    && (value.expiresAt === null || typeof value.expiresAt === 'string')
    && typeof value.requiresRegistration === 'boolean'
    && Array.isArray(value.contents)
    && value.contents.every(isCreatorPathQuoteContent);
}

function getRefreshedCreatorPathQuote(data: unknown, pathId: string): { quote: CreatorPathPurchaseQuoteDto } | null {
  if (!isRecord(data) || !isCreatorPathPurchaseQuote(data.quote) || data.quote.pathId !== pathId) return null;
  const quote = data.quote;
  return {
    quote: {
      quoteId: quote.quoteId,
      pathId: quote.pathId,
      slug: quote.slug,
      pathRevision: quote.pathRevision,
      pathFingerprint: quote.pathFingerprint,
      creatorId: quote.creatorId,
      title: quote.title,
      amount: quote.amount,
      currency: quote.currency,
      expiresAt: quote.expiresAt,
      requiresRegistration: quote.requiresRegistration,
      contents: quote.contents.map((content) => ({
        contentId: content.contentId,
        courseVersionId: content.courseVersionId,
        title: content.title,
        slug: content.slug,
        unitPriceVnd: content.unitPriceVnd,
        chargedAmountVnd: content.chargedAmountVnd,
        accessAtQuote: content.accessAtQuote,
      })),
    },
  };
}

export async function getCreatorPathQuoteAction(pathId: string) {
  return safePaymentActionResponse(
    await callApi<CreatorPathPurchaseQuoteDto>(
      `/payment/api/creator-paths/${encodeURIComponent(pathId)}/quote`,
      { method: 'GET' },
      true,
    ),
    'Chưa tải được báo giá lộ trình. Hãy thử lại.',
    {
      notFound: 'Không tìm thấy lộ trình hoặc báo giá. Hãy tải lại trang để kiểm tra.',
      conflict: 'Báo giá lộ trình vừa thay đổi. Hãy tải lại báo giá trước khi tiếp tục.',
    },
  );
}

export async function createCreatorPathOrderAction(pathId: string, quoteId: string): Promise<ApiResponse<CreateOrderResult>> {
  const response = await callApi<CreateOrderResult>(
    `/payment/api/creator-paths/${encodeURIComponent(pathId)}/orders`,
    {
      method: 'POST',
      body: JSON.stringify({ quoteId }),
    },
    true,
  );
  const safeResponse = safePaymentActionResponse(
    response,
    'Không thể tạo đơn lộ trình. Hãy lấy báo giá mới.',
    {
      notFound: 'Không tìm thấy báo giá lộ trình. Hãy tải lại báo giá trước khi tiếp tục.',
      conflict: 'Báo giá lộ trình vừa thay đổi. Hãy xem lại báo giá mới trước khi tiếp tục.',
    },
  );

  if (!response.success && response.code === 409) {
    const refreshedQuote = getRefreshedCreatorPathQuote(response.data, pathId);
    if (refreshedQuote) return { ...safeResponse, data: refreshedQuote as unknown as CreateOrderResult };
  }
  return safeResponse;
}

/** Xem chi tiet mot order. */
export async function getOrderAction(orderId: string) {
  const path = `/payment/api/orders/${encodeURIComponent(orderId)}`;
  let result = await callApi<OrderDto>(path, { method: 'GET' }, true);
  if (result.code === 401 && await refreshAuthSession()) {
    result = await callApi<OrderDto>(path, { method: 'GET' }, true);
  }
  return safePaymentActionResponse(
    result,
    'Chưa kiểm tra được trạng thái đơn hàng. Hãy thử lại.',
  );
}

/** Tiep tuc thanh toan voi SePay QR con han hoac order moi neu QR cu da het han. */
export async function continuePaymentAction(orderId: string) {
  return safePaymentActionResponse(await callApi<ContinuePaymentResult>(
    `/payment/api/orders/${orderId}/continue`,
    { method: 'POST', body: JSON.stringify({}) },
    true,
  ), 'Chưa thể tiếp tục thanh toán. Hãy kiểm tra lại đơn hàng.');
}

/** Lich su order cua user hien tai. */
export async function getMyOrdersAction(expectedUserId?: string) {
  return callApi<OrderDto[]>(`/payment/api/orders/my`, { method: 'GET' }, true, undefined, expectedUserId);
}

export interface AdminCategoryDto {
  id: string;
  name: string;
  slug: string;
  order: number;
  createdAt?: string;
  courseCount?: number;
}

export interface AdminPayoutDto {
  id: string;
  instructorId: string;
  instructorName?: string | null;
  instructorEmail?: string | null;
  amount: number;
  bankAccountMasked: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'PAID';
  adminNote?: string | null;
  processedAt?: string | null;
  createdAt: string;
  updatedAt?: string;
}

export interface AdminAuditLogDto {
  id: string;
  actorId: string;
  actorName?: string | null;
  actorEmail?: string | null;
  actorRole: string;
  action: string;
  resourceType?: string | null;
  resourceId?: string | null;
  targetLabel?: string | null;
  payload?: unknown;
  traceId?: string | null;
  createdAt: string;
}

export interface AdminRevenueAnalyticsDto {
  from: string;
  to: string;
  grossRevenue: number;
  platformFeeRevenue: number;
  instructorNetRevenue: number;
  totalCompletedOrders: number;
  topCourses: Array<{ courseId: string; grossRevenue: number; completedOrders: number }>;
  topInstructors: Array<{ instructorId: string; grossRevenue: number; completedOrders: number }>;
}

export interface AdminNotificationHistoryDto {
  id: string;
  userId: string;
  type: string;
  channel: string;
  status: string;
  title: string;
  body: string;
  eventId?: string | null;
  traceId?: string | null;
  createdAt: string;
}

export interface AdminSystemConfigDto {
  id: string;
  key: string;
  value: unknown;
  description?: string | null;
  updatedBy?: string | null;
  updatedAt: string;
}


export interface AdminOrderDto {
  id: string;
  userId: string;
  courseId: string;
  courseTitle: string | null;
  instructorId?: string;
  amount: number;
  currency: string;
  status: 'PENDING' | 'COMPLETED' | 'FAILED' | 'EXPIRED' | 'REFUNDED';
  paymentMethod: string;
  vnpTxnRef: string;
  vnpPayUrl: string | null;
  paidAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface OrderEventItemDto {
  id: string;
  version: number;
  type: string;
  occurredAt: string;
  createdAt: string;
  payload: unknown;
  metadata: unknown;
}

export interface OrderEventHistoryDto {
  orderId: string;
  currentState: {
    status: 'PENDING' | 'COMPLETED' | 'FAILED' | 'EXPIRED' | 'REFUNDED';
    version: number;
    amount: number;
    currency: string;
    userId: string;
    courseId: string;
    instructorId: string;
    paidAt: string | null;
    expiresAt: string | null;
    vnpTxnRef: string;
    vnpTransactionNo: string | null;
    vnpResponseCode: string | null;
  };
  totalEvents: number;
  events: OrderEventItemDto[];
}

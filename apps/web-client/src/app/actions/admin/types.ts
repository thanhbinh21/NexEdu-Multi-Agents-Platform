export interface PaginationDto {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface AdminCourseDto {
  id: string;
  title: string;
  status: string;
  price: number | null;
  createdAt: string;
  category?: string | { name?: string | null } | null;
  categoryName?: string | null;
  enrollmentCount?: number;
  _count?: { enrollments?: number };
}

export interface AdminReviewDto {
  id: string;
  rating: number;
  comment?: string | null;
  isFlagged: boolean;
  moderationStatus?: 'VISIBLE' | 'HIDDEN' | string;
  moderationReason?: string | null;
  moderationVersion?: number;
  createdAt: string;
  course?: { title?: string | null } | null;
  courseTitle?: string | null;
  user?: { name?: string | null } | null;
  userName?: string | null;
}

export interface AdminUserDto {
  id: string;
  email: string;
  username?: string | null;
  fullName?: string | null;
  name?: string | null;
  role: string;
  status: string;
  createdAt: string;
}

export interface AdminUserStatsDto {
  totalUsers: number;
  activeUsers: number;
  studentCount: number;
  instructorCount: number;
  adminCount: number;
  usersByRole: Record<string, number>;
  usersByStatus: Record<string, number>;
  newUsersThisMonth: number;
}

export interface AdminCourseStatsDto {
  totalCourses: number;
  publishedCourses: number;
  draftCourses: number;
  archivedCourses: number;
  coursesByStatus: Record<string, number>;
  totalEnrollments: number;
  /** Synced enrollment signals grouped by the course's current status. */
  enrollmentsByCourseStatus?: Record<string, number>;
  totalReviews: number;
  flaggedReviews: number;
}

export interface AdminFailedEventDto {
  id: string;
  topic: string;
  consumerId: string;
  eventId: string;
  traceId: string | null;
  status: string;
  retryCount: number;
  errorCode: string;
  createdAt: string;
}

export interface AdminFailedEventStatsDto {
  pendingCount: number;
  byStatus?: Record<string, number>;
  byTopic?: Record<string, number>;
}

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
  simulation?: true;
  adminNote?: string | null;
  processedAt?: string | null;
  settledAt?: string | null;
  transferStartedAt?: string | null;
  attemptCount?: number;
  lastAttemptId?: string | null;
  lastAttemptStatus?: string | null;
  lastAttemptNumber?: number | null;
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
  interval: 'hour' | 'day' | 'month';
  timeZone: 'Asia/Ho_Chi_Minh';
  grossRevenue: number;
  platformFeeRevenue: number;
  instructorNetRevenue: number;
  creatorAccruedRevenue: number;
  totalCompletedOrders: number;
  dateBasis: { grossRevenue: string; earningRevenue: string };
  formulas: {
    grossRevenue: string;
    platformFeeRevenue: string;
    instructorNetRevenue: string;
    creatorAccruedRevenue: string;
  };
  series: Array<{
    bucketKey: string;
    grossRevenue: number;
    platformFeeRevenue: number;
    creatorAccruedRevenue: number;
    completedOrders: number;
  }>;
  topCourses: Array<{ courseId: string; courseTitle?: string; grossRevenue: number; completedOrders: number }>;
  topInstructors: Array<{ instructorId: string; instructorName?: string; grossRevenue: number; completedOrders: number }>;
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
  sourceService?: string | null;
  sourceResourceType?: string | null;
  lastError?: string | null;
  metadata?: Record<string, unknown> | null;
  readAt?: string | null;
  sentAt?: string | null;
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
  productType: 'COURSE' | 'CREATOR_PATH';
  productTitle: string | null;
  courseId: string | null;
  courseTitle: string | null;
  creatorPathId: string | null;
  instructorId?: string;
  amount: number;
  currency: string;
  status: 'PENDING' | 'COMPLETED' | 'FAILED' | 'EXPIRED' | 'REFUNDED';
  paymentMethod: string;
  paymentCode: string;
  paymentQrUrl: string | null;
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
    paymentCode: string;
    providerTransactionId: string | null;
    providerResponseCode: string | null;
  };
  totalEvents: number;
  events: OrderEventItemDto[];
}

export type TechnicalMonitoringMode = 'development' | 'disabled' | 'observability' | 'unknown';
export type TechnicalMonitoringStatus = 'DISABLED' | 'OPERATIONAL' | 'DEGRADED' | 'UNKNOWN';

export interface AdminTechnicalMonitoringDto {
  mode: TechnicalMonitoringMode;
  status: TechnicalMonitoringStatus;
  statusLabel: string;
  summary: string;
  requestsPerMinute: number | null;
  p95LatencyMs: number | null;
  errorRatePct: number | null;
  activeServices: number | null;
  freshnessAt: string | null;
  staleSeconds: number | null;
  grafanaHref: string | null;
  grafanaReachable: boolean | null;
  prometheusReachable: boolean | null;
  checkedAt: string;
}

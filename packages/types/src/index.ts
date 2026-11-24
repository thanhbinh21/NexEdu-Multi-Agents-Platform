// Chuan response API thong nhat toan he thong
export interface ApiResponse<T = unknown> {
  success: boolean;
  code: number;
  message: string;
  data: T | null;
  trace_id: string;
}

/** Canonical public account roles. Legacy role names are adapter-only values. */
export type AccountRole = 'LEARNER' | 'CREATOR' | 'ADMIN';

export function createSuccessResponse<T>(data: T, message = 'OK', traceId = '', code = 200): ApiResponse<T> {
  return { success: true, code, message, data, trace_id: traceId };
}

export function createErrorResponse(message: string, code = 500, traceId = ''): ApiResponse<null> {
  return { success: false, code, message, data: null, trace_id: traceId };
}

// Thong tin user tu JWT (Gateway inject vao header)
export interface UserContext {
  userId: string;
  email: string;
  role: 'student' | 'learner' | 'creator' | 'admin';
}

// Headers tu Kong Gateway
export interface GatewayHeaders {
  'x-user-id': string;
  'x-user-role': string;
  'x-trace-id': string;
}

// Base event cho Kafka (envelope co field chuan)
export interface KafkaEvent<T = unknown> {
  event_id: string;
  event_type: string;
  timestamp: string;
  data: T;
  trace_id: string;
}

export type OrderStatus = 'PENDING' | 'COMPLETED' | 'FAILED' | 'EXPIRED' | 'REFUNDED';

export interface OrderDto {
  id: string;
  userId: string;
  courseId: string | null;
  courseVersionId?: string | null;
  courseTitle?: string | null;
  productType?: 'COURSE' | 'CREATOR_PATH';
  creatorPathId?: string | null;
  creatorPathSlug?: string | null;
  productTitle?: string | null;
  lines?: OrderLineDto[];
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

export interface OrderLineDto {
  lineId: string;
  contentId: string;
  courseVersionId: string;
  contentTitle: string;
  contentSlug: string | null;
  unitPrice: number;
  chargedAmount: number;
  accessAtQuote: 'NEW' | 'ALREADY_OWNED';
}

export interface CreatorPathPurchaseQuoteDto {
  quoteId: string | null;
  pathId: string;
  slug: string;
  pathRevision: number;
  pathFingerprint: string;
  creatorId: string;
  title: string;
  amount: number;
  currency: string;
  expiresAt: string | null;
  requiresRegistration: boolean;
  contents: Array<{
    contentId: string;
    courseVersionId: string;
    title: string;
    slug: string | null;
    unitPriceVnd: number;
    chargedAmountVnd: number;
    accessAtQuote: 'NEW' | 'ALREADY_OWNED';
  }>;
}

export interface CreateOrderInput {
  courseId: string;
  expectedCourseVersionId?: string;
  expectedPriceVnd?: number;
}

export interface ContinuePaymentInput {
  expectedCourseVersionId?: string;
  expectedPriceVnd?: number;
}

export interface CreateOrderResult {
  orderId: string;
  paymentInfo: PaymentInfo;
  amount: number;
  currency: string;
  courseVersionId?: string | null;
  productType?: 'COURSE' | 'CREATOR_PATH';
  creatorPathId?: string | null;
}

export interface ContinuePaymentResult {
  action: 'PAY' | 'LEARN';
  orderId: string;
  courseId: string | null;
  productType: 'COURSE' | 'CREATOR_PATH';
  creatorPathId: string | null;
  paymentInfo: PaymentInfo | null;
  amount: number;
  currency: string;
}

// Event thanh toan hoan tat (publish boi payment-service)
export interface PaymentCompletedEvent {
  order_id: string;
  user_id: string;
  course_id: string;
  course_version_id: string;
  amount: number;
  currency: string;
  payment_method: 'sepay' | 'vnpay';
  payment_reference: string;
  provider_transaction_id: string;
  paid_at: string;
  instructor_share_ratio?: number;
  platform_fee_ratio?: number;
}

// Event enrollment (publish boi learning-service sau khi tao enrollment)
export interface EnrollmentCreatedEvent {
  user_id: string;
  course_id: string;
  course_version_id: string;
  order_id: string;
  enrolled_at: string;
}

// Data chung cho enrollment (dung cho API response)
export interface EnrollmentData {
  user_id: string;
  course_id: string;
  course_version_id?: string;
  enrolled_at: string;
  order_id: string;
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

export * from './reconciliation.js';
export * from './phase2.js';
export * from './learning-foundation.js';
export * from './foundation-practice.js';
export * from './personal-learning-path.js';
export * from './knowledge-learning.js';
export * from './knowledge-state.js';
export * from './goal-journey.js';
export * from './goal-resource-discovery.js';
export * from './measurement.js';
export * from './retry-lab.js';
export * from './engineering-evaluation.js';
export * from './practice-coach.js';
export * from './creator-contribution.js';


export * from './public-discovery.js';
export * from './return-intent.js';
export * from './google-oauth.js';
export * from './learning-path-catalog.js';
export * from './product-simplification.js';
export * from './knowledge-foundation.js';
export * from './knowledge-foundation-validation.js';
export * from './knowledge-foundation-expansion.js';
export * from './knowledge-resource-mapping.js';
export * from './knowledge-foundation.js';
export * from './roadmap.js';
export * from './personal-roadmap.js';
export * from './career-intelligence.js';
export * from './career-skill-composition.js';
export * from './career-catalog-search.js';
export * from './learning-operator.js';
export * from './creator-resource.js';
export * from './creator-learning-path.js';
export * from './creator-content.js';
export * from './creator-learning.js';
export * from './creator-transcription.js';
export * from './learning-companion.js';
export * from './learning-research.js';
export * from './agent-workspace.js';
export { agentAvailabilityStateSchema, aiPendingActionV1Schema, backupConsentProfileSchema } from './ai-harness.js';
export type { AgentAvailabilityState, AiPendingActionV1, BackupConsentProfile } from './ai-harness.js';
export * from './ai-service.js';
export * from './ai-owner.js';
export * from './ai-agent-job.js';
export * from './ai-background-job.js';
export * from './authentication.js';
export * from './admin-notifications.js';
export * from './learner-activity.js';

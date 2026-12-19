import { z } from 'zod';
import { authUserIdSchema } from './ai-owner.js';
import { aiHarnessProjectionSchema } from './ai-harness.js';
export { aiHarnessObservationSchema, aiHarnessProjectionSchema, aiHarnessReasonSchema } from './ai-harness.js';
export type { AiHarnessObservation, AiHarnessProjection, AiHarnessReason } from './ai-harness.js';

export const AI_REQUEST_MAX_BYTES = 512 * 1024;
const uuid = z.string().uuid();
const hash = z.string().regex(/^[a-f0-9]{64}$/u);
const safeName = z.string().min(1).max(120).regex(/^[a-z0-9][a-z0-9._:-]*$/u);
const safeVersion = z.string().min(1).max(120).regex(/^[a-z0-9][a-z0-9._:-]*(?:@[a-f0-9]{32})?$/u);
const boundedJsonObject = z.record(z.string(), z.unknown()).superRefine((value, context) => {
  try {
    if (new TextEncoder().encode(JSON.stringify(value)).byteLength > AI_REQUEST_MAX_BYTES) {
      context.addIssue({ code: z.ZodIssueCode.custom, message: 'Input exceeds byte limit' });
    }
  } catch {
    context.addIssue({ code: z.ZodIssueCode.custom, message: 'Input must be JSON serializable' });
  }
});

export const aiCapabilitySchema = z.enum([
  'creator-metadata', 'creator-metadata-titles', 'career-intelligence', 'draft-assistance', 'companion-text', 'operator-decision', 'research-text',
]);
export type AiCapability = z.infer<typeof aiCapabilitySchema>;
export const aiCapabilityPurposeSchema = aiCapabilitySchema;
export type AiCapabilityPurpose = AiCapability;

export const agentRoutingRequirementsV1Schema = z.object({
  version: z.literal(1),
  mode: z.enum(['SINGLE_STEP', 'COMPOSED']),
  sourceCount: z.number().int().min(0).max(32),
  requiresSynthesis: z.boolean(),
  unresolvedReferent: z.boolean(),
  reasoning: z.enum(['STANDARD', 'COMPLEX']),
}).strict();
export type AgentRoutingRequirementsV1 = z.infer<typeof agentRoutingRequirementsV1Schema>;

export const agentRoutingQualificationV1Schema = z.object({ version: z.literal(1), runId: uuid }).strict();
export type AgentRoutingQualificationV1 = z.infer<typeof agentRoutingQualificationV1Schema>;

export const agentRoutingDecisionV1Schema = z.object({
  version: z.literal(1),
  group: z.enum(['LIGHTWEIGHT', 'ADVANCED']),
  reason: z.enum(['SINGLE_STEP', 'MULTI_SOURCE', 'COMPOSED', 'ENTITY_RESOLUTION', 'COMPLEX_REASONING']),
  policyVersion: safeVersion,
}).strict();
export type AgentRoutingDecisionV1 = z.infer<typeof agentRoutingDecisionV1Schema>;
export const agentRoutingCapabilitySchema = z.enum(['COMPANION_INITIAL', 'COMPANION_READ', 'OPERATOR']);
export type AgentRoutingCapability = z.infer<typeof agentRoutingCapabilitySchema>;

export const aiActorContextSchema = z.object({
  actorId: authUserIdSchema.optional(),
  actorRole: z.enum(['learner', 'creator', 'admin']).optional(),
  callerService: safeName,
  scopes: z.array(safeName).max(16),
  traceId: z.string().min(1).max(128),
}).strict();
export type AiActorContext = z.infer<typeof aiActorContextSchema>;

export const aiCapabilityRequestSchema = z.object({
  requestId: uuid,
  purpose: aiCapabilityPurposeSchema,
  operation: z.enum(['ANALYSIS', 'ROADMAP_GENERATION']).optional(),
  resource: z.object({
    kind: z.enum(['COURSE', 'CAREER_PROFILE', 'COMPANION_CONVERSATION', 'COMPANION_TURN', 'OPERATOR_TASK', 'DRAFT_PROPOSAL', 'RESEARCH_TASK', 'UNIFIED_RUN']),
    id: z.string().trim().min(1).max(160),
    revision: z.number().int().positive().optional(),
  }).strict().optional(),
  provenance: z.object({
    source: z.enum(['LEARNING_FACADE', 'COURSE_FACADE', 'SYSTEM']),
    actorId: authUserIdSchema.optional(),
    requestId: uuid.optional(),
    taskId: uuid.optional(),
    conversationId: uuid.optional(),
    turnId: uuid.optional(),
    traceId: z.string().regex(/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/u).optional(),
  }).strict(),
  inputHash: hash,
  inputSchema: safeName,
  dataPolicy: z.enum(['GENERAL', 'LOCAL_ONLY', 'OWNER_SCOPED_READ']),
  consent: z.object({ termsVersion: safeVersion, profileVersion: safeVersion, accepted: z.literal(true) }).strict(),
  backupConsent: z.object({ termsVersion: safeVersion, profileVersion: safeVersion, accepted: z.literal(true) }).strict().optional(),
  routingRequirements: agentRoutingRequirementsV1Schema.optional(),
  routingQualificationV1: agentRoutingQualificationV1Schema.optional(),
  input: boundedJsonObject,
  options: z.object({
    maxOutputTokens: z.number().int().min(1).max(12_000),
    preferredModel: z.string().trim().min(1).max(80).optional(),
  }).strict(),
  deadlineAt: z.string().datetime({ offset: true }),
}).strict().superRefine((request, context) => {
  if (request.operation && request.purpose !== 'career-intelligence') {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['operation'], message: 'Career operation requires career-intelligence' });
  }
  if ((request.routingRequirements || request.routingQualificationV1)
    && request.purpose !== 'companion-text' && request.purpose !== 'operator-decision') {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['routingRequirements'], message: 'Routing is Agent-only' });
  }
  if (request.routingQualificationV1 && !request.routingRequirements) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['routingQualificationV1'], message: 'Qualification requires routing requirements' });
  }
});
export type AiCapabilityRequest = z.infer<typeof aiCapabilityRequestSchema>;

export const aiRequestStatusSchema = z.enum(['NOT_SENT', 'PENDING', 'RUNNING', 'SETTLED', 'FAILED', 'UNKNOWN']);
export type AiRequestStatus = z.infer<typeof aiRequestStatusSchema>;
export const aiRequestReasonSchema = z.enum([
  'INVALID_INPUT', 'FORBIDDEN', 'CONSENT_STALE', 'POLICY_DENIED', 'QUOTA_EXCEEDED', 'EXPIRED', 'UNAVAILABLE',
  'SOURCE_UNAVAILABLE', 'NO_MATCHING_SKILL', 'UNSUPPORTED_COVERAGE', 'PROVIDER_RESPONSE_INVALID', 'UNKNOWN_OUTCOME', 'INTEGRITY_FAILURE',
]);
export type AiRequestReason = z.infer<typeof aiRequestReasonSchema>;

export const agentRuntimeErrorReasonSchema = z.enum([
  'STUDY_TOPIC_REQUIRED', 'STUDY_TOPIC_UNSUPPORTED', 'STUDY_TOPIC_NEEDS_MAIN',
  'INVALID_INPUT', 'UNAUTHENTICATED', 'OUTSIDE_SCOPE', 'FORBIDDEN', 'PROVIDER_POLICY_REQUIRED', 'NOT_FOUND',
  'CONFLICT', 'TITLE_CONFLICT', 'STALE_TASK', 'STALE_PROPOSAL', 'REQUEST_MISMATCH', 'CONSENT_STALE', 'NO_CHANGES', 'EXPIRED', 'REPORT_EXPIRED', 'REPORT_NOT_READY', 'BUSY',
  'QUOTA_EXCEEDED', 'PROVIDER_RATE_LIMITED', 'LOCAL_QUOTA_DENIED', 'SOURCE_UNAVAILABLE', 'OWNER_UNAVAILABLE',
  'CAPACITY_UNAVAILABLE', 'CAPACITY_WAIT', 'TASK_EXPIRED', 'OUTCOME_CHECKING', 'RECOVERY_UNAVAILABLE', 'UNAVAILABLE', 'CANCELLED', 'INTEGRITY_FAILURE', 'UNKNOWN_OUTCOME',
]);
export type AgentRuntimeErrorReason = z.infer<typeof agentRuntimeErrorReasonSchema>;

export const DEFAULT_AGENT_ERROR_MESSAGE = 'AI hiện tạm thời không khả dụng. Vui lòng thử lại sau.';

/** Approved public copy and failure status for Agent runtime reason codes. */
export const AGENT_RUNTIME_ERROR_MESSAGES: Record<AgentRuntimeErrorReason, { statusCode: number; message: string }> = {
  STUDY_TOPIC_NEEDS_MAIN: { statusCode: 400, message: 'Hãy gửi yêu cầu này trong hội thoại để NexEdu xác định chủ đề trước khi ôn tập.' },
  STUDY_TOPIC_REQUIRED: { statusCode: 400, message: 'Bạn muốn ôn tập chủ đề nào?' },
  STUDY_TOPIC_UNSUPPORTED: { statusCode: 400, message: 'NexEdu hiện chưa hỗ trợ chủ đề này. Bạn có thể chọn một chủ đề công nghệ trong danh mục để tiếp tục.' },
  INVALID_INPUT: { statusCode: 400, message: 'Yêu cầu chưa đúng định dạng. Vui lòng kiểm tra lại.' },
  UNAUTHENTICATED: { statusCode: 401, message: 'Bạn cần đăng nhập để sử dụng tính năng này.' },
  OUTSIDE_SCOPE: { statusCode: 403, message: 'Yêu cầu nằm ngoài phạm vi hỗ trợ của trợ lý học tập.' },
  FORBIDDEN: { statusCode: 403, message: 'Dịch vụ chưa được cấp quyền cho yêu cầu này.' },
  PROVIDER_POLICY_REQUIRED: { statusCode: 403, message: 'Dịch vụ chưa được cấp quyền cho yêu cầu này.' },
  NOT_FOUND: { statusCode: 404, message: 'Không tìm thấy thông tin được yêu cầu.' },
  CONFLICT: { statusCode: 409, message: 'Dữ liệu đã thay đổi hoặc có xung đột. Vui lòng tải lại trước khi tiếp tục.' },
  TITLE_CONFLICT: { statusCode: 409, message: 'Tên này đã được dùng cho một lộ trình đang theo học. Hãy chọn tên khác.' },
  STALE_TASK: { statusCode: 409, message: 'Dữ liệu đã thay đổi hoặc có xung đột. Vui lòng tải lại trước khi tiếp tục.' },
  STALE_PROPOSAL: { statusCode: 409, message: 'Đề xuất lộ trình đã thay đổi. Vui lòng tải lại trước khi tiếp tục.' },
  REQUEST_MISMATCH: { statusCode: 409, message: 'Mã yêu cầu đã được dùng cho nội dung khác.' },
  CONSENT_STALE: { statusCode: 409, message: 'Thông tin đồng ý AI đã thay đổi. Vui lòng tải lại trước khi tiếp tục.' },
  EXPIRED: { statusCode: 410, message: 'Yêu cầu đã hết hạn. Vui lòng tạo yêu cầu mới.' },
  REPORT_EXPIRED: { statusCode: 410, message: 'Báo cáo chi tiết đã hết thời hạn lưu trữ 7 ngày.' },
  REPORT_NOT_READY: { statusCode: 409, message: 'Báo cáo chưa sẵn sàng để tải xuống.' },
  BUSY: { statusCode: 429, message: 'Trợ lý AI hiện đang bận. Vui lòng thử lại sau.' },
  QUOTA_EXCEEDED: { statusCode: 429, message: DEFAULT_AGENT_ERROR_MESSAGE },
  PROVIDER_RATE_LIMITED: { statusCode: 429, message: 'Trợ lý AI hiện đang bận. Vui lòng thử lại sau.' },
  LOCAL_QUOTA_DENIED: { statusCode: 429, message: 'Trợ lý AI hiện đang bận. Vui lòng thử lại sau.' },
  SOURCE_UNAVAILABLE: { statusCode: 503, message: 'Nguồn học liệu hiện tạm thời không khả dụng. Vui lòng thử lại sau.' },
  OWNER_UNAVAILABLE: { statusCode: 503, message: 'Trợ lý AI hiện đang bận. Vui lòng thử lại sau.' },
  CAPACITY_UNAVAILABLE: { statusCode: 503, message: 'Trợ lý AI hiện đang bận. Vui lòng thử lại sau.' },
  CAPACITY_WAIT: { statusCode: 429, message: 'Nghiên cứu đang chờ đến lượt. Bạn có thể tiếp tục trò chuyện.' },
  TASK_EXPIRED: { statusCode: 410, message: 'Nghiên cứu đã hết thời gian thực hiện.' },
  OUTCOME_CHECKING: { statusCode: 409, message: 'Đang kiểm tra trạng thái nghiên cứu. Bạn có thể tiếp tục trò chuyện.' },
  RECOVERY_UNAVAILABLE: { statusCode: 503, message: 'Chưa thể khôi phục trạng thái vào lúc này. Vui lòng thử lại sau.' },
  UNAVAILABLE: { statusCode: 503, message: DEFAULT_AGENT_ERROR_MESSAGE },
  CANCELLED: { statusCode: 409, message: 'Yêu cầu đã được dừng.' },
  NO_CHANGES: { statusCode: 409, message: 'Nội dung đã giống đề xuất. Không cần lưu thay đổi.' },
  INTEGRITY_FAILURE: { statusCode: 500, message: 'Chưa thể xác minh trạng thái yêu cầu. Vui lòng tải lại trước khi tiếp tục.' },
  UNKNOWN_OUTCOME: { statusCode: 409, message: 'Chưa xác định được kết quả. Vui lòng kiểm tra trạng thái trước khi thử lại.' },
};

export const aiRequestViewSchema = z.object({
  requestId: uuid,
  status: aiRequestStatusSchema,
  reason: aiRequestReasonSchema.optional(),
  harness: aiHarnessProjectionSchema.optional(),
  usage: z.object({
    inputTokens: z.number().int().nonnegative(),
    outputTokens: z.number().int().nonnegative(),
    cachedTokens: z.number().int().nonnegative().optional(),
    reasoningTokens: z.number().int().nonnegative().optional(),
  }).strict().optional(),
  result: boundedJsonObject.optional(),
  expiresAt: z.string().datetime({ offset: true }),
}).strict();
export type AiRequestView = z.infer<typeof aiRequestViewSchema>;

const positiveBoundedInt = (max: number) => z.number().int().min(1).max(max);
export const AGENT_OPERATIONAL_DEVELOPMENT_APPROVAL = {
  id: 'e0518658-f919-4ee1-a961-2c8bc2771411', projectId: '1070931697961',
  companion: { profileVersion: 'companion-general-live-dev-v1@b2a7c3e2522ce9a85d0ff01cbae0a676', termsVersion: 'companion-free-general-20261024-v1' },
  operator: { profileVersion: 'part2-gemini-free-v1@12aa9f0a8efdffdb939198d62a161c94', termsVersion: 'gemini-terms-v1' },
} as const;
const operationalGeminiRoute = z.object({
  projectId: z.string().regex(/^[a-z0-9-]{6,30}$/u), model: z.literal('gemini-3.5-flash-lite'),
  profileVersion: z.string().trim().min(1).max(120), termsVersion: z.string().trim().min(1).max(120),
}).strict();
export const agentDevelopmentSessionSchema = z.object({
  version: z.literal(1),
  id: uuid,
  mode: z.enum(['SAFE_OFF', 'INFERENCE_READY', 'CREATE_AUTHORIZED']),
  startsAt: z.string().datetime({ offset: true }),
  expiresAt: z.string().datetime({ offset: true }).nullable(),
  operational: z.object({ companion: operationalGeminiRoute, operator: operationalGeminiRoute }).strict().optional(),
  allowCompanion: z.boolean(),
  allowOperator: z.boolean(),
  allowApply: z.boolean(),
  caps: z.object({
    maxPhysicalCalls: positiveBoundedInt(180),
    maxCountTokens: positiveBoundedInt(180),
    maxGenerate: positiveBoundedInt(180),
    maxInputTokens: positiveBoundedInt(5_000_000),
    maxOutputTokens: positiveBoundedInt(1_500_000),
    maxUsdMicros: positiveBoundedInt(500_000).optional(),
  }).strict().optional(),
  nativeCreate: z.object({
    maxEffects: positiveBoundedInt(20),
  }).strict().optional(),
  approvalHash: hash,
}).strict().superRefine((session, context) => {
  const startMs = Date.parse(session.startsAt);
  const endMs = session.expiresAt === null ? Infinity : Date.parse(session.expiresAt);
  if (!Number.isFinite(startMs) || Number.isNaN(endMs) || endMs <= startMs
    || (session.expiresAt === null) !== Boolean(session.operational) || session.operational && session.mode !== 'CREATE_AUTHORIZED') {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['expiresAt'], message: 'expiresAt must be after startsAt' });
  }
  if (session.mode === 'CREATE_AUTHORIZED') {
    if (!session.allowApply || Boolean(session.nativeCreate) === Boolean(session.operational)) {
      context.addIssue({ code: z.ZodIssueCode.custom, path: ['nativeCreate'], message: 'CREATE_AUTHORIZED requires allowApply and nativeCreate bounds' });
    }
  } else if (session.allowApply || session.nativeCreate) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['allowApply'], message: 'Native create scope is allowed only in CREATE_AUTHORIZED mode' });
  }
  if (Boolean(session.caps) === Boolean(session.operational)) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['caps'], message: 'Evaluation caps are required only for finite sessions' });
  }
  const approval = AGENT_OPERATIONAL_DEVELOPMENT_APPROVAL;
  if (session.operational && (session.id !== approval.id
    || (['companion', 'operator'] as const).some(lane => {
      const route = session.operational![lane];
      return route.projectId !== approval.projectId || route.profileVersion !== approval[lane].profileVersion
        || route.termsVersion !== approval[lane].termsVersion;
    }))) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['operational'], message: 'Unapproved Development operational scope' });
  }
});
export type AgentDevelopmentSession = z.infer<typeof agentDevelopmentSessionSchema>;

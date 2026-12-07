// HTTP helpers
export {
  DraftTextProviderAdapter,
  isValidProviderJsonSchema,
  ProviderAdapterError,
  type DraftTextProviderRequest,
  type DraftTextProviderResult,
  type ProviderAdapterErrorCode,
  type ProviderAttemptHttpStatus,
  type ProviderAttemptMetadata,
  type ProviderCandidate,
  type ProviderDataClassification,
  type ProviderJsonSchema,
  type ProviderName,
  type ProviderRateLimits,
  type SafeProviderCode,
  type ProviderUsage,
} from './ai/text-provider';

export {
  decodeJwtPayload,
  isDirectJwtFallbackAllowed,
  readHeaderValue,
  readTraceId,
  readUserContextFromHeaders,
  type GatewayUserContext,
  type HeaderValue,
} from './http/headers';
export {
  PinnedHttpError,
  fetchPinnedHttps,
  isPublicIpAddress,
  readBoundedResponseBody,
  validatePublicHttpsUrl,
  type FetchPinnedHttpsOptions,
  type PinnedHttpErrorCode,
  type ReadBoundedBodyOptions,
} from './http/pinned-https';

// Guards
export { AuthGuard } from './guards/auth.guard';
export { InternalGuard } from './guards/internal.guard';
export {
  ServiceTokenGuard,
  ServiceScopes,
  ServicePurpose,
  RequireUserIntent,
  SERVICE_SCOPES_METADATA_KEY,
  SERVICE_PURPOSE_METADATA_KEY,
  REQUIRE_USER_INTENT_METADATA_KEY,
} from './guards/service-token.guard';
export {
  BoundedHttpError,
  SERVICE_AUTH_MAX_LIFETIME_SECONDS,
  SERVICE_AUTH_CLOCK_SKEW_SECONDS,
  SERVICE_AUTH_BODY_MAX_BYTES,
  createServiceAuthHeaders,
  createUserIntentProof,
  fetchBounded,
  resolveDependencyDeadline,
  childDeadlineAt,
  parseServiceAuthKeys,
  selectServiceAuthKey,
  parseUserIntentKeys,
  serviceBodyHash,
  verifyServiceAuthToken,
  verifyUserIntentProof,
  type BoundedFetchOptions,
  type ServiceAuthKey,
  type ServiceAuthRequest,
  type UserIntentKey,
  type UserIntentRequest,
  type VerifiedServiceAuth,
  type VerifiedUserIntent,
} from './http/service-auth';
export {
  callDependency,
  resetDependencyBreakers,
  DependencyCallError,
  parseRetryAfter,
  type DependencyCall,
  type DependencyEffect,
  type DependencyErrorCode,
  type DependencyOperation,
} from './http/dependency-policy';
export { normalizeDependencyName } from './http/dependency-metrics';
export {
  AiProviderClient,
  AiProviderClientError,
  type AiProviderClientErrorCode,
  type AiCapabilityProfile,
} from './http/ai-provider-client';
export { deriveAgentTaskId } from './ai/agent-task-id';
export {
  AdminGuard,
  CreatorGuard,
  Roles,
  RolesGuard,
  ROLES_METADATA_KEY,
  canonicalRole,
} from './guards/roles.guard';
export {
  verifyAdminCapability,
  consumeAdminReauthProof,
  readRuntimeSystemConfig,
  clearRuntimeSystemConfigCache,
  readSupportTicketStatus,
  type AdminCapabilityCheckResult,
  type AdminReauthConsumeResult,
  type RuntimeSystemConfigValue,
} from './http/admin-authority-client';
/** Alias used by course/learning controllers during migration. */
export { RolesGuard as RoleGuard } from './guards/roles.guard';

// Filters
export { ApiExceptionFilter, HttpExceptionFilter, isApiErrorResponse, safeHttpExceptionMessage } from './filters/api-exception.filter';

// Middleware
export { LoggingMiddleware } from './middleware/logging.middleware';
export { createDrainMiddleware, DrainInterceptor, DrainModule, DrainTracker, getDependencyRequestContext, type DependencyRequestContext } from './lifecycle/drain';
export { createOwnerOutboxMetricRecorder, createOwnerOutboxPublishFailureCounter, createServiceReadinessRecorder,
  getObservabilityMeter, recordOwnerOutboxMetrics, recordOwnerOutboxPublishFailure, recordServiceReadiness, type OwnerOutboxSnapshot } from './observability/owner-outbox-metrics';
export { currentTraceParent } from './observability/trace-context';

// Decorators
export { UserId } from './decorators/user-id.decorator';
export { UserRole } from './decorators/user-role.decorator';
export { TraceId } from './decorators/trace-id.decorator';

// Governance and scoped service identity
export {
  GOVERNANCE_POLICY_VERSION,
  INTERNAL_SCOPES_METADATA_KEY,
  InternalScopes,
  createGovernanceCommand,
  createInternalToken,
  hashEvidence,
  internalHeaders,
  type GovernanceCommandEnvelope,
  type InternalScope,
} from './governance';

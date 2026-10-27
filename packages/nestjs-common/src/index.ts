// HTTP helpers
export {
  buildGeminiCountTokensBody,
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

// Guards
export { AuthGuard } from './guards/auth.guard';
export { InternalGuard } from './guards/internal.guard';
export {
  AdminGuard,
  CreatorGuard,
  Roles,
  RolesGuard,
  ROLES_METADATA_KEY,
  canonicalRole,
} from './guards/roles.guard';
/** Alias used by course/learning controllers during migration. */
export { RolesGuard as RoleGuard } from './guards/roles.guard';

// Filters
export { ApiExceptionFilter, HttpExceptionFilter } from './filters/api-exception.filter';

// Middleware
export { LoggingMiddleware } from './middleware/logging.middleware';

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

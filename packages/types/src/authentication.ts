export type AuthAccountRole = 'LEARNER' | 'CREATOR' | 'ADMIN' | 'STUDENT' | 'INSTRUCTOR';
export type SessionPersistence = 'session' | 'persistent';

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  username: string | null;
  avatar: string | null;
  role: AuthAccountRole;
}

export interface AuthSessionMetadata {
  persistence: SessionPersistence;
  expiresAt: string;
}

/** Contains credentials only for server-to-server Auth calls. */
export interface AuthSessionIssued {
  user: AuthUser;
  accessToken: string;
  refreshToken: string;
  session: AuthSessionMetadata;
  returnTo?: string | null;
}

export interface AuthSessionRefreshed {
  accessToken: string;
  refreshToken: string;
  session: AuthSessionMetadata;
}

/** Raw ticket is private to the Web BFF and must never reach browser state. */
export interface RegistrationPending {
  verificationRequired: true;
  challengeTicket: string;
  maskedEmail: string;
  expiresAt: string;
  resendAvailableAt: string;
}

export interface EmailVerificationPending {
  challengeTicket: string;
  maskedEmail: string;
  expiresAt: string;
  resendAvailableAt: string;
}

export interface EmailVerificationResult {
  verified: true;
  emailVerifiedAt: string;
}

export interface EmailVerificationResendResult {
  expiresAt: string;
  resendAvailableAt: string;
}

export interface AuthSessionProjection {
  user: AuthUser;
  /** One-way hash of the verified access JWT; UI marker only, never a credential. */
  sessionRevision: string;
  currentSessionId?: string | null;
}

export type AuthSessionMethod = 'PASSWORD' | 'GOOGLE' | 'REGISTRATION_OTP' | 'LEGACY';

export interface AuthSessionSummary {
  id: string;
  method: AuthSessionMethod;
  deviceLabel: string;
  createdAt: string;
  lastSeenAt: string;
  expiresAt: string;
  isCurrent: boolean;
}

export interface AuthSessionList {
  items: AuthSessionSummary[];
  nextCursor: string | null;
}

export interface AuthSessionRevocation {
  revoked: true;
  currentSessionRevoked: boolean;
  accessResidualSeconds: number;
}

export interface AuthSecurityHistoryItem {
  id: string;
  action: string;
  method: string | null;
  outcome: 'SUCCESS';
  occurredAt: string;
}

export interface AuthSecurityHistory {
  items: AuthSecurityHistoryItem[];
  nextCursor: string | null;
}

export interface AuthSecurityState {
  emailVerifiedAt: string | null;
  legacyAuthAllowed: boolean;
  hasPassword: boolean;
  googleLinked: boolean;
}

/** Secret-bearing responses are restricted to server-side BFF calls. */
export interface ReauthenticationProof {
  reauthTicket: string;
  expiresAt: string;
}

/** Secret-bearing responses are restricted to server-side BFF calls. */
export interface GoogleAuthorizationStart {
  authorizationUrl: string;
  pkceCookieName: string;
  codeVerifier: string;
}

export interface GoogleLinkResult {
  linked: true;
  returnTo: string | null;
}

export interface GoogleReauthenticationResult {
  reauthTicket: string;
  expiresAt: string;
}

export type GoogleAuthIntent = 'LOGIN' | 'LINK' | 'REAUTH';

export type AuthErrorReason =
  | 'VALIDATION_ERROR'
  | 'INVALID_CREDENTIALS'
  | 'EMAIL_ALREADY_REGISTERED'
  | 'VERIFICATION_INVALID_OR_EXPIRED'
  | 'RATE_LIMITED'
  | 'RATE_LIMITER_UNAVAILABLE'
  | 'ACCOUNT_INACTIVE'
  | 'ADMIN_NOT_ALLOWED'
  | 'PASSWORD_POLICY_VIOLATION'
  | 'PASSWORD_ALREADY_SET'
  | 'PASSWORD_NOT_SET'
  | 'ACCOUNT_AUTHORIZATION_UNAVAILABLE'
  | 'CURRENT_PASSWORD_INVALID'
  | 'PASSWORD_RESET_INVALID_OR_EXPIRED'
  | 'REAUTHENTICATION_INVALID_OR_EXPIRED'
  | 'GOOGLE_LINK_CONFLICT'
  | 'GOOGLE_EXISTING_ACCOUNT'
  | 'GOOGLE_OAUTH_UNAVAILABLE'
  | 'SESSION_INVALID'
  | 'ACCOUNT_CHANGED'
  | 'CREATOR_PROFILE_REQUIRED'
  | 'AUTHENTICATION_REQUIRED'
  | 'PERMISSION_DENIED'
  | 'OAUTH_INVALID_OR_EXPIRED'
  | 'SESSION_CONFLICT';

export type AuthErrorData = {
  reason: AuthErrorReason;
  retryAfterSeconds?: number;
};

export interface AuthErrorResponse {
  success: false;
  code: number;
  message: string;
  data: AuthErrorData;
  trace_id: string;
}

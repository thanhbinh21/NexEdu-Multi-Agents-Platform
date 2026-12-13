'use server';

import { loginSchema, registerSchema, newPasswordSchema, type LoginInput, type RegisterInput } from '@/lib/schemas/auth.schema';
import { callApi } from '@/lib/server/api-client';
import { normalizeReturnIntent } from '@/lib/return-intent';
import { mapAuthErrorReason, mapUiErrorMessage } from '@/lib/ui-notification';
import type { ResolvedAdminTimeRange } from '@/lib/admin-time';
import { googleOAuthPkceCookieName, type AuthSecurityHistory, type AuthSessionList, type AuthSessionRevocation } from '@lms/types';
import {
  assertSameOriginRequest,
  clearAuthSessionCookies,
  clearTransientAuthCookie,
  effectiveAccessTokenExpiresAt,
  getSessionRevision,
  readAuthCookie,
  refreshAuthSession,
  writeAuthSessionCookies,
  writeTransientAuthCookie,
} from '@/lib/auth/server-session';
import type { AuthSessionMetadata } from '@/lib/auth/server-session';

const GATEWAY_URL = (process.env.GATEWAY_URL || 'http://localhost:8000').trim().replace(/\/+$/u, '');
const rawAuthPrefix = (process.env.AUTH_PREFIX || process.env.NEXT_PUBLIC_AUTH_PREFIX || '/auth').trim().replace(/\/+$/u, '');
const AUTH_PREFIX = rawAuthPrefix.startsWith('/') ? rawAuthPrefix : `/${rawAuthPrefix}`;
const AUTH_REQUEST_TIMEOUT_MS = 12_000;

type UserRole = 'LEARNER' | 'CREATOR' | 'ADMIN' | 'STUDENT';

type AuthUser = {
  id: string;
  email: string;
  name: string;
  username: string | null;
  avatar: string | null;
  role: UserRole;
};

type AuthResponse = {
  success: boolean;
  code?: number;
  message?: string;
  user?: AuthUser;
  sessionRevision?: string;
  accessTokenExpiresAt?: number;
  verificationRequired?: boolean;
  maskedEmail?: string;
  expiresAt?: string;
  resendAvailableAt?: string;
};

type ActionResponse<T = undefined> = {
  success: boolean;
  code?: number;
  message?: string;
  data?: T;
};

type AuthEnvelope = {
  success?: boolean;
  code?: number;
  message?: string;
  data?: Record<string, unknown>;
};

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

function normalizeSessionMetadata(value: unknown): AuthSessionMetadata | null {
  const session = asRecord(value);
  if (!session || (session.persistence !== 'session' && session.persistence !== 'persistent')
    || typeof session.expiresAt !== 'string') return null;
  return { persistence: session.persistence, expiresAt: session.expiresAt };
}

function normalizeRole(role?: string | null): UserRole {
  const normalized = role?.toUpperCase();
  if (normalized === 'CREATOR' || normalized === 'INSTRUCTOR') return 'CREATOR';
  if (normalized === 'ADMIN') return 'ADMIN';
  if (normalized === 'STUDENT' || normalized === 'LEARNER') return 'LEARNER';
  return 'LEARNER';
}

function normalizeUserFromApi(value: unknown): AuthUser | null {
  const user = asRecord(value);
  if (!user || typeof user.id !== 'string' || typeof user.email !== 'string' || typeof user.name !== 'string') return null;
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    username: typeof user.username === 'string' ? user.username : null,
    avatar: typeof user.avatar === 'string' ? user.avatar : null,
    role: normalizeRole(typeof user.role === 'string' ? user.role : undefined),
  };
}

function decodeTokenPayload(token: string): { exp?: number } | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    return JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf-8')) as { exp?: number };
  } catch {
    return null;
  }
}

async function getUsableAccessToken(): Promise<string | undefined> {
  const accessToken = await readAuthCookie('accessToken');
  const payload = accessToken ? decodeTokenPayload(accessToken) : null;
  if (accessToken && payload?.exp && payload.exp * 1000 > Date.now() + 30_000) return accessToken;
  return undefined;
}

async function getLogoutAccessToken(): Promise<string | undefined> {
  return await getUsableAccessToken() ?? await refreshAuthSession();
}

async function readResponse(response: Response): Promise<AuthEnvelope> {
  const parsed = asRecord(await response.json().catch(() => ({})));
  if (!parsed) return {};
  return {
    ...(typeof parsed.success === 'boolean' ? { success: parsed.success } : {}),
    ...(typeof parsed.code === 'number' ? { code: parsed.code } : {}),
    ...(typeof parsed.message === 'string' ? { message: response.status >= 500
      ? 'Không thể hoàn tất yêu cầu lúc này. Vui lòng thử lại sau.' : parsed.message } : {}),
    ...(asRecord(parsed.data) ? { data: asRecord(parsed.data)! } : {}),
  };
}

function failure<T>(response: Response | undefined, result: AuthEnvelope | null, fallback: string): ActionResponse<T> {
  return {
    success: false,
    code: typeof result?.code === 'number' ? result.code : response?.status ?? 503,
    message: typeof result?.message === 'string' ? result.message : fallback,
  };
}

async function publicAuthRequest(path: string, method: string, body: unknown): Promise<{ response: Response; result: AuthEnvelope }> {
  const response = await fetch(`${GATEWAY_URL}${AUTH_PREFIX}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: 'no-store',
    redirect: 'error',
    signal: AbortSignal.timeout(AUTH_REQUEST_TIMEOUT_MS),
  });
  return { response, result: await readResponse(response) };
}

async function protectedAuthRequest(
  path: string,
  method: string,
  body: unknown,
  checkOrigin = true,
): Promise<{ response: Response | undefined; result: AuthEnvelope | null; accessToken: string | undefined }> {
  if (checkOrigin) await assertSameOriginRequest();
  const accessToken = await getUsableAccessToken();
  if (!accessToken) return { response: undefined, result: { success: false, code: 401, message: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.' }, accessToken: undefined };

  const response = await fetch(`${GATEWAY_URL}${AUTH_PREFIX}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: 'no-store',
    redirect: 'error',
    signal: AbortSignal.timeout(AUTH_REQUEST_TIMEOUT_MS),
  });
  return { response, result: await readResponse(response), accessToken };
}

function maskEmail(email: string): string {
  const [local, domain] = email.split('@');
  return `${local.slice(0, 1)}***@${domain}`;
}

function authSessionResponse(result: AuthEnvelope, accessToken: string): AuthResponse {
  const user = normalizeUserFromApi(result.data?.user);
  const session = normalizeSessionMetadata(result.data?.session);
  const expiresAt = effectiveAccessTokenExpiresAt(decodeTokenPayload(accessToken)?.exp, session);
  if (!user || typeof result.data?.refreshToken !== 'string' || !session) {
    return { success: false, code: 502, message: 'Không thể khởi tạo phiên đăng nhập. Vui lòng thử lại.' };
  }
  return {
    success: true,
    code: 200,
    user,
    sessionRevision: getSessionRevision(accessToken),
    ...(expiresAt ? { accessTokenExpiresAt: expiresAt } : {}),
  };
}

export async function loginAction(data: LoginInput): Promise<AuthResponse> {
  try {
    await assertSameOriginRequest();
    const validated = loginSchema.parse(data);
    const { response, result } = await publicAuthRequest('/login', 'POST', validated);
    const accessToken = result.data?.accessToken;
    const refreshToken = result.data?.refreshToken;
    const session = normalizeSessionMetadata(result.data?.session);
    if (!response.ok || !result.success || typeof accessToken !== 'string'
      || typeof refreshToken !== 'string' || !session) {
      const fallback = response.status >= 500
        ? 'Không thể đăng nhập lúc này. Vui lòng thử lại.'
        : 'Tài khoản hoặc mật khẩu không chính xác.';
      return {
        success: false,
        code: response.status,
        message: mapAuthErrorReason(result.data?.reason, mapUiErrorMessage(result.message, fallback)),
      };
    }
    await writeAuthSessionCookies({
      accessToken,
      refreshToken,
      session,
    });
    return authSessionResponse(result, accessToken);
  } catch {
    return { success: false, code: 503, message: 'Không thể đăng nhập lúc này. Vui lòng thử lại.' };
  }
}

export async function registerAction(data: RegisterInput): Promise<AuthResponse> {
  try {
    await assertSameOriginRequest();
    const validated = registerSchema.parse(data);
    const registerData = {
      name: validated.name,
      email: validated.email,
      password: validated.password,
      accountType: validated.accountType,
    };
    if (validated.accountType === 'CREATOR') {
      const creatorInvitationTicket = await readAuthCookie('authRegistration');
      if (!creatorInvitationTicket) return {
        success: false, code: 401,
        message: 'Lượt xác nhận đã hết hạn. Hãy liên hệ Admin để được cấp lại lời mời và mã xác minh mới rồi bắt đầu lại.',
      };
      Object.assign(registerData, { creatorInvitationTicket });
    }
    const { response, result } = await publicAuthRequest('/register', 'POST', registerData);

    if (validated.accountType === 'CREATOR') {
      const accessToken = result.data?.accessToken;
      const refreshToken = result.data?.refreshToken;
      const session = normalizeSessionMetadata(result.data?.session);
      const user = normalizeUserFromApi(result.data?.user);
      if (response.status !== 200 || !response.ok || !result.success || typeof accessToken !== 'string'
        || typeof refreshToken !== 'string' || !session || user?.role !== 'CREATOR') {
        const reason = result.data?.reason;
        const expiredTicket = reason === 'VERIFICATION_INVALID_OR_EXPIRED'
          || reason === 'PERMISSION_DENIED'
          || [401, 403, 410].includes(response.status);
        if (expiredTicket) await clearTransientAuthCookie('authRegistration');

        let message = 'Chưa thể tạo tài khoản Creator lúc này. Vui lòng thử lại sau.';
        if (reason === 'EMAIL_ALREADY_REGISTERED') {
          message = mapAuthErrorReason(reason, 'Email này đã có tài khoản. Hãy đăng nhập hoặc khôi phục mật khẩu.');
        } else if (reason === 'RATE_LIMITED') {
          message = mapAuthErrorReason(reason, 'Bạn đã thử quá nhiều lần. Vui lòng chờ một lát rồi thử lại.');
        } else if (expiredTicket) {
          message = 'Lượt xác nhận đã hết hạn hoặc đã được sử dụng. Hãy liên hệ Admin để được cấp lại lời mời và mã xác minh mới rồi bắt đầu lại.';
        }
        return { success: false, code: response.status === 200 ? 502 : response.status, message };
      }

      await writeAuthSessionCookies({ accessToken, refreshToken, session });
      await clearTransientAuthCookie('authRegistration');
      return authSessionResponse(result, accessToken);
    }

    const pending = result.data;
    if (response.status !== 202 || !result.success || pending?.verificationRequired !== true
      || typeof pending.challengeTicket !== 'string' || typeof pending.expiresAt !== 'string'
      || typeof pending.resendAvailableAt !== 'string') {
      return {
        success: false,
        code: response.status,
        message: mapAuthErrorReason(result.data?.reason, 'Không thể bắt đầu đăng ký. Vui lòng thử lại.'),
      };
    }

    await writeTransientAuthCookie('authRegistration', pending.challengeTicket, pending.expiresAt);
    return {
      success: true,
      code: 202,
      verificationRequired: true,
      maskedEmail: maskEmail(validated.email),
      expiresAt: pending.expiresAt,
      resendAvailableAt: pending.resendAvailableAt,
    };
  } catch {
    return { success: false, code: 503, message: 'Không thể bắt đầu đăng ký lúc này. Vui lòng thử lại.' };
  }
}

export async function submitCreatorAccessRequestAction(email: string): Promise<ActionResponse<{ accepted: true; alreadyRegistered: boolean }>> {
  try {
    await assertSameOriginRequest();
    const normalizedEmail = email.trim().toLowerCase();
    if (normalizedEmail.length > 254 || !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(normalizedEmail)) {
      return { success: false, code: 400, message: 'Nhập địa chỉ email hợp lệ.' };
    }
    const { response, result } = await publicAuthRequest('/creator/access-requests', 'POST', { email: normalizedEmail });
    if (!response.ok || !result.success) return failure(response, result, 'Chưa thể gửi yêu cầu. Vui lòng thử lại.');
    return {
      success: true, code: 202,
      data: { accepted: true, alreadyRegistered: result.data?.alreadyRegistered === true },
      message: result.message,
    };
  } catch {
    return { success: false, code: 503, message: 'Không thể kết nối lúc này. Vui lòng thử lại sau.' };
  }
}

export async function validateCreatorInvitationAction(code: string, otp: string): Promise<ActionResponse<{ email: string; expiresAt: string }>> {
  try {
    await assertSameOriginRequest();
    if (!/^[a-f0-9]{64}$/i.test(code) || !/^\d{6}$/.test(otp)) {
      return { success: false, code: 400, message: 'Nhập mã mời gồm 64 ký tự và mã xác minh gồm 6 chữ số.' };
    }
    const normalizedCode = code.toLowerCase();
    const { response, result } = await publicAuthRequest('/creator/invitations/validate', 'POST', { code: normalizedCode, otp });
    const challengeTicket = result.data?.challengeTicket;
    const returnedEmail = result.data?.email;
    const expiresAt = result.data?.expiresAt;
    if (response.status !== 200 || !response.ok || !result.success) {
      if (result.data?.reason === 'EMAIL_ALREADY_REGISTERED') {
        return failure(response, { ...result, message: mapAuthErrorReason(result.data.reason, 'Email này đã có tài khoản. Hãy đăng nhập hoặc khôi phục mật khẩu.') }, 'Email này đã có tài khoản.');
      }
      if (result.data?.reason === 'RATE_LIMITED') {
        return { success: false, code: response.status, message: mapAuthErrorReason(result.data.reason, 'Bạn đã thử quá nhiều lần. Vui lòng chờ một lát rồi thử lại.') };
      }
      if (response.status >= 500) {
        return { success: false, code: response.status, message: 'Chưa thể xác nhận lời mời lúc này. Hãy thử lại sau.' };
      }
      if (result.data?.reason !== 'VERIFICATION_INVALID_OR_EXPIRED'
        && ![400, 401, 403, 410].includes(response.status)) {
        return { success: false, code: response.status, message: 'Chưa thể xác nhận lời mời lúc này. Hãy thử lại sau.' };
      }
      return {
        success: false,
        code: response.status,
        message: 'Mã mời hoặc mã xác minh không hợp lệ hoặc đã hết hạn. Hãy kiểm tra email mới nhất; nếu mã xác minh đã dùng hoặc hết hạn, liên hệ Admin để được cấp lại lời mời và mã mới.',
      };
    }
    if (typeof challengeTicket !== 'string' || challengeTicket.length < 32 || challengeTicket.length > 128
      || typeof returnedEmail !== 'string' || typeof expiresAt !== 'string') {
      return { success: false, code: 502, message: 'Chưa thể xác nhận lời mời lúc này. Hãy thử lại sau.' };
    }
    const normalizedEmail = returnedEmail.trim().toLowerCase();
    if (normalizedEmail.length > 254 || !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(normalizedEmail)) {
      return { success: false, code: 502, message: 'Chưa thể xác nhận lời mời lúc này. Hãy thử lại sau.' };
    }
    const serverExpiry = Date.parse(expiresAt);
    if (!Number.isFinite(serverExpiry) || serverExpiry <= Date.now()) {
      return { success: false, code: 400, message: 'Lượt xác nhận đã hết hạn. Hãy liên hệ Admin để được cấp lại lời mời và mã xác minh mới.' };
    }
    const boundedExpiry = new Date(Math.min(serverExpiry, Date.now() + 15 * 60_000)).toISOString();
    await writeTransientAuthCookie('authRegistration', challengeTicket, boundedExpiry);
    return { success: true, code: 200, data: { email: normalizedEmail, expiresAt: boundedExpiry } };
  } catch {
    return { success: false, code: 503, message: 'Chưa thể xác nhận lời mời lúc này. Hãy thử lại; nếu mã đã hết hạn, liên hệ Admin để được cấp lại.' };
  }
}

export type CreatorAccessRequestDto = {
  id: string;
  email: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'REVOKED';
  reviewedBy: string | null;
  reviewedAt: string | null;
  rejectionReason: string | null;
  invitationVersion: number;
  invitationExpiresAt: string | null;
  invitationUsedAt: string | null;
  emailDeliveryStatus: string;
  emailDeliveryMessageId: string | null;
  emailDeliveryError: string | null;
  createdAt: string;
};

export async function listCreatorAccessRequestsAdminAction(query: {
  status?: string;
  search?: string;
  page?: number;
  limit?: number;
} & Partial<Pick<ResolvedAdminTimeRange, 'from' | 'to'>> = {}) {
  try {
    const { response, result } = await protectedAuthRequest(`/admin/creator/access-requests?${new URLSearchParams(Object.entries(query).filter((entry): entry is [string, string] => entry[1] !== undefined).map(([key, value]) => [key, String(value)]))}`, 'GET', undefined);
    const rows = result?.data?.requests;
    if (!response?.ok || !result?.success || !Array.isArray(rows)) return { success: false as const, message: result?.message || 'Không tải được yêu cầu đăng ký.' };
    return { success: true as const, requests: rows as CreatorAccessRequestDto[], total: Number(result.data?.total) || 0 };
  } catch {
    return { success: false as const, message: 'Không thể kết nối dịch vụ quản trị.' };
  }
}

export async function updateCreatorAccessRequestAdminAction(id: string, action: 'reject' | 'revoke' | 'reissue', reason?: string) {
  try {
    const { response, result } = await protectedAuthRequest(`/admin/creator/access-requests/${encodeURIComponent(id)}/${action}`, 'POST', action === 'reject' ? { reason } : {});
    if (!response?.ok || !result?.success) return { success: false as const, message: result?.message || 'Không thể cập nhật yêu cầu.' };
    return { success: true as const, message: result.message, request: result.data?.request as CreatorAccessRequestDto | undefined };
  } catch {
    return { success: false as const, message: 'Không thể kết nối dịch vụ quản trị.' };
  }
}

export async function verifyRegistrationEmailAction(code: string): Promise<AuthResponse> {
  try {
    await assertSameOriginRequest();
    if (!/^\d{6}$/.test(code)) return { success: false, code: 400, message: 'Nhập mã xác minh gồm 6 chữ số.' };
    const challengeTicket = await readAuthCookie('authRegistration');
    if (!challengeTicket) return { success: false, code: 401, message: 'Yêu cầu xác minh đã hết hạn. Hãy đăng ký lại.' };

    const { response, result } = await publicAuthRequest('/email/verify', 'POST', { challengeTicket, code });
    const accessToken = result.data?.accessToken;
    const refreshToken = result.data?.refreshToken;
    const session = normalizeSessionMetadata(result.data?.session);
    if (!response.ok || !result.success || typeof accessToken !== 'string'
      || typeof refreshToken !== 'string' || !session) {
      return { success: false, code: response.status, message: result.message || 'Mã xác minh không hợp lệ hoặc đã hết hạn.' };
    }
    await writeAuthSessionCookies({ accessToken, refreshToken, session });
    await clearTransientAuthCookie('authRegistration');
    return authSessionResponse(result, accessToken);
  } catch {
    return { success: false, code: 503, message: 'Không thể xác minh email lúc này. Vui lòng thử lại.' };
  }
}

export async function resendRegistrationEmailAction(): Promise<ActionResponse<{ expiresAt: string; resendAvailableAt: string }>> {
  try {
    await assertSameOriginRequest();
    const challengeTicket = await readAuthCookie('authRegistration');
    if (!challengeTicket) return { success: false, code: 401, message: 'Yêu cầu xác minh đã hết hạn. Hãy đăng ký lại.' };
    const { response, result } = await publicAuthRequest('/email/resend', 'POST', { challengeTicket });
    if (!response.ok || !result.success || typeof result.data?.expiresAt !== 'string' || typeof result.data?.resendAvailableAt !== 'string') {
      return failure(response, result, 'Chưa thể gửi lại mã xác minh. Vui lòng thử lại sau.');
    }
    await writeTransientAuthCookie('authRegistration', challengeTicket, result.data.expiresAt);
    return { success: true, code: response.status, data: {
      expiresAt: result.data.expiresAt,
      resendAvailableAt: result.data.resendAvailableAt,
    } };
  } catch {
    return { success: false, code: 503, message: 'Chưa thể gửi lại mã xác minh. Vui lòng thử lại sau.' };
  }
}

export async function restoreSessionAction(): Promise<AuthResponse> {
  const result = await callApi<{ user: unknown; sessionRevision: string }>('/auth/session', { method: 'GET' }, true);
  if (!result.success || !result.data || typeof result.data.sessionRevision !== 'string') {
    return { success: false, code: result.code, message: result.message };
  }
  const user = normalizeUserFromApi(result.data.user);
  if (!user) return { success: false, code: 502, message: 'Không thể khôi phục phiên đăng nhập.' };
  const expiresAt = effectiveAccessTokenExpiresAt(decodeTokenPayload(await readAuthCookie('accessToken') || '')?.exp);
  return {
    success: true, code: 200, user, sessionRevision: result.data.sessionRevision,
    ...(expiresAt ? { accessTokenExpiresAt: expiresAt } : {}),
  };
}

export async function refreshSessionIfNeededAction(): Promise<AuthResponse> {
  try {
    await assertSameOriginRequest();
    const accessToken = await readAuthCookie('accessToken');
    const expiresAt = accessToken ? decodeTokenPayload(accessToken)?.exp : undefined;
    if (!expiresAt || expiresAt * 1000 <= Date.now() + 60_000) {
      const refreshedToken = await refreshAuthSession();
      if (!refreshedToken) return { success: false, code: 401, message: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.' };
    }
    return await restoreSessionAction();
  } catch {
    return { success: false, code: 503, message: 'Hệ thống xác thực tạm thời gián đoạn. Vui lòng thử lại.' };
  }
}

export async function forceRefreshSessionAction(): Promise<AuthResponse> {
  try {
    await assertSameOriginRequest();
    const accessToken = await refreshAuthSession();
    if (!accessToken) return { success: false, code: 401, message: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.' };
    return await restoreSessionAction();
  } catch {
    return { success: false, code: 503, message: 'Chưa thể làm mới phiên đăng nhập. Vui lòng thử lại.' };
  }
}

export async function updateProfileAvatarAction(avatarUrl: string | null, expectedUserId?: string) {
  try {
    await assertSameOriginRequest();
    const result = await callApi<{ user: { avatar: string | null } }>('/auth/profile/avatar', {
      method: 'PATCH',
      body: JSON.stringify({ avatarUrl }),
    }, true, undefined, expectedUserId);
    if (!result.success || !result.data) {
      return { success: false, code: result.code, message: result.message || 'Không thể cập nhật ảnh đại diện.' };
    }
    if (result.data.user.avatar !== avatarUrl || !expectedUserId) {
      return { success: false, code: 502, message: 'Không thể xác nhận chủ sở hữu ảnh đại diện.' };
    }
    return { success: true, code: 200, message: avatarUrl ? 'Cập nhật ảnh đại diện thành công.' : 'Đã xóa ảnh đại diện.' };
  } catch {
    return { success: false, code: 503, message: 'Không thể cập nhật ảnh đại diện. Vui lòng thử lại.' };
  }
}

export async function logoutAction(): Promise<{ success: true; serverRevoked: boolean }> {
  await assertSameOriginRequest();
  let serverRevoked = false;
  try {
    const accessToken = await getLogoutAccessToken();
    if (accessToken) {
      const response = await fetch(`${GATEWAY_URL}${AUTH_PREFIX}/logout`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${accessToken}` },
        cache: 'no-store',
        signal: AbortSignal.timeout(AUTH_REQUEST_TIMEOUT_MS),
      });
      serverRevoked = response.ok;
    }
  } catch {
    // Local logout still completes when the Auth owner cannot revoke sessions.
  }
  await clearAuthSessionCookies();
  return { success: true, serverRevoked };
}

export async function requestPasswordResetAction(email: string): Promise<ActionResponse> {
  try {
    await assertSameOriginRequest();
    const { response, result } = await publicAuthRequest('/forgot-password', 'POST', { email });
    return {
      success: response.ok && Boolean(result.success),
      code: response.status,
      message: response.ok
        ? 'Nếu thông tin phù hợp, bạn sẽ nhận được hướng dẫn đặt lại mật khẩu.'
        : 'Không thể gửi yêu cầu lúc này. Vui lòng thử lại sau.',
    };
  } catch {
    return { success: false, code: 503, message: 'Không thể kết nối đến máy chủ. Vui lòng thử lại sau.' };
  }
}

export async function confirmPasswordResetAction(token: string, newPassword: string): Promise<ActionResponse> {
  const password = newPasswordSchema.safeParse(newPassword);
  if (!password.success) return { success: false, code: 400, message: password.error.issues[0]?.message };
  try {
    await assertSameOriginRequest();
    const { response, result } = await publicAuthRequest('/reset-password', 'POST', { token, newPassword });
    return {
      success: response.ok && Boolean(result.success),
      code: response.status,
      message: response.ok ? 'Mật khẩu đã được cập nhật. Hãy đăng nhập bằng mật khẩu mới.'
        : result.message || 'Liên kết không hợp lệ hoặc đã hết hạn. Hãy yêu cầu liên kết mới.',
    };
  } catch {
    return { success: false, code: 503, message: 'Không thể kết nối đến máy chủ. Vui lòng thử lại sau.' };
  }
}

export async function getSecurityStateAction(): Promise<ActionResponse<{
  emailVerifiedAt: string | null;
  legacyAuthAllowed: boolean;
  hasPassword: boolean;
  googleLinked: boolean;
}>> {
  const result = await callApi<{
    emailVerifiedAt: string | null;
    legacyAuthAllowed: boolean;
    hasPassword: boolean;
    googleLinked: boolean;
  }>('/auth/security', { method: 'GET' }, true);
  return { success: result.success, code: result.code, message: result.message, data: result.data ?? undefined };
}

function securityPageQuery(cursor: string | null | undefined, limit: number): URLSearchParams | null {
  if (!Number.isInteger(limit) || limit < 1 || limit > 50
    || (cursor != null && (typeof cursor !== 'string' || cursor.length > 2048))) return null;
  const query = new URLSearchParams({ limit: String(limit) });
  if (cursor) query.set('cursor', cursor);
  return query;
}

async function getSecurityPageAction<T>(path: string, cursor: string | null | undefined, limit: number): Promise<ActionResponse<T>> {
  const query = securityPageQuery(cursor, limit);
  if (!query) return { success: false, code: 400, message: 'Yêu cầu phân trang không hợp lệ.' };
  try {
    const { response, result } = await protectedAuthRequest(`${path}?${query}`, 'GET', undefined);
    if (!response?.ok || !result?.success || !result.data) return failure(response, result, 'Không thể tải dữ liệu bảo mật. Vui lòng thử lại.');
    return { success: true, code: response.status, data: result.data as T };
  } catch {
    return { success: false, code: 503, message: 'Không thể tải dữ liệu bảo mật. Vui lòng thử lại.' };
  }
}

export async function getAuthSessionsAction(cursor?: string | null, limit = 20): Promise<ActionResponse<AuthSessionList>> {
  return getSecurityPageAction<AuthSessionList>('/sessions', cursor, limit);
}

export async function getAuthSecurityHistoryAction(cursor?: string | null, limit = 20): Promise<ActionResponse<AuthSecurityHistory>> {
  return getSecurityPageAction<AuthSecurityHistory>('/security/history', cursor, limit);
}

function normalizeSessionRevocation(value: Record<string, unknown> | undefined): AuthSessionRevocation | null {
  if (value?.revoked !== true || typeof value.currentSessionRevoked !== 'boolean'
    || !Number.isInteger(value.accessResidualSeconds) || (value.accessResidualSeconds as number) < 0
    || (value.accessResidualSeconds as number) > 900) return null;
  return {
    revoked: true,
    currentSessionRevoked: value.currentSessionRevoked,
    accessResidualSeconds: value.accessResidualSeconds as number,
  };
}

async function revokeAuthSessions(path: string): Promise<ActionResponse<AuthSessionRevocation>> {
  try {
    await assertSameOriginRequest();
    const reauthTicket = await readAuthCookie('authReauth');
    if (!reauthTicket) return { success: false, code: 401, message: 'Hãy xác nhận lại danh tính trước khi thu hồi phiên.' };

    let response: Response | undefined;
    let result: AuthEnvelope | null = null;
    try {
      ({ response, result } = await protectedAuthRequest(path, 'POST', { reauthTicket }, false));
    } finally {
      await clearTransientAuthCookie('authReauth');
    }

    const revocation = normalizeSessionRevocation(result?.data);
    if (!response?.ok || !result?.success || !revocation) {
      return failure(response, result, 'Không thể xác nhận việc thu hồi phiên. Hãy kiểm tra trạng thái rồi thử lại.');
    }
    if (revocation.currentSessionRevoked) await clearAuthSessionCookies();
    return { success: true, code: response.status, data: revocation };
  } catch {
    return { success: false, code: 503, message: 'Không thể thu hồi phiên lúc này. Vui lòng thử lại.' };
  }
}

export async function revokeAuthSessionAction(sessionId: string): Promise<ActionResponse<AuthSessionRevocation>> {
  if (typeof sessionId !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(sessionId)) return { success: false, code: 400, message: 'Mã phiên không hợp lệ.' };
  return revokeAuthSessions(`/sessions/${encodeURIComponent(sessionId)}/revoke`);
}

export async function revokeAllAuthSessionsAction(): Promise<ActionResponse<AuthSessionRevocation>> {
  return revokeAuthSessions('/sessions/revoke-all');
}

export async function requestPasswordSetupAction(): Promise<ActionResponse<{ accepted: true }>> {
  try {
    const { response, result } = await protectedAuthRequest('/password/setup', 'POST', {});
    if (!response?.ok || !result?.success) return failure(response, result, 'Chưa thể gửi hướng dẫn thiết lập mật khẩu.');
    return { success: true, code: response.status, message: 'Nếu địa chỉ phù hợp, bạn sẽ nhận được hướng dẫn thiết lập mật khẩu.', data: { accepted: true } };
  } catch {
    return { success: false, code: 503, message: 'Chưa thể gửi hướng dẫn thiết lập mật khẩu. Vui lòng thử lại.' };
  }
}

export async function changePasswordAction(currentPassword: string, newPassword: string): Promise<ActionResponse<{ accepted: true }>> {
  const password = newPasswordSchema.safeParse(newPassword);
  if (!password.success) return { success: false, code: 400, message: password.error.issues[0]?.message };
  try {
    const { response, result } = await protectedAuthRequest('/password/change', 'POST', { currentPassword, newPassword });
    if (!response?.ok || !result?.success) return failure(response, result, 'Chưa thể đổi mật khẩu.');
    return { success: true, code: response.status, message: 'Mật khẩu đã được đổi. Hãy đăng nhập lại.', data: { accepted: true } };
  } catch {
    return { success: false, code: 503, message: 'Chưa thể đổi mật khẩu. Vui lòng thử lại.' };
  }
}

export async function requestEmailVerificationAction(): Promise<ActionResponse<{
  maskedEmail: string;
  expiresAt: string;
  resendAvailableAt: string;
}>> {
  try {
    const { response, result } = await protectedAuthRequest('/email/verification', 'POST', {});
    const pending = result?.data;
    if (!response?.ok || !result?.success || typeof pending?.challengeTicket !== 'string'
      || typeof pending.maskedEmail !== 'string' || typeof pending.expiresAt !== 'string'
      || typeof pending.resendAvailableAt !== 'string') {
      return failure(response, result, 'Chưa thể gửi mã xác minh email.');
    }
    await writeTransientAuthCookie('authEmailVerification', pending.challengeTicket, pending.expiresAt);
    return { success: true, code: response.status, data: {
      maskedEmail: pending.maskedEmail,
      expiresAt: pending.expiresAt,
      resendAvailableAt: pending.resendAvailableAt,
    } };
  } catch {
    return { success: false, code: 503, message: 'Chưa thể gửi mã xác minh email. Vui lòng thử lại.' };
  }
}

export async function verifyAccountEmailAction(code: string): Promise<ActionResponse<{ verified: true; emailVerifiedAt?: string }>> {
  try {
    await assertSameOriginRequest();
    if (!/^\d{6}$/.test(code)) return { success: false, code: 400, message: 'Nhập mã xác minh gồm 6 chữ số.' };
    const challengeTicket = await readAuthCookie('authEmailVerification');
    if (!challengeTicket) return { success: false, code: 401, message: 'Yêu cầu xác minh đã hết hạn. Hãy thử lại.' };
    const { response, result } = await protectedAuthRequest('/email/verify', 'POST', { challengeTicket, code }, false);
    if (!response?.ok || !result?.success) return failure(response, result, 'Mã xác minh không hợp lệ hoặc đã hết hạn.');
    await clearTransientAuthCookie('authEmailVerification');
    return { success: true, code: response.status, data: {
      verified: true,
      ...(typeof result.data?.emailVerifiedAt === 'string' ? { emailVerifiedAt: result.data.emailVerifiedAt } : {}),
    } };
  } catch {
    return { success: false, code: 503, message: 'Không thể xác minh email lúc này. Vui lòng thử lại.' };
  }
}

export async function resendAccountEmailVerificationAction(): Promise<ActionResponse<{ expiresAt: string; resendAvailableAt: string }>> {
  try {
    await assertSameOriginRequest();
    const challengeTicket = await readAuthCookie('authEmailVerification');
    if (!challengeTicket) return { success: false, code: 401, message: 'Yêu cầu xác minh đã hết hạn. Hãy thử lại.' };
    const { response, result } = await protectedAuthRequest('/email/resend', 'POST', { challengeTicket }, false);
    if (!response?.ok || !result?.success || typeof result.data?.expiresAt !== 'string' || typeof result.data?.resendAvailableAt !== 'string') {
      return failure(response, result, 'Chưa thể gửi lại mã xác minh. Vui lòng thử lại sau.');
    }
    await writeTransientAuthCookie('authEmailVerification', challengeTicket, result.data.expiresAt);
    return { success: true, code: response.status, data: {
      expiresAt: result.data.expiresAt,
      resendAvailableAt: result.data.resendAvailableAt,
    } };
  } catch {
    return { success: false, code: 503, message: 'Chưa thể gửi lại mã xác minh. Vui lòng thử lại sau.' };
  }
}

export async function getGoogleOAuthCapabilitiesAction(): Promise<{ available: boolean }> {
  try {
    const response = await fetch(`${GATEWAY_URL}${AUTH_PREFIX}/google/capabilities`, {
      method: 'GET',
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(AUTH_REQUEST_TIMEOUT_MS),
    });
    const result = await readResponse(response);
    return { available: Boolean(response.ok && result.success && result.data?.googleLoginEnabled) };
  } catch {
    return { available: false };
  }
}

async function startProtectedGoogleIntent(path: string, body: unknown): Promise<{ success: boolean; authorizationUrl?: string; message?: string }> {
  const { response, result } = await protectedAuthRequest(path, 'POST', body);
  if (!response?.ok || !result?.success) return { success: false, message: result?.message || 'Chưa thể bắt đầu xác thực Google. Vui lòng thử lại.' };

  const authorizationUrl = result.data?.authorizationUrl;
  const codeVerifier = result.data?.codeVerifier;
  const pkceCookieName = result.data?.pkceCookieName;
  let providerUrl: URL | null = null;
  try { providerUrl = typeof authorizationUrl === 'string' ? new URL(authorizationUrl) : null; } catch { providerUrl = null; }
  const expectedCookieName = googleOAuthPkceCookieName(providerUrl?.searchParams.get('state'));
  if (providerUrl?.origin !== 'https://accounts.google.com' || providerUrl.pathname !== '/o/oauth2/v2/auth'
    || !expectedCookieName || pkceCookieName !== expectedCookieName
    || typeof codeVerifier !== 'string' || !/^[A-Za-z0-9._~-]{43,128}$/.test(codeVerifier)) {
    return { success: false, message: 'Phản hồi xác thực Google không hợp lệ. Vui lòng thử lại.' };
  }

  await writeTransientAuthCookie(pkceCookieName, codeVerifier, new Date(Date.now() + 10 * 60_000).toISOString(), '/auth/google');
  return { success: true, authorizationUrl: providerUrl.toString() };
}

export async function reauthenticateAction(currentPassword: string): Promise<ActionResponse> {
  try {
    const { response, result } = await protectedAuthRequest('/reauthenticate', 'POST', { currentPassword });
    if (!response?.ok || !result?.success || typeof result.data?.reauthTicket !== 'string' || typeof result.data?.expiresAt !== 'string') {
      return failure(response, result, 'Không thể xác nhận lại mật khẩu.');
    }
    await writeTransientAuthCookie('authReauth', result.data.reauthTicket, result.data.expiresAt);
    return { success: true, code: response.status, message: 'Đã xác nhận mật khẩu. Tiếp tục liên kết Google.' };
  } catch {
    return { success: false, code: 503, message: 'Không thể xác nhận lại mật khẩu. Vui lòng thử lại.' };
  }
}

export async function startGoogleReauthenticationAction(): Promise<{ success: boolean; authorizationUrl?: string; message?: string }> {
  try {
    return await startProtectedGoogleIntent('/google/reauth', {});
  } catch {
    return { success: false, message: 'Chưa thể bắt đầu xác thực Google. Vui lòng thử lại.' };
  }
}

export async function startGoogleLinkAction(returnTo: string): Promise<{ success: boolean; authorizationUrl?: string; message?: string }> {
  const safeReturnTo = normalizeReturnIntent(returnTo) || '/profile?tab=security';
  try {
    const reauthTicket = await readAuthCookie('authReauth');
    if (!reauthTicket) return { success: false, message: 'Hãy xác thực lại rồi thử liên kết Google.' };
    return await startProtectedGoogleIntent('/google/link', { reauthTicket, returnTo: safeReturnTo });
  } catch {
    return { success: false, message: 'Chưa thể bắt đầu liên kết Google. Tài khoản hiện tại vẫn được giữ nguyên.' };
  }
}

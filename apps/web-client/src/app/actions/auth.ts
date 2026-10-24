'use server';

import { cookies } from 'next/headers';
import { loginSchema, registerSchema, type LoginInput, type RegisterInput } from '@/lib/schemas/auth.schema';
import { callApi } from '@/lib/server/api-client';
import { normalizeReturnIntent } from '@/lib/return-intent';
import { googleOAuthPkceCookieName } from '@lms/types';

const GATEWAY_URL = process.env.GATEWAY_URL || 'http://localhost:8000';
const AUTH_PREFIX = process.env.NEXT_PUBLIC_AUTH_PREFIX || '/auth';
const AUTH_REQUEST_TIMEOUT_MS = 12_000;

interface AuthResponse {
  success: boolean;
  code?: number;
  message?: string;
  user?: {
    id: string;
    email: string;
    name: string;
    username: string | null;
    avatar?: string | null;
    role: 'LEARNER' | 'CREATOR' | 'ADMIN' | 'STUDENT';
  };
  accessToken?: string;
}

type UserRole = 'LEARNER' | 'CREATOR' | 'ADMIN' | 'STUDENT';

interface TokenPayload {
  userId: string;
  email: string;
  role: string;
  exp?: number;
}

type CookieStore = Awaited<ReturnType<typeof cookies>>;

function getAuthCookieOptions() {
  const isProduction = process.env.NODE_ENV === 'production';
  return {
    domain: process.env.AUTH_COOKIE_DOMAIN || undefined,
    secure: isProduction,
    sameSite: isProduction ? ('none' as const) : ('lax' as const),
    path: '/',
  };
}

function setAuthCookie(cookieStore: CookieStore, name: string, value: string, maxAge?: number) {
  const options = getAuthCookieOptions();
  if (options.domain) {
    cookieStore.set(name, '', { ...options, domain: undefined, maxAge: 0 });
  }
  cookieStore.set(name, value, { ...options, httpOnly: true, ...(maxAge === undefined ? {} : { maxAge }) });
}

function clearAuthCookie(cookieStore: CookieStore, name: string) {
  const options = getAuthCookieOptions();
  cookieStore.set(name, '', { ...options, maxAge: 0 });
  if (options.domain) {
    cookieStore.set(name, '', { ...options, domain: undefined, maxAge: 0 });
  }
}

function normalizeRole(role?: string | null): UserRole {
  if (!role) return 'LEARNER';
  const normalized = role.toUpperCase();
  // Access tokens issued before the role migration may remain valid briefly.
  if (normalized === 'CREATOR' || normalized === 'INSTRUCTOR') return 'CREATOR';
  if (normalized === 'LEARNER' || normalized === 'STUDENT') return 'LEARNER';
  if (normalized === 'ADMIN') return 'ADMIN';
  return 'LEARNER';
}

function normalizeUserFromApi(user: {
  id: string;
  email: string;
  name: string;
  username?: string | null;
  avatar?: string | null;
  role?: string;
}): NonNullable<AuthResponse['user']> {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    username: user.username ?? null,
    avatar: user.avatar ?? null,
    role: normalizeRole(user.role ?? 'STUDENT'),
  };
}

function decodeTokenPayload(token: string): TokenPayload | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf-8')) as TokenPayload;
    return payload;
  } catch {
    return null;
  }
}

async function clearAuthCookies() {
  const cookieStore = await cookies();
  clearAuthCookie(cookieStore, 'accessToken');
  clearAuthCookie(cookieStore, 'refreshToken');
  clearAuthCookie(cookieStore, 'userName');
  clearAuthCookie(cookieStore, 'userUsername');
  clearAuthCookie(cookieStore, 'userAvatar');
  clearAuthCookie(cookieStore, 'userAvatarOwnerId');
  clearAuthCookie(cookieStore, 'authPersistence');
}

async function writeAuthCookies(params: { accessToken?: string; refreshToken?: string; userName?: string; userUsername?: string | null; userAvatar?: string | null; userAvatarOwnerId?: string; rememberMe?: boolean }) {
  const cookieStore = await cookies();
  const rememberMe = params.rememberMe ?? cookieStore.get('authPersistence')?.value !== 'session';
  const maxAge = rememberMe ? 7 * 24 * 60 * 60 : undefined;

  setAuthCookie(cookieStore, 'authPersistence', rememberMe ? 'persistent' : 'session', maxAge);

  if (params.accessToken) {
    setAuthCookie(cookieStore, 'accessToken', params.accessToken, rememberMe ? 15 * 60 : undefined);
  }

  if (params.refreshToken) {
    setAuthCookie(cookieStore, 'refreshToken', params.refreshToken, maxAge);
  }

  if (params.userName) {
    // Luu ten de hydrate UI sau refresh token ma khong can goi them API profile.
    setAuthCookie(cookieStore, 'userName', params.userName, maxAge);
  }
  
  if (params.userUsername !== undefined) {
    if (params.userUsername) {
      setAuthCookie(cookieStore, 'userUsername', params.userUsername, maxAge);
    } else {
      clearAuthCookie(cookieStore, 'userUsername');
    }
  }

  if (params.userAvatar !== undefined) {
    if (params.userAvatar && params.userAvatarOwnerId) {
      setAuthCookie(cookieStore, 'userAvatar', params.userAvatar, maxAge);
      setAuthCookie(cookieStore, 'userAvatarOwnerId', params.userAvatarOwnerId, maxAge);
    } else {
      clearAuthCookie(cookieStore, 'userAvatar');
      clearAuthCookie(cookieStore, 'userAvatarOwnerId');
    }
  }
}

function readOwnedAvatar(cookieStore: CookieStore, userId: string): string | null {
  const avatar = cookieStore.get('userAvatar')?.value;
  const ownerId = cookieStore.get('userAvatarOwnerId')?.value;
  if (avatar && ownerId === userId) return avatar;
  if (avatar || ownerId) {
    clearAuthCookie(cookieStore, 'userAvatar');
    clearAuthCookie(cookieStore, 'userAvatarOwnerId');
  }
  return null;
}

async function refreshWithToken(refreshToken: string): Promise<{ accessToken: string; refreshToken: string } | null> {
  const response = await fetch(`${GATEWAY_URL}${AUTH_PREFIX}/refresh`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ refreshToken }),
    signal: AbortSignal.timeout(AUTH_REQUEST_TIMEOUT_MS),
  });

  const result = await response.json();

  // Concurrent refresh: tab khac da rotate token roi — doc token moi tu cookie va retry 1 lan.
  if (response.status === 409) {
    const cookieStore = await cookies();
    const newRefreshToken = cookieStore.get('refreshToken')?.value;
    if (newRefreshToken && newRefreshToken !== refreshToken) {
      return refreshWithToken(newRefreshToken);
    }
    await clearAuthCookies();
    return null;
  }

  if (!response.ok || !result.success) {
    if (response.status === 401 || response.status === 403) {
      await clearAuthCookies();
    }
    return null;
  }

  const nextAccessToken = result?.data?.accessToken as string | undefined;
  const nextRefreshToken = result?.data?.refreshToken as string | undefined;
  if (!nextAccessToken || !nextRefreshToken) {
    await clearAuthCookies();
    return null;
  }

  return { accessToken: nextAccessToken, refreshToken: nextRefreshToken };
}

export async function loginAction(data: LoginInput): Promise<AuthResponse> {
  try {
    // Validate input
    const validated = loginSchema.parse(data);

    // Goi qua Gateway de dong nhat data flow toan he thong
    const response = await fetch(`${GATEWAY_URL}${AUTH_PREFIX}/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(validated),
      signal: AbortSignal.timeout(AUTH_REQUEST_TIMEOUT_MS),
    });

    const result = await response.json();

    if (!response.ok || !result.success) {
      return {
        success: false,
        message: result.message || 'Đăng nhập thất bại',
      };
    }

    // Extract data from backend response structure
    const { user, accessToken, refreshToken } = result.data;

    await writeAuthCookies({
      accessToken,
      refreshToken,
      userName: user?.name,
      userUsername: user?.username,
      userAvatar: user?.avatar ?? null,
      userAvatarOwnerId: user?.id,
      rememberMe: validated.rememberMe,
    });

    return {
      success: true,
      code: 200,
      user: normalizeUserFromApi(user),
      accessToken,
    };
  } catch (error) {
    console.error('Login action error:', error);
    return {
      success: false,
      message: error instanceof Error ? error.message : 'Đã có lỗi xảy ra',
    };
  }
}

export async function registerAction(data: RegisterInput): Promise<AuthResponse> {
  try {
    // Validate input
    const validated = registerSchema.parse(data);

    // Remove confirmPassword before sending to API
    const { confirmPassword, ...registerData } = validated;

    // Goi qua Gateway de dong nhat data flow toan he thong
    const response = await fetch(`${GATEWAY_URL}${AUTH_PREFIX}/register`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(registerData),
      signal: AbortSignal.timeout(AUTH_REQUEST_TIMEOUT_MS),
    });

    const result = await response.json();

    if (!response.ok || !result.success) {
      return {
        success: false,
        message: result.message || 'Đăng ký thất bại',
      };
    }

    // Extract data from backend response structure
    const { user, accessToken, refreshToken } = result.data;

    await writeAuthCookies({ 
      accessToken, 
      refreshToken, 
      userName: user?.name,
      userUsername: user?.username,
      userAvatar: user?.avatar ?? null,
      userAvatarOwnerId: user?.id,
    });

    return {
      success: true,
      code: 201,
      user: normalizeUserFromApi(user),
      accessToken,
    };
  } catch (error) {
    console.error('Register action error:', error);
    return {
      success: false,
      message: error instanceof Error ? error.message : 'Đã có lỗi xảy ra',
    };
  }
}

export async function restoreSessionAction(): Promise<AuthResponse> {
  try {
    const cookieStore = await cookies();
    const currentAccessToken = cookieStore.get('accessToken')?.value;
    const currentRefreshToken = cookieStore.get('refreshToken')?.value;
    const savedUserName = cookieStore.get('userName')?.value;
    const savedUserUsername = cookieStore.get('userUsername')?.value;

    if (!currentAccessToken && !currentRefreshToken) {
      return { success: false, code: 401, message: 'Khong tim thay phien dang nhap' };
    }

    let accessToken = currentAccessToken;

    // Kiem tra access token con hop le khong truoc khi quyet dinh refresh.
    // Chi goi refresh khi access token thuc su het han hoac khong co,
    // tranh race condition khi nhieu tab/request dong thoi lam mat refresh token.
    let needsRefresh = false;

    if (accessToken) {
      const payload = decodeTokenPayload(accessToken);
      if (!payload || (payload.exp && payload.exp * 1000 <= Date.now())) {
        needsRefresh = true;
      }
    } else {
      needsRefresh = true;
    }

    if (needsRefresh && currentRefreshToken) {
      const refreshed = await refreshWithToken(currentRefreshToken);
      if (refreshed) {
        accessToken = refreshed.accessToken;
        await writeAuthCookies({ accessToken: refreshed.accessToken, refreshToken: refreshed.refreshToken });
      } else {
        // Refresh that bai — token cu da bi thu hoi hoac het han
        await clearAuthCookies();
        return { success: false, code: 401, message: 'Phien dang nhap da het han. Vui long dang nhap lai.' };
      }
    }

    if (!accessToken) {
      await clearAuthCookies();
      return { success: false, code: 401, message: 'Phien dang nhap da het han' };
    }

    const payload = decodeTokenPayload(accessToken);
    if (!payload) {
      await clearAuthCookies();
      return { success: false, code: 401, message: 'Token khong hop le' };
    }

    const isExpired = payload.exp ? payload.exp * 1000 <= Date.now() : true;
    if (isExpired) {
      await clearAuthCookies();
      return { success: false, code: 401, message: 'Phien dang nhap da het han' };
    }

    const savedUserAvatar = readOwnedAvatar(cookieStore, payload.userId);
    const userName = savedUserName?.trim() || payload.email.split('@')[0] || 'User';

    return {
      success: true,
      code: 200,
      accessToken,
      user: {
        id: payload.userId,
        email: payload.email,
        name: userName,
        username: savedUserUsername || null,
        avatar: savedUserAvatar || null,
        role: normalizeRole(payload.role),
      },
    };
  } catch (error) {
    console.error('Restore session error:', error);
    await clearAuthCookies();
    return {
      success: false,
      code: 500,
      message: 'Khong the khoi phuc phien dang nhap',
    };
  }
}

export async function forceRefreshSessionAction(): Promise<AuthResponse> {
  try {
    const cookieStore = await cookies();
    const currentRefreshToken = cookieStore.get('refreshToken')?.value;
    const savedUserName = cookieStore.get('userName')?.value;
    const savedUserUsername = cookieStore.get('userUsername')?.value;

    if (!currentRefreshToken) {
      return { success: false, code: 401, message: 'Không tìm thấy refresh token' };
    }

    const refreshed = await refreshWithToken(currentRefreshToken);
    if (!refreshed) {
      await clearAuthCookies();
      return { success: false, code: 401, message: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.' };
    }

    await writeAuthCookies({ accessToken: refreshed.accessToken, refreshToken: refreshed.refreshToken });
    const payload = decodeTokenPayload(refreshed.accessToken);
    if (!payload) {
      await clearAuthCookies();
      return { success: false, code: 401, message: 'Token không hợp lệ' };
    }

    const savedUserAvatar = readOwnedAvatar(cookieStore, payload.userId);
    return {
      success: true,
      code: 200,
      accessToken: refreshed.accessToken,
      user: {
        id: payload.userId,
        email: payload.email,
        name: savedUserName?.trim() || payload.email.split('@')[0] || 'User',
        username: savedUserUsername || null,
        avatar: savedUserAvatar || null,
        role: normalizeRole(payload.role),
      },
    };
  } catch (error) {
    console.error('Force refresh session error:', error);
    return {
      success: false,
      code: 500,
      message: 'Không thể làm mới phiên đăng nhập',
    };
  }
}

export async function updateProfileAvatarAction(avatarUrl: string | null, expectedUserId?: string) {
  try {
    const result = await callApi<{ user: { avatar: string | null } }>('/auth/profile/avatar', {
      method: 'PATCH',
      body: JSON.stringify({ avatarUrl }),
    }, true, undefined, expectedUserId);
    if (!result.success || !result.data) {
      return { success: false, code: result.code, message: result.message || 'Không thể cập nhật ảnh đại diện' };
    }
    if (result.data.user.avatar !== avatarUrl || !expectedUserId) {
      return { success: false, code: 502, message: 'Avatar owner confirmation did not match the requested update.' };
    }
    await writeAuthCookies({ userAvatar: result.data.user.avatar, userAvatarOwnerId: expectedUserId });
    return {
      success: true,
      code: 200,
      message: avatarUrl ? 'Cập nhật ảnh đại diện thành công' : 'Đã xóa ảnh đại diện',
    };
  } catch (error) {
    console.error('Update profile avatar error:', error);
    return {
      success: false,
      code: 500,
      message: error instanceof Error ? error.message : 'Không thể cập nhật ảnh đại diện',
    };
  }
}

export async function logoutAction(): Promise<{ success: boolean }> {
  try {
    const cookieStore = await cookies();
    const accessToken = cookieStore.get('accessToken')?.value;

    if (accessToken) {
      // Goi qua Gateway de dong nhat data flow toan he thong
      await fetch(`${GATEWAY_URL}${AUTH_PREFIX}/logout`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${accessToken}`,
        },
        signal: AbortSignal.timeout(AUTH_REQUEST_TIMEOUT_MS),
      });
    }

  } catch {
    // Local logout must finish even when the session owner is unavailable.
  }
  await clearAuthCookies();
  return { success: true };
}

export async function requestPasswordResetAction(email: string) {
  try {
    const res = await fetch(`${GATEWAY_URL}${AUTH_PREFIX}/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email }),
      signal: AbortSignal.timeout(AUTH_REQUEST_TIMEOUT_MS),
    });

    const data = await res.json().catch(() => ({}));
    return {
      success: res.ok,
      message: data.message || 'Nếu email tồn tại trong hệ thống, hướng dẫn đặt lại mật khẩu đã được gửi.',
    };
  } catch (error) {
    return {
      success: false,
      message: 'Không thể kết nối đến máy chủ, vui lòng thử lại sau.',
    };
  }
}

export async function confirmPasswordResetAction(token: string, newPassword: string) {
  try {
    const res = await fetch(`${GATEWAY_URL}${AUTH_PREFIX}/reset-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, newPassword }),
      signal: AbortSignal.timeout(AUTH_REQUEST_TIMEOUT_MS),
    });

    const data = await res.json().catch(() => ({}));
    return {
      success: res.ok,
      message: data.message || (res.ok ? 'Đặt lại mật khẩu thành công.' : 'Token không hợp lệ hoặc đã hết hạn.'),
    };
  } catch (error) {
    return {
      success: false,
      message: 'Không thể kết nối đến máy chủ, vui lòng thử lại sau.',
    };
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
    const result = await response.json();
    return { available: Boolean(response.ok && result?.success && result?.data?.googleLoginEnabled) };
  } catch {
    return { available: false };
  }
}

export async function startGoogleLinkAction(returnTo: string): Promise<{ success: boolean; authorizationUrl?: string; message?: string }> {
  const safeReturnTo = normalizeReturnIntent(returnTo);
  if (!safeReturnTo) return { success: false, message: 'Đường dẫn quay lại không hợp lệ. Hãy tải lại phần cài đặt bảo mật.' };

  try {
    const cookieStore = await cookies();
    let accessToken = cookieStore.get('accessToken')?.value;
    const refreshToken = cookieStore.get('refreshToken')?.value;
    const payload = accessToken ? decodeTokenPayload(accessToken) : null;
    if (!accessToken || !payload?.userId || !payload.exp || payload.exp * 1000 <= Date.now() + 30_000) {
      if (!refreshToken) return { success: false, message: 'Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại rồi thử liên kết Google.' };
      const refreshed = await refreshWithToken(refreshToken);
      if (!refreshed) return { success: false, message: 'Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại rồi thử liên kết Google.' };
      accessToken = refreshed.accessToken;
      await writeAuthCookies({ accessToken: refreshed.accessToken, refreshToken: refreshed.refreshToken });
    }

    const authorizationUrl = new URL(`${AUTH_PREFIX}/google/link`, GATEWAY_URL);
    authorizationUrl.searchParams.set('returnTo', safeReturnTo);
    const response = await fetch(authorizationUrl, {
      method: 'GET',
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: 'no-store',
      redirect: 'manual',
      signal: AbortSignal.timeout(AUTH_REQUEST_TIMEOUT_MS),
    });
    const location = response.headers.get('location');
    let providerUrl: URL | null = null;
    try { providerUrl = location ? new URL(location) : null; } catch { providerUrl = null; }
    const pkceCookieName = googleOAuthPkceCookieName(providerUrl?.searchParams.get('state'));
    const escapedCookieName = pkceCookieName?.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const pkceCookie = escapedCookieName
      ? response.headers.get('set-cookie')?.match(new RegExp(`(?:^|,\\s*)${escapedCookieName}=([^;]+)`))?.[1]
      : undefined;
    if (response.status !== 302 || !providerUrl || providerUrl.origin !== 'https://accounts.google.com' || providerUrl.pathname !== '/o/oauth2/v2/auth' || !pkceCookieName || !pkceCookie) {
      return { success: false, message: response.status === 401 ? 'Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại rồi thử liên kết Google.' : 'Chưa thể bắt đầu liên kết Google. Thử lại sau ít phút.' };
    }

    const cookieDomain = process.env.AUTH_COOKIE_DOMAIN || undefined;
    const cookieOptions = {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax' as const,
      path: '/auth/google',
      maxAge: 10 * 60,
    };
    cookieStore.set(pkceCookieName, decodeURIComponent(pkceCookie), {
      ...cookieOptions,
      ...(cookieDomain ? { domain: cookieDomain } : {}),
    });
    return { success: true, authorizationUrl: providerUrl.toString() };
  } catch {
    return { success: false, message: 'Chưa thể bắt đầu liên kết Google. Giữ nguyên trang này và thử lại sau.' };
  }
}

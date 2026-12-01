import { callApi } from '@/lib/server/api-client';
import { readAuthCookie } from '@/lib/auth/server-session';
import { normalizeReturnIntent, withReturnIntent } from '@/lib/return-intent';

export interface AdminSessionUser {
  id: string;
  email: string;
  name: string;
  username: string | null;
  avatar: string | null;
  role: 'ADMIN';
}

export type ServerAdminSessionResult =
  | { status: 'authenticated'; user: AdminSessionUser; sessionRevision: string }
  | { status: 'needs_refresh' }
  | { status: 'unauthenticated' }
  | { status: 'forbidden' }
  | { status: 'unavailable' };

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

/**
 * Verifies the current Admin session through Kong + Auth CurrentAccountGuard.
 * Never trusts client-supplied role claims without owner verification.
 */
export async function getServerAdminSession(): Promise<ServerAdminSessionResult> {
  const result = await callApi<{ user: unknown; sessionRevision: string }>(
    '/auth/session',
    { method: 'GET' },
    true,
  );

  if (!result.success) {
    if (result.code === 401) {
      const hasRefresh = Boolean(await readAuthCookie('refreshToken'));
      return hasRefresh ? { status: 'needs_refresh' } : { status: 'unauthenticated' };
    }
    if (result.code === 403) return { status: 'forbidden' };
    return { status: 'unavailable' };
  }

  const record = asRecord(result.data?.user);
  const sessionRevision = result.data?.sessionRevision;
  if (
    !record ||
    typeof record.id !== 'string' ||
    typeof record.email !== 'string' ||
    typeof record.name !== 'string' ||
    typeof sessionRevision !== 'string'
  ) {
    return { status: 'unavailable' };
  }

  const role = typeof record.role === 'string' ? record.role.toUpperCase() : '';
  if (role !== 'ADMIN') {
    return { status: 'forbidden' };
  }

  return {
    status: 'authenticated',
    sessionRevision,
    user: {
      id: record.id,
      email: record.email,
      name: record.name,
      username: typeof record.username === 'string' ? record.username : null,
      avatar: typeof record.avatar === 'string' ? record.avatar : null,
      role: 'ADMIN',
    },
  };
}

function sanitizeInternalAdminPath(pathname?: string | null): string {
  if (!pathname) return '/admin';
  const normalized = normalizeReturnIntent(pathname);
  if (normalized && (normalized === '/admin' || normalized.startsWith('/admin/'))) {
    return normalized;
  }
  if (
    !pathname.startsWith('/') ||
    pathname.startsWith('//') ||
    pathname.includes('\\') ||
    pathname.includes('#') ||
    /[\u0000-\u001f\u007f]/.test(pathname)
  ) {
    return '/admin';
  }
  const rawPath = pathname.split('?', 1)[0];
  if (rawPath !== '/admin' && !rawPath.startsWith('/admin/')) {
    return '/admin';
  }
  if (/%(?:2f|5c|2e)/i.test(rawPath) || rawPath.split('/').some((part) => part === '.' || part === '..')) {
    return '/admin';
  }
  try {
    const parsed = new URL(pathname, 'https://nexedu.invalid');
    if (parsed.origin !== 'https://nexedu.invalid') return '/admin';
    return `${parsed.pathname}${parsed.search}`;
  } catch {
    return '/admin';
  }
}

/**
 * Builds a safe `/login` redirect preserving only internal `/admin` return paths.
 */
export function getAdminLoginRedirect(pathname?: string | null): string {
  const safeAdminPath = sanitizeInternalAdminPath(pathname);
  const normalized = normalizeReturnIntent(safeAdminPath);
  if (normalized && (normalized === '/admin' || normalized.startsWith('/admin/'))) {
    return withReturnIntent('/login', normalized);
  }
  return `/login?returnTo=${encodeURIComponent(safeAdminPath)}`;
}

import { createHash } from 'node:crypto';
import { cookies, headers } from 'next/headers';
import { buildGoogleSessionCookieInstructions } from './google-auth-cookie';

const GATEWAY_URL = (process.env.GATEWAY_URL || 'http://localhost:8000').trim().replace(/\/+$/u, '');
const rawAuthPrefix = (process.env.AUTH_PREFIX || process.env.NEXT_PUBLIC_AUTH_PREFIX || '/auth').trim().replace(/\/+$/u, '');
const AUTH_PREFIX = rawAuthPrefix.startsWith('/') ? rawAuthPrefix : `/${rawAuthPrefix}`;
const REQUEST_TIMEOUT_MS = 12_000;
const LEGACY_AUTH_COOKIES = ['authPersistence', 'userName', 'userUsername', 'userAvatar', 'userAvatarOwnerId'];
const TRANSIENT_AUTH_COOKIES = ['authRegistration', 'authEmailVerification', 'authReauth'];
const REFRESH_RESULT_CACHE_MS = 5_000;

export type AuthSessionMetadata = {
  persistence: 'session' | 'persistent';
  expiresAt: string;
};

export type AuthSessionTokens = {
  accessToken: string;
  refreshToken: string;
  session: AuthSessionMetadata;
};

type SessionCookieEntry = { name: string; value: string; maxAge?: number };
type CookieStore = Awaited<ReturnType<typeof cookies>>;

type RefreshOutcome = { tokens: AuthSessionTokens } | { invalid: true };
const refreshesInFlight = new Map<string, Promise<RefreshOutcome>>();
const recentlyRotated = new Map<string, { tokens: AuthSessionTokens; expiresAt: number }>();

export function sessionCookieMaxAge(session: AuthSessionMetadata, now = Date.now()): number | undefined {
  if (session.persistence === 'session') return undefined;
  const deadline = Date.parse(session.expiresAt);
  if (!Number.isFinite(deadline) || deadline <= now) return 0;
  return Math.max(1, Math.ceil((deadline - now) / 1000));
}

export function effectiveAccessTokenExpiresAt(
  jwtExpSeconds: number | undefined,
  session?: AuthSessionMetadata | null,
  now = Date.now(),
): number | undefined {
  const jwtExpMs = typeof jwtExpSeconds === 'number' && Number.isFinite(jwtExpSeconds) ? jwtExpSeconds * 1000 : undefined;
  const maxCookieWindowMs = session?.persistence === 'session'
    ? undefined
    : now + Math.min(15 * 60, session ? (sessionCookieMaxAge(session, now) ?? 15 * 60) : 15 * 60) * 1000;
  if (jwtExpMs !== undefined && maxCookieWindowMs !== undefined) return Math.min(jwtExpMs, maxCookieWindowMs);
  return jwtExpMs ?? maxCookieWindowMs;
}

export function buildAuthSessionCookieEntries(tokens: AuthSessionTokens, now = Date.now()): SessionCookieEntry[] {
  const sessionExpiresAt = Date.parse(tokens.session?.expiresAt || '');
  if (!['session', 'persistent'].includes(tokens.session?.persistence)
    || !Number.isFinite(sessionExpiresAt) || sessionExpiresAt <= now) {
    throw new Error('Auth owner returned invalid session metadata');
  }
  const refreshMaxAge = sessionCookieMaxAge(tokens.session, now);
  if (tokens.session.persistence === 'persistent' && !refreshMaxAge) {
    throw new Error('Auth owner returned an expired session deadline');
  }
  const accessMaxAge = refreshMaxAge === undefined ? undefined : Math.min(15 * 60, refreshMaxAge);
  return [
    { name: 'accessToken', value: tokens.accessToken, ...(accessMaxAge === undefined ? {} : { maxAge: accessMaxAge }) },
    { name: 'refreshToken', value: tokens.refreshToken, ...(refreshMaxAge === undefined ? {} : { maxAge: refreshMaxAge }) },
    ...LEGACY_AUTH_COOKIES.map((name) => ({ name, value: '', maxAge: 0 })),
  ];
}

function cookieInstructions(entries: SessionCookieEntry[], path = '/') {
  return buildGoogleSessionCookieInstructions({
    domain: process.env.AUTH_COOKIE_DOMAIN || undefined,
    secure: process.env.NODE_ENV === 'production',
    cookies: entries.map((entry) => ({ ...entry, path })),
  });
}

async function applyCookieEntries(store: CookieStore, entries: SessionCookieEntry[], path = '/') {
  for (const instruction of cookieInstructions(entries, path)) {
    store.set(instruction.name, instruction.value, instruction.options);
  }
}

export async function writeAuthSessionCookies(tokens: AuthSessionTokens): Promise<void> {
  await applyCookieEntries(await cookies(), [
    ...buildAuthSessionCookieEntries(tokens),
    { name: 'authReauth', value: '', maxAge: 0 },
  ]);
}

export async function clearAuthCookie(name: string, path = '/') {
  await applyCookieEntries(await cookies(), [{ name, value: '', maxAge: 0 }], path);
}

export async function clearAuthSessionCookies(): Promise<void> {
  await applyCookieEntries(await cookies(), [
    ...['accessToken', 'refreshToken', ...LEGACY_AUTH_COOKIES, ...TRANSIENT_AUTH_COOKIES]
      .map((name) => ({ name, value: '', maxAge: 0 })),
  ]);
}

export async function readAuthCookie(name: string): Promise<string | undefined> {
  return (await cookies()).get(name)?.value;
}

export async function assertSameOriginRequest(): Promise<void> {
  const requestHeaders = await headers();
  const origin = requestHeaders.get('origin');
  const host = (requestHeaders.get('x-forwarded-host') || requestHeaders.get('host'))?.split(',')[0].trim();
  if (!origin || !host) throw new Error('Same-origin request required');

  let parsedOrigin: URL;
  try { parsedOrigin = new URL(origin); } catch { throw new Error('Same-origin request required'); }
  const forwardedProtocol = requestHeaders.get('x-forwarded-proto')?.split(',')[0].trim();
  if (parsedOrigin.host.toLowerCase() !== host.toLowerCase()
    || (forwardedProtocol && parsedOrigin.protocol !== `${forwardedProtocol.replace(/:$/, '')}:`)) {
    throw new Error('Same-origin request required');
  }
}

export async function writeTransientAuthCookie(name: string, value: string, expiresAt: string, path = '/') {
  const remaining = Math.ceil((Date.parse(expiresAt) - Date.now()) / 1000);
  if (!Number.isFinite(remaining) || remaining <= 0) throw new Error('Auth proof has expired');
  await applyCookieEntries(await cookies(), [{ name, value, maxAge: remaining }], path);
}

export async function clearTransientAuthCookie(name: string, path = '/') {
  await clearAuthCookie(name, path);
}

export function getSessionRevision(accessToken: string): string {
  return createHash('sha256').update(accessToken).digest('hex');
}

class AuthTemporarilyUnavailable extends Error {}

async function rotateRefreshToken(refreshToken: string): Promise<RefreshOutcome> {
  let response: Response;
  try {
    response = await fetch(`${GATEWAY_URL}${AUTH_PREFIX}/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
      cache: 'no-store',
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch {
    throw new AuthTemporarilyUnavailable('Authentication temporarily unavailable');
  }

  const result = await response.json().catch(() => null);
  if (response.status === 401 || response.status === 403) {
    const reason = result?.data?.reason;
    if (['SESSION_INVALID', 'ACCOUNT_INACTIVE', 'ADMIN_NOT_ALLOWED'].includes(reason)) {
      return { invalid: true };
    }
    throw new AuthTemporarilyUnavailable('Authentication temporarily unavailable');
  }
  if (response.status === 409 || response.status >= 500) {
    throw new AuthTemporarilyUnavailable('Authentication temporarily unavailable');
  }
  const data = result?.data;
  if (!response.ok || !result?.success || typeof data?.accessToken !== 'string'
    || typeof data?.refreshToken !== 'string' || !data?.session
    || !['session', 'persistent'].includes(data.session.persistence)
    || typeof data.session.expiresAt !== 'string') {
    throw new AuthTemporarilyUnavailable('Authentication temporarily unavailable');
  }

  return { tokens: {
    accessToken: data.accessToken,
    refreshToken: data.refreshToken,
    session: data.session,
  } };
}

export async function refreshAuthSession(): Promise<string | undefined> {
  const refreshToken = await readAuthCookie('refreshToken');
  if (!refreshToken) return undefined;
  const key = createHash('sha256').update(refreshToken).digest('hex');
  const now = Date.now();
  for (const [cachedKey, cached] of recentlyRotated) {
    if (cached.expiresAt <= now) recentlyRotated.delete(cachedKey);
  }

  const cached = recentlyRotated.get(key);
  if (cached) {
    await writeAuthSessionCookies(cached.tokens);
    return cached.tokens.accessToken;
  }

  let request = refreshesInFlight.get(key);
  if (!request) {
    request = rotateRefreshToken(refreshToken).then((outcome) => {
      if ('tokens' in outcome) recentlyRotated.set(key, { tokens: outcome.tokens, expiresAt: Date.now() + REFRESH_RESULT_CACHE_MS });
      return outcome;
    }).finally(() => refreshesInFlight.delete(key));
    refreshesInFlight.set(key, request);
  }
  const outcome = await request;
  if ('invalid' in outcome) {
    await clearAuthSessionCookies();
    return undefined;
  }
  await writeAuthSessionCookies(outcome.tokens);
  return outcome.tokens.accessToken;
}

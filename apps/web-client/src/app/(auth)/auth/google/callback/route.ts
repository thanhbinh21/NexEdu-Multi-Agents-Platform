import { NextRequest, NextResponse } from 'next/server';
import { googleOAuthFailureHref, loginDestination, normalizeReturnIntent } from '@lms/types';
import { buildAuthSessionCookieEntries } from '@/lib/auth/server-session';
import { buildGoogleSessionCookieHeaders } from '@/lib/auth/google-auth-cookie';

const gatewayUrl = (process.env.GATEWAY_URL || 'http://localhost:8000').trim().replace(/\/+$/u, '');

function withCookieHeaders(response: NextResponse, cookies: Array<{ name: string; value: string; maxAge?: number; path?: string }>): NextResponse {
  const headers = buildGoogleSessionCookieHeaders({
    domain: process.env.AUTH_COOKIE_DOMAIN || undefined,
    secure: process.env.NODE_ENV === 'production',
    cookies,
  });
  for (const header of headers) response.headers.append('Set-Cookie', header);
  response.headers.set('Cache-Control', 'private, no-store, max-age=0, must-revalidate');
  response.headers.set('Referrer-Policy', 'no-referrer');
  return response;
}

function withGooglePkceCleanup(response: NextResponse, oauthCookieName?: string | null): NextResponse {
  const cookieNames = ['oauth_google_pkce', ...(oauthCookieName ? [oauthCookieName] : [])];
  return withCookieHeaders(response, ['/auth/google', '/'].flatMap((path) => cookieNames.map((name) => ({ name, value: '', maxAge: 0, path }))));
}

function callbackFailure(request: NextRequest, oauthCookieName: string | null): NextResponse {
  const isReauth = request.nextUrl.searchParams.get('oauthReauth') === '1';
  const isLink = request.nextUrl.searchParams.get('oauthLink') === '1';
  const href = isReauth
    ? '/profile?tab=security&oauthError=google_reauth_failed'
    : googleOAuthFailureHref(
      request.nextUrl.searchParams.get('oauthOrigin'),
      'callback_failed',
      request.nextUrl.searchParams.get('returnTo'),
      isLink,
    );
  return withGooglePkceCleanup(NextResponse.redirect(new URL(href, process.env.APP_ORIGIN || request.url)), oauthCookieName);
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  const handoff = request.nextUrl.searchParams.get('handoff');
  const rawCookieName = request.nextUrl.searchParams.get('oauthCookieName');
  const oauthCookieName = rawCookieName && /^oauth_google_pkce_[A-Za-z0-9_-]{1,128}$/.test(rawCookieName)
    ? rawCookieName
    : null;
  if (!handoff) return callbackFailure(request, oauthCookieName);

  const isLink = request.nextUrl.searchParams.get('oauthLink') === '1';
  const isReauth = request.nextUrl.searchParams.get('oauthReauth') === '1';
  const accessToken = request.cookies.get('accessToken')?.value;
  if (isLink || isReauth) {
    const payload = accessToken ? decodeTokenPayload(accessToken) : null;
    if (!accessToken || !payload?.exp || payload.exp * 1000 <= Date.now() + 30_000) {
      return callbackFailure(request, oauthCookieName);
    }
  }

  try {
    const exchange = await fetch(`${gatewayUrl}/auth/google/exchange`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(accessToken && (isLink || isReauth) ? { Authorization: `Bearer ${accessToken}` } : {}),
      },
      body: JSON.stringify({ handoff }),
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(12_000),
    });
    const result = await exchange.json();
    const data = result?.data;
    if (!exchange.ok || !result?.success) return callbackFailure(request, oauthCookieName);

    if (isLink) {
      if (data?.linked !== true) return callbackFailure(request, oauthCookieName);
      const safeReturnTo = normalizeReturnIntent(data.returnTo) || '/profile?tab=security';
      const destination = new URL(safeReturnTo, process.env.APP_ORIGIN || request.url);
      if (destination.pathname === '/profile' && destination.searchParams.get('tab') === 'security') {
        destination.searchParams.set('oauthStatus', 'google_linked');
      }
      return withGooglePkceCleanup(NextResponse.redirect(destination), oauthCookieName);
    }

    if (isReauth) {
      const expiresAt = typeof data?.expiresAt === 'string' ? Date.parse(data.expiresAt) : NaN;
      const maxAge = Math.ceil((expiresAt - Date.now()) / 1000);
      if (typeof data?.reauthTicket !== 'string' || !Number.isFinite(maxAge) || maxAge <= 0) {
        return callbackFailure(request, oauthCookieName);
      }
      const destination = new URL('/profile?tab=security&oauthStatus=google_reauthenticated', process.env.APP_ORIGIN || request.url);
      return withCookieHeaders(withGooglePkceCleanup(NextResponse.redirect(destination), oauthCookieName), [
        { name: 'authReauth', value: data.reauthTicket, maxAge },
      ]);
    }

    if (typeof data?.accessToken !== 'string' || typeof data?.refreshToken !== 'string'
      || !data.session || !data.user) return callbackFailure(request, oauthCookieName);
    const destination = new URL(loginDestination(data.user.role, data.returnTo ?? null), process.env.APP_ORIGIN || request.url);
    const response = withGooglePkceCleanup(NextResponse.redirect(destination), oauthCookieName);
    return withCookieHeaders(response, [
      ...buildAuthSessionCookieEntries({
        accessToken: data.accessToken,
        refreshToken: data.refreshToken,
        session: data.session,
      }),
      { name: 'authReauth', value: '', maxAge: 0 },
    ]);
  } catch {
    return callbackFailure(request, oauthCookieName);
  }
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

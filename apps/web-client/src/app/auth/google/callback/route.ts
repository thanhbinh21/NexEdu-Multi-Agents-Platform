import { NextRequest, NextResponse } from 'next/server';
import { googleOAuthFailureHref, loginDestination } from '@lms/types';
import { buildGoogleSessionCookieHeaders } from '../../../../lib/google-auth-cookie';

const gatewayUrl = process.env.GATEWAY_URL || 'http://localhost:8000';

function withGooglePkceCleanup(response: NextResponse, oauthCookieName?: string | null): NextResponse {
  const secure = process.env.NODE_ENV === 'production';
  const domain = process.env.AUTH_COOKIE_DOMAIN || undefined;
  const cookieNames = ['oauth_google_pkce', ...(oauthCookieName ? [oauthCookieName] : [])];
  const headers = buildGoogleSessionCookieHeaders({
    domain,
    secure,
    cookies: ['/auth/google', '/'].flatMap((path) => cookieNames.map((name) => ({ name, value: '', maxAge: 0, path }))),
  });
  for (const header of headers) {
    response.headers.append('Set-Cookie', header);
  }
  return response;
}

function callbackFailure(request: NextRequest, oauthCookieName: string | null): NextResponse {
  const href = googleOAuthFailureHref(
    request.nextUrl.searchParams.get('oauthOrigin'),
    'callback_failed',
    request.nextUrl.searchParams.get('returnTo'),
    request.nextUrl.searchParams.get('oauthLink') === '1',
  );
  return withGooglePkceCleanup(NextResponse.redirect(new URL(href, request.url)), oauthCookieName);
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  const handoff = request.nextUrl.searchParams.get('handoff');
  const rawCookieName = request.nextUrl.searchParams.get('oauthCookieName');
  const oauthCookieName = rawCookieName && /^oauth_google_pkce_[A-Za-z0-9_-]{1,128}$/.test(rawCookieName)
    ? rawCookieName
    : null;
  if (!handoff) return callbackFailure(request, oauthCookieName);

  try {
    const exchange = await fetch(`${gatewayUrl}/auth/google/exchange`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ handoff }),
      cache: 'no-store',
    });
    const result = await exchange.json();
    const data = result?.data;
    if (!exchange.ok || !result?.success || !data?.accessToken || !data?.refreshToken) {
      return callbackFailure(request, oauthCookieName);
    }

    const destination = new URL(loginDestination(data.user?.role, data.returnTo ?? null), request.url);
    if (request.nextUrl.searchParams.get('oauthLink') === '1'
      && destination.pathname === '/profile'
      && destination.searchParams.get('tab') === 'security') {
      destination.searchParams.set('oauthStatus', 'google_linked');
    }
    const response = withGooglePkceCleanup(NextResponse.redirect(destination), oauthCookieName);
    const sessionCookies = buildGoogleSessionCookieHeaders({
      domain: process.env.AUTH_COOKIE_DOMAIN || undefined,
      secure: process.env.NODE_ENV === 'production',
      cookies: [
        { name: 'accessToken', value: data.accessToken, maxAge: 15 * 60 },
        { name: 'refreshToken', value: data.refreshToken, maxAge: 7 * 24 * 60 * 60 },
        { name: 'authPersistence', value: 'persistent', maxAge: 7 * 24 * 60 * 60 },
        { name: 'userName', value: data.user?.name || '', maxAge: 7 * 24 * 60 * 60 },
        { name: 'userUsername', value: data.user?.username || '', maxAge: 7 * 24 * 60 * 60 },
        { name: 'userAvatar', value: data.user?.avatar || '', maxAge: 7 * 24 * 60 * 60 },
        { name: 'userAvatarOwnerId', value: data.user?.id || '', maxAge: 7 * 24 * 60 * 60 },
      ],
    });
    for (const header of sessionCookies) {
      response.headers.append('Set-Cookie', header);
    }
    return response;
  } catch {
    return callbackFailure(request, oauthCookieName);
  }
}

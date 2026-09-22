import { NextRequest, NextResponse } from 'next/server';
import { normalizeReturnIntent } from '@/lib/return-intent';

const gatewayUrl = process.env.GATEWAY_URL || 'http://localhost:8000';

function safeReturnTo(value: string | null): string {
  return normalizeReturnIntent(value) || '/dashboard';
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  const handoff = request.nextUrl.searchParams.get('handoff');
  if (!handoff) return NextResponse.redirect(new URL('/login?oauthError=callback_failed', request.url));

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
      return NextResponse.redirect(new URL('/login?oauthError=callback_failed', request.url));
    }

    const response = NextResponse.redirect(new URL(safeReturnTo(data.returnTo ?? null), request.url));
    const secure = process.env.NODE_ENV === 'production';
    const options = {
      httpOnly: true,
      secure,
      sameSite: secure ? ('none' as const) : ('lax' as const),
      path: '/',
      domain: process.env.AUTH_COOKIE_DOMAIN || undefined,
    };
    response.cookies.set('accessToken', data.accessToken, { ...options, maxAge: 15 * 60 });
    response.cookies.set('refreshToken', data.refreshToken, { ...options, maxAge: 7 * 24 * 60 * 60 });
    response.cookies.set('authPersistence', 'persistent', { ...options, maxAge: 7 * 24 * 60 * 60 });
    if (data.user?.name) response.cookies.set('userName', data.user.name, { ...options, maxAge: 7 * 24 * 60 * 60 });
    if (data.user?.username) response.cookies.set('userUsername', data.user.username, { ...options, maxAge: 7 * 24 * 60 * 60 });
    if (data.user?.avatar) response.cookies.set('userAvatar', data.user.avatar, { ...options, maxAge: 7 * 24 * 60 * 60 });
    return response;
  } catch {
    return NextResponse.redirect(new URL('/login?oauthError=callback_failed', request.url));
  }
}

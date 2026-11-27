import { NextResponse, type NextRequest } from 'next/server';

export function proxy(request: NextRequest) {
  const requestHeaders = new Headers(request.headers);
  const returnTo = `${request.nextUrl.pathname}${request.nextUrl.search}`;
  requestHeaders.set('x-admin-return-to', returnTo);

  return NextResponse.next({
    request: {
      headers: requestHeaders,
    },
  });
}

export const config = {
  matcher: ['/admin', '/admin/:path*'],
};

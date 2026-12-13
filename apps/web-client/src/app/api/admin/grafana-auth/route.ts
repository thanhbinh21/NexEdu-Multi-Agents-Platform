import { getServerAdminSession } from '@/lib/auth/admin-server-session';
import { readAuthCookie } from '@/lib/auth/server-session';

// Grafana loads many assets concurrently. Share only pending checks for the same cookie.
const pending = new Map<string, ReturnType<typeof getServerAdminSession>>();

export async function GET() {
  const headers = new Headers({ 'Cache-Control': 'private, no-store' });
  if (process.env.MONITORING_MODE !== 'full') return new Response(null, { status: 404, headers });
  const token = await readAuthCookie('accessToken');
  if (!token) return new Response(null, { status: 401, headers });

  let check = pending.get(token);
  if (!check) {
    check = getServerAdminSession().finally(() => pending.delete(token));
    pending.set(token, check);
  }
  const session = await check;
  if (session.status !== 'authenticated') {
    const status = session.status === 'forbidden' ? 403 : session.status === 'unavailable' ? 503 : 401;
    return new Response(null, { status, headers });
  }
  headers.set('X-Webauth-User', `nexedu-${session.user.id}`);
  return new Response(null, { status: 204, headers });
}

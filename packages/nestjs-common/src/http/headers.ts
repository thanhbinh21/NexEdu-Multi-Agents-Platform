export type HeaderValue = string | string[] | undefined;

export function readHeaderValue(value: HeaderValue): string {
  if (Array.isArray(value)) return value[0] || '';
  return value || '';
}

export function decodeJwtPayload(token: string): Record<string, unknown> | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf-8'));
    return typeof payload === 'object' && payload !== null ? (payload as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

function extractTokenFromCookie(headers: Record<string, HeaderValue>): string | null {
  const cookie = readHeaderValue(headers.cookie);
  if (!cookie) return null;
  const match = cookie.match(/accessToken=([^;]+)/);
  return match ? match[1].trim() : null;
}

/**
 * Allow decoding Bearer/cookie JWT when Gateway headers are absent.
 * Production requires explicit ALLOW_DIRECT_JWT_FALLBACK=true.
 */
export function isDirectJwtFallbackAllowed(): boolean {
  if (process.env.ALLOW_DIRECT_JWT_FALLBACK === 'true') return true;
  if (process.env.ALLOW_DIRECT_JWT_FALLBACK === 'false') return false;
  return process.env.NODE_ENV !== 'production';
}

export interface GatewayUserContext {
  userId: string;
  userRole: string;
  userEmail: string;
}

export function readUserContextFromHeaders(
  headers: Record<string, HeaderValue>,
): GatewayUserContext {
  const gatewayUserId = readHeaderValue(headers['x-user-id']);
  const gatewayUserRole = readHeaderValue(headers['x-user-role']);
  const gatewayUserEmail = readHeaderValue(headers['x-user-email']);

  if (gatewayUserId) {
    return {
      userId: gatewayUserId,
      userRole: gatewayUserRole,
      userEmail: gatewayUserEmail,
    };
  }

  if (!isDirectJwtFallbackAllowed()) {
    return { userId: '', userRole: '', userEmail: '' };
  }

  const authorization = readHeaderValue(headers.authorization);
  if (authorization && authorization.toLowerCase().startsWith('bearer ')) {
    const payload = decodeJwtPayload(authorization.slice(7).trim());
    if (payload) {
      return {
        userId: String(payload.userId || payload.user_id || ''),
        userRole: String(payload.role || payload.user_role || ''),
        userEmail: String(payload.email || payload.user_email || ''),
      };
    }
  }

  const cookieToken = extractTokenFromCookie(headers);
  if (cookieToken) {
    const payload = decodeJwtPayload(cookieToken);
    if (payload) {
      return {
        userId: String(payload.userId || payload.user_id || ''),
        userRole: String(payload.role || payload.user_role || ''),
        userEmail: String(payload.email || payload.user_email || ''),
      };
    }
  }

  return { userId: '', userRole: '', userEmail: '' };
}

export function readTraceId(headers: Record<string, HeaderValue>): string {
  return readHeaderValue(headers['x-trace-id']) || 'unknown';
}

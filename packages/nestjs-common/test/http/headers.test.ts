import { afterEach, describe, expect, it, vi } from 'vitest';
import { HttpException } from '@nestjs/common';
import { logger } from '@lms/logger';
import { ApiExceptionFilter } from '../../src/filters/api-exception.filter';
import { LoggingMiddleware } from '../../src/middleware/logging.middleware';
import {
  isDirectJwtFallbackAllowed,
  readHeaderValue,
  readUserContextFromHeaders,
} from '../../src/http/headers';

describe('HTTP exception headers and proof privacy', () => {
  it('omits query proofs from normal incoming-request logs', () => {
    const log = vi.spyOn(logger, 'info').mockImplementation(() => undefined);
    const next = vi.fn();
    try {
      new LoggingMiddleware().use({ headers: {}, method: 'GET', url: '/google/callback?code=private-proof' } as any, {} as any, next);
      expect(log.mock.calls[0][0]).toMatchObject({ url: '/google/callback' });
      expect(JSON.stringify(log.mock.calls)).not.toContain('private-proof');
      expect(next).toHaveBeenCalledOnce();
    } finally { log.mockRestore(); }
  });

  it('sets Retry-After for owner throttling without changing its response envelope', () => {
    const body = { success: false, code: 429, message: 'Try later', data: { reason: 'RATE_LIMITED', retryAfterSeconds: 42 }, trace_id: 'trace' };
    const response: any = { status: vi.fn(() => response), json: vi.fn(), setHeader: vi.fn() };
    const host: any = { switchToHttp: () => ({ getResponse: () => response, getRequest: () => ({ headers: {} }) }) };
    new ApiExceptionFilter().catch(new HttpException(body, 429), host);
    expect(response.setHeader).toHaveBeenCalledWith('Retry-After', '42');
    expect(response.json).toHaveBeenCalledWith(body);
  });

  it('omits query proofs from unhandled-error request logs', () => {
    const log = vi.spyOn(logger, 'error').mockImplementation(() => undefined);
    const response: any = { status: vi.fn(() => response), json: vi.fn() };
    const host: any = { switchToHttp: () => ({ getResponse: () => response,
      getRequest: () => ({ headers: {}, url: '/google/callback?code=private-proof&state=private-state', method: 'GET' }) }) };
    try {
      new ApiExceptionFilter().catch(new Error('Unavailable'), host);
      expect(log.mock.calls[0][0]).toMatchObject({ statusCode: 500, method: 'GET' });
      expect(JSON.stringify(log.mock.calls)).not.toContain('private-proof');
    } finally { log.mockRestore(); }
  });
});

function makeJwt(payload: Record<string, unknown>): string {
  const header = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `${header}.${body}.sig`;
}

describe('readHeaderValue', () => {
  it('reads string and first array element', () => {
    expect(readHeaderValue('abc')).toBe('abc');
    expect(readHeaderValue(['a', 'b'])).toBe('a');
    expect(readHeaderValue(undefined)).toBe('');
  });
});

describe('readUserContextFromHeaders', () => {
  const prevNodeEnv = process.env.NODE_ENV;
  const prevFallback = process.env.ALLOW_DIRECT_JWT_FALLBACK;

  afterEach(() => {
    process.env.NODE_ENV = prevNodeEnv;
    if (prevFallback === undefined) delete process.env.ALLOW_DIRECT_JWT_FALLBACK;
    else process.env.ALLOW_DIRECT_JWT_FALLBACK = prevFallback;
  });

  it('prefers gateway headers over JWT', () => {
    const token = makeJwt({ userId: 'jwt-user', role: 'student' });
    const user = readUserContextFromHeaders({
      'x-user-id': 'gw-user',
      'x-user-role': 'admin',
      'x-user-email': 'a@b.c',
      authorization: `Bearer ${token}`,
    });
    expect(user).toEqual({
      userId: 'gw-user',
      userRole: 'admin',
      userEmail: 'a@b.c',
    });
  });

  it('requires an explicit compatibility flag for direct JWT fallback', () => {
    process.env.NODE_ENV = 'development';
    const token = makeJwt({ userId: 'jwt-user', role: 'instructor', email: 'i@x.com' });
    const user = readUserContextFromHeaders({
      authorization: `Bearer ${token}`,
    });
    expect(user.userId).toBe('');

    process.env.ALLOW_DIRECT_JWT_FALLBACK = 'true';
    const allowed = readUserContextFromHeaders({ authorization: `Bearer ${token}` });
    expect(allowed.userId).toBe('jwt-user');
  });

  it('blocks JWT fallback in production unless explicitly allowed', () => {
    process.env.NODE_ENV = 'production';
    delete process.env.ALLOW_DIRECT_JWT_FALLBACK;
    expect(isDirectJwtFallbackAllowed()).toBe(false);

    const token = makeJwt({ userId: 'jwt-user', role: 'admin' });
    const user = readUserContextFromHeaders({
      authorization: `Bearer ${token}`,
    });
    expect(user.userId).toBe('');

    process.env.ALLOW_DIRECT_JWT_FALLBACK = 'true';
    const allowed = readUserContextFromHeaders({
      authorization: `Bearer ${token}`,
    });
    expect(allowed.userId).toBe('jwt-user');
  });
});


it('never discloses exception details in any environment', () => {
  const log = vi.spyOn(logger, 'error').mockImplementation(() => undefined);
  const response: any = { status: vi.fn(() => response), json: vi.fn() };
  const host: any = { switchToHttp: () => ({ getResponse: () => response,
    getRequest: () => ({ headers: {}, url: '/payment', method: 'POST' }) }) };
  try {
    for (const exception of [new Error('SQL password=private'), new HttpException('database private', 400), new HttpException('database private', 503),
      new HttpException({ success: false, code: 500, message: 'provider secret', data: { secret: 'private' } }, 500)]) {
      new ApiExceptionFilter().catch(exception, host);
      expect(response.json.mock.lastCall[0]).toMatchObject({ success: false, data: null });
      expect(JSON.stringify(response.json.mock.lastCall)).not.toMatch(/SQL|password|private|provider|secret/);
    }
  } finally { log.mockRestore(); }
});

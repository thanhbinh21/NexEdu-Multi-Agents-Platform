import { EventEmitter } from 'node:events';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { HttpException } from '@nestjs/common';
import { logger, safeLogTraceId } from '@lms/logger';
import { ApiExceptionFilter } from '../../src/filters/api-exception.filter';
import { LoggingMiddleware } from '../../src/middleware/logging.middleware';
import {
  isDirectJwtFallbackAllowed,
  readHeaderValue,
  readUserContextFromHeaders,
} from '../../src/http/headers';

describe('HTTP exception headers and proof privacy', () => {
  it('logs only allowlisted request metadata and drops an untrusted trace header', () => {
    const log = vi.spyOn(logger, 'info').mockImplementation(() => undefined);
    const next = vi.fn();
    try {
      new LoggingMiddleware().use({
        headers: { 'x-trace-id': 'eyJhbGciOiJIUzI1NiJ9.private-token.signature' },
        method: 'GET',
        url: '/google/callback/private-token?code=private-proof',
      } as any, {} as any, next);
      expect(log.mock.calls[0][0]).toEqual({ event: 'http.request.received', method: 'GET' });
      expect(JSON.stringify(log.mock.calls)).not.toMatch(/private-token|private-proof|google\/callback/);
      expect(next).toHaveBeenCalledOnce();
    } finally { log.mockRestore(); }
  });

  it('allows only UUID trace IDs in log metadata', () => {
    const traceId = '5cbf5ac7-3f07-4bcc-94bf-64cc147b4f3c';
    expect(safeLogTraceId(traceId)).toBe(traceId);
    expect(safeLogTraceId('private-token.signature')).toBeUndefined();
    expect(safeLogTraceId('x'.repeat(256))).toBeUndefined();
  });

  it('sets Retry-After for owner throttling without changing its response envelope', () => {
    const body = { success: false, code: 429, message: 'Try later', data: { reason: 'RATE_LIMITED', retryAfterSeconds: 42 }, trace_id: 'trace' };
    const response: any = { status: vi.fn(() => response), json: vi.fn(), setHeader: vi.fn() };
    const host: any = { switchToHttp: () => ({ getResponse: () => response, getRequest: () => ({ headers: {} }) }) };
    new ApiExceptionFilter().catch(new HttpException(body, 429), host);
    expect(response.setHeader).toHaveBeenCalledWith('Retry-After', '42');
    expect(response.json).toHaveBeenCalledWith(body);
  });

  it('keeps development liveness out of INFO while forwarding the probe', () => {
    vi.stubEnv('NODE_ENV', 'development');
    const info = vi.spyOn(logger, 'info');
    const debug = vi.spyOn(logger, 'debug');
    const warn = vi.spyOn(logger, 'warn').mockImplementation(() => undefined);
    const next = vi.fn();
    try {
      const res = Object.assign(new EventEmitter(), { statusCode: 503 });
      new LoggingMiddleware().use({ headers: {}, method: 'GET', originalUrl: '/livez', path: '/' } as any, res as any, next);
      expect(next).toHaveBeenCalledOnce();
      expect(info).not.toHaveBeenCalled();
      expect(debug).not.toHaveBeenCalled();
      res.emit('finish');
      expect(warn).toHaveBeenCalledWith({ event: 'http.liveness.failed', status: 503, aborted: false }, 'Liveness probe failed');
    } finally { info.mockRestore(); debug.mockRestore(); warn.mockRestore(); vi.unstubAllEnvs(); }
  });

  it('omits query proofs from unhandled-error request logs', () => {
    const log = vi.spyOn(logger, 'error').mockImplementation(() => undefined);
    const response: any = { status: vi.fn(() => response), json: vi.fn() };
    const host: any = { switchToHttp: () => ({ getResponse: () => response,
      getRequest: () => ({ headers: {}, url: '/google/callback?code=private-proof&state=private-state', method: 'GET' }) }) };
    try {
      new ApiExceptionFilter().catch(new Error('Unavailable'), host);
      expect(log.mock.calls[0][0]).toMatchObject({ statusCode: 500, method: 'GET' });
      expect(log.mock.calls[0][0]).toMatchObject({ errorCode: 'REQUEST_FAILED' });
      expect(JSON.stringify(log.mock.calls)).not.toContain('private-proof');
    } finally { log.mockRestore(); }
  });
});

it('replaces malformed error envelopes before returning them to the caller', () => {
  const response: any = { status: vi.fn(() => response), json: vi.fn() };
  const host: any = { switchToHttp: () => ({ getResponse: () => response,
    getRequest: () => ({ headers: {}, url: '/payment', method: 'POST' }) }) };
  const body = { success: false, code: 400, message: 'provider token private-token', data: { token: 'private-token' } };

  new ApiExceptionFilter().catch(new HttpException(body, 400), host);

  expect(response.json).toHaveBeenCalledWith(expect.objectContaining({
    success: false,
    code: 400,
    data: null,
    trace_id: '',
  }));
  expect(JSON.stringify(response.json.mock.calls)).not.toContain('private-token');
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

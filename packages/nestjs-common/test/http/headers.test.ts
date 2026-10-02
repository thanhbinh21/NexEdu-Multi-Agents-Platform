import { afterEach, describe, expect, it } from 'vitest';
import {
  isDirectJwtFallbackAllowed,
  readHeaderValue,
  readUserContextFromHeaders,
} from '../../src/http/headers';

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

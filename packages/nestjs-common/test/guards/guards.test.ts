import { HttpException, type ExecutionContext } from '@nestjs/common';
import { afterEach, describe, expect, it } from 'vitest';
import { AuthGuard } from '../../src/guards/auth.guard';
import { InternalGuard } from '../../src/guards/internal.guard';
import { AdminGuard, CreatorGuard, canonicalRole } from '../../src/guards/roles.guard';
import { createInternalToken } from '../../src/governance';

function makeJwt(payload: Record<string, unknown>): string {
  const header = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `${header}.${body}.sig`;
}

function createHttpContext(headers: Record<string, string | string[] | undefined>) {
  const req: Record<string, unknown> = { headers };
  const res = { locals: {} as Record<string, unknown> };
  const context = {
    switchToHttp: () => ({
      getRequest: () => req,
      getResponse: () => res,
    }),
    getHandler: () => ({}),
    getClass: () => ({}),
  } as ExecutionContext;
  return { context, req, res };
}

describe('AuthGuard', () => {
  const guard = new AuthGuard();
  const prevNodeEnv = process.env.NODE_ENV;
  const prevFallback = process.env.ALLOW_DIRECT_JWT_FALLBACK;

  afterEach(() => {
    process.env.NODE_ENV = prevNodeEnv;
    if (prevFallback === undefined) delete process.env.ALLOW_DIRECT_JWT_FALLBACK;
    else process.env.ALLOW_DIRECT_JWT_FALLBACK = prevFallback;
  });

  it('accepts gateway x-user-id and attaches user context', () => {
    const { context, req, res } = createHttpContext({
      'x-user-id': 'user-1',
      'x-user-role': 'student',
      'x-user-email': 's@example.com',
      'x-trace-id': 'trace-1',
    });

    expect(guard.canActivate(context)).toBe(true);
    expect(req.userId).toBe('user-1');
    expect(req.userRole).toBe('student');
    expect(res.locals.userId).toBe('user-1');
  });

  it('rejects missing identity with ApiResponse 401 body', () => {
    process.env.NODE_ENV = 'production';
    delete process.env.ALLOW_DIRECT_JWT_FALLBACK;
    const { context } = createHttpContext({ 'x-trace-id': 'trace-401' });

    try {
      guard.canActivate(context);
      expect.unreachable('should throw');
    } catch (err) {
      expect(err).toBeInstanceOf(HttpException);
      const body = (err as HttpException).getResponse() as Record<string, unknown>;
      expect(body.success).toBe(false);
      expect(body.code).toBe(401);
      expect(body.trace_id).toBe('trace-401');
    }
  });

  it('requires explicit JWT fallback opt-in in development', () => {
    process.env.NODE_ENV = 'development';
    const token = makeJwt({ userId: 'jwt-user', role: 'instructor', email: 'i@x.com' });
    const { context, req } = createHttpContext({
      authorization: `Bearer ${token}`,
    });

    expect(() => guard.canActivate(context)).toThrow();
    process.env.ALLOW_DIRECT_JWT_FALLBACK = 'true';
    expect(guard.canActivate(context)).toBe(true);
    expect(req.userId).toBe('jwt-user');
    expect(req.userRole).toBe('instructor');
  });
});

describe('canonical account roles', () => {
  it('maps Student to Learner while keeping Creator as the only Creator role', () => {
    expect(canonicalRole('STUDENT')).toBe('learner');
    expect(canonicalRole('LEARNER')).toBe('learner');
    expect(canonicalRole('INSTRUCTOR')).toBe('instructor');
    expect(canonicalRole('CREATOR')).toBe('creator');
    expect(canonicalRole('ADMIN')).toBe('admin');
  });
});

describe('InternalGuard', () => {
  const guard = new InternalGuard();
  const prevSecret = process.env.INTERNAL_SERVICE_SECRET;
  const prevScopedToken = process.env.INTERNAL_REQUIRE_SCOPED_TOKEN;
  const prevScopes = process.env.INTERNAL_SERVICE_SCOPES;
  const prevCallers = process.env.INTERNAL_SERVICE_CALLERS;
  const prevCallerSecrets = process.env.INTERNAL_SERVICE_CALLER_SECRETS;

  it.each([
    ['platform-media', 'learning:companion-attachment:authorize', 'auth:user:broadcast-read'],
    ['platform-notification', 'auth:user:broadcast-read', 'learning:companion-attachment:authorize'],
    ['auth-service', 'notification:security:deliver', 'media:transcription:read'],
    ['course-service', 'media:transcription:read', 'notification:security:deliver'],
    ['learning-service', 'notification:delivery:recover', 'notification:security:deliver'],
    ['payment-service', 'auth:admin-reauth:consume', 'auth:support:read'],
    ['course-service', 'auth:admin-grants:read', 'auth:admin-reauth:consume'],
    ['ai-service', 'auth:admin-grants:read', 'auth:admin-reauth:consume'],
    ['ai-service', 'auth:ai-reauth:consume', 'auth:admin-reauth:consume'],
    ['payment-service', 'auth:admin-reauth:consume', 'auth:ai-reauth:consume'],
  ])('isolates caller %s between %s and %s', (caller, allow, deny) => {
    delete process.env.INTERNAL_SERVICE_CALLERS;
    delete process.env.INTERNAL_SERVICE_SCOPES;
    delete process.env.INTERNAL_SERVICE_CALLER_SECRETS;
    process.env.INTERNAL_SERVICE_SECRET = 'test-internal-secret';
    const headers = {
      'x-internal-secret': 'test-internal-secret',
      'x-internal-call': caller,
      'x-internal-token': createInternalToken(caller, 'test-internal-secret'),
    };
    const scopedGuard = (scope: string) => new InternalGuard({ getAllAndOverride: () => [scope] } as any);
    expect(scopedGuard(allow).canActivate(createHttpContext(headers).context)).toBe(true);
    expect(() => scopedGuard(deny).canActivate(createHttpContext(headers).context)).toThrow();
  });

  afterEach(() => {
    if (prevSecret === undefined) delete process.env.INTERNAL_SERVICE_SECRET;
    else process.env.INTERNAL_SERVICE_SECRET = prevSecret;
    if (prevScopedToken === undefined) delete process.env.INTERNAL_REQUIRE_SCOPED_TOKEN;
    else process.env.INTERNAL_REQUIRE_SCOPED_TOKEN = prevScopedToken;
    if (prevScopes === undefined) delete process.env.INTERNAL_SERVICE_SCOPES;
    else process.env.INTERNAL_SERVICE_SCOPES = prevScopes;
    if (prevCallers === undefined) delete process.env.INTERNAL_SERVICE_CALLERS;
    else process.env.INTERNAL_SERVICE_CALLERS = prevCallers;
    if (prevCallerSecrets === undefined) delete process.env.INTERNAL_SERVICE_CALLER_SECRETS;
    else process.env.INTERNAL_SERVICE_CALLER_SECRETS = prevCallerSecrets;
  });

  it('accepts a matching scoped caller token', () => {
    process.env.INTERNAL_SERVICE_SECRET = 'test-internal-secret';
    const { context, req } = createHttpContext({
      'x-internal-secret': 'test-internal-secret',
      'x-internal-call': 'course-service',
      'x-internal-token': createInternalToken('course-service', 'test-internal-secret'),
      'x-user-id': 'svc-user',
      'x-user-role': 'admin',
    });

    expect(guard.canActivate(context)).toBe(true);
    expect(req.internalCaller).toBe('course-service');
    expect(req.userId).toBe('svc-user');
  });

  it('allows platform-media to read account status for private-media authorization', () => {
    process.env.INTERNAL_SERVICE_SECRET = 'test-internal-secret';
    delete process.env.INTERNAL_SERVICE_SCOPES;
    const authUserReadReflector = { getAllAndOverride: () => ['auth:user:read'] } as any;
    const mediaGuard = new InternalGuard(authUserReadReflector);
    const { context, req } = createHttpContext({
      'x-internal-secret': 'test-internal-secret',
      'x-internal-call': 'platform-media',
      'x-internal-token': createInternalToken('platform-media', 'test-internal-secret'),
    });

    expect(mediaGuard.canActivate(context)).toBe(true);
    expect(req.internalScopes).toContain('auth:user:read');
  });

  it.each([
    ['platform-media', 'learning:companion-attachment:authorize'],
    ['ai-service', 'media:companion-attachment:manage'],
    ['learning-service', 'media:companion-attachment:manage'],
    ['learning-service', 'notification:write'],
    ['learning-service', 'ai:operator:use'],
    ['learning-service', 'ai:companion:use'],
    ['ai-service', 'auth:account-status:read'],
    ['learning-service', 'learning:ops-metrics:read'],
    ['payment-service', 'payment:ops-metrics:read'],
    ['course-service', 'ai:transcription:generate'],
    ['learning-service', 'course:creator-path:manifest:read'],
    ['payment-service', 'course:creator-path:manifest:read'],
    ['payment-service', 'learning:creator-path:grant'],
    ['platform-notification', 'auth:user:broadcast-read'],
    ['ai-service', 'agent-owner:context'],
    ['ai-service', 'agent-owner:clone-cancel'],
  ] as const)('grants %s its required internal scope %s', (caller, scope) => {
    process.env.INTERNAL_SERVICE_SECRET = 'test-internal-secret';
    delete process.env.INTERNAL_SERVICE_SCOPES;
    const scopeReflector = { getAllAndOverride: () => [scope] } as any;
    const scopedGuard = new InternalGuard(scopeReflector);
    const { context, req } = createHttpContext({
      'x-internal-secret': 'test-internal-secret',
      'x-internal-call': caller,
      'x-internal-token': createInternalToken(caller, 'test-internal-secret'),
    });

    expect(scopedGuard.canActivate(context)).toBe(true);
    expect(req.internalScopes).toContain(scope);
  });

  it.each([
    ['course-service', 'learning:companion-attachment:authorize'],
    ['course-service', 'media:companion-attachment:manage'],
    ['ai-service', 'learning:creator-path:grant'],
    ['course-service', 'auth:user:broadcast-read'],
  ] as const)('does not grant %s attachment scope %s', (caller, scope) => {
    process.env.INTERNAL_SERVICE_SECRET = 'test-internal-secret';
    delete process.env.INTERNAL_SERVICE_SCOPES;
    const scopeReflector = { getAllAndOverride: () => [scope] } as any;
    const scopedGuard = new InternalGuard(scopeReflector);
    const { context } = createHttpContext({
      'x-internal-secret': 'test-internal-secret',
      'x-internal-call': caller,
      'x-internal-token': createInternalToken(caller, 'test-internal-secret'),
    });

    expect(() => scopedGuard.canActivate(context)).toThrow('internal scope is not allowed');
  });

  it.each([
    'learning:assessment:read',
    'learning:producer:preflight',
    'learning:completion:read',
    'learning:enrollment:check',
  ])('allows course-service to call Learning operation %s through its default caller scopes', (scope) => {
    process.env.INTERNAL_SERVICE_SECRET = 'test-internal-secret';
    delete process.env.INTERNAL_SERVICE_SCOPES;
    const scopeReflector = { getAllAndOverride: () => [scope] } as any;
    const learningGuard = new InternalGuard(scopeReflector);
    const { context, req } = createHttpContext({
      'x-internal-secret': 'test-internal-secret',
      'x-internal-call': 'course-service',
      'x-internal-token': createInternalToken('course-service', 'test-internal-secret'),
    });

    expect(learningGuard.canActivate(context)).toBe(true);
    expect(req.internalScopes).toContain(scope);
  });

  it.each([
    ['payment-service', 'learning:enrollment:check'],
    ['payment-service', 'learning:enrollment:reconcile'],
    ['course-service', 'learning:ai:metadata'],
  ])('permits the scoped caller grant for %s operation %s', (caller, scope) => {
    process.env.INTERNAL_SERVICE_SECRET = 'test-internal-secret';
    delete process.env.INTERNAL_SERVICE_SCOPES;
    const scopeReflector = { getAllAndOverride: () => [scope] } as any;
    const learningGuard = new InternalGuard(scopeReflector);
    const { context, req } = createHttpContext({
      'x-internal-secret': 'test-internal-secret',
      'x-internal-call': caller,
      'x-internal-token': createInternalToken(caller, 'test-internal-secret'),
    });

    expect(learningGuard.canActivate(context)).toBe(true);
    expect(req.internalScopes).toContain(scope);
  });

  it('does not give course-service default access to Learning support mutations', () => {
    process.env.INTERNAL_SERVICE_SECRET = 'test-internal-secret';
    delete process.env.INTERNAL_SERVICE_SCOPES;
    const supportMutationReflector = { getAllAndOverride: () => ['learning:enrollment:revoke'] } as any;
    const learningGuard = new InternalGuard(supportMutationReflector);
    const { context } = createHttpContext({
      'x-internal-secret': 'test-internal-secret',
      'x-internal-call': 'course-service',
      'x-internal-token': createInternalToken('course-service', 'test-internal-secret'),
    });

    expect(() => learningGuard.canActivate(context)).toThrow('internal scope is not allowed');
  });

  it('rejects a spoofed caller without its scoped token', () => {
    process.env.INTERNAL_SERVICE_SECRET = 'test-internal-secret';
    const { context } = createHttpContext({
      'x-internal-secret': 'test-internal-secret',
      'x-internal-call': 'payment-service',
      'x-internal-token': createInternalToken('course-service', 'test-internal-secret'),
      'x-trace-id': 'trace-spoof',
    });

    expect(() => guard.canActivate(context)).toThrow('scoped caller token is required');
  });

  it('rejects missing or wrong internal secret with 403 ApiResponse', () => {
    process.env.INTERNAL_SERVICE_SECRET = 'expected-secret';
    const { context } = createHttpContext({
      'x-internal-secret': 'wrong',
      'x-trace-id': 'trace-403',
    });

    try {
      guard.canActivate(context);
      expect.unreachable('should throw');
    } catch (err) {
      expect(err).toBeInstanceOf(HttpException);
      const body = (err as HttpException).getResponse() as Record<string, unknown>;
      expect(body.success).toBe(false);
      expect(body.code).toBe(403);
      expect(body.trace_id).toBe('trace-403');
    }
  });

  it('allows AI Auth actor proof without dropping existing AI scopes', () => {
    process.env.INTERNAL_SERVICE_SECRET = 'shared-secret';
    process.env.INTERNAL_SERVICE_CALLERS = 'ai-service';
    process.env.INTERNAL_SERVICE_CALLER_SECRETS = JSON.stringify({});
    process.env.INTERNAL_REQUIRE_SCOPED_TOKEN = 'true';
    delete process.env.INTERNAL_SERVICE_SCOPES;

    const actorProofGuard = new InternalGuard({ getAllAndOverride: () => ['auth:admin-actor:verify'] } as any);
    const aiService = createHttpContext({
      'x-internal-secret': 'shared-secret',
      'x-internal-call': 'ai-service',
      'x-internal-token': createInternalToken('ai-service', 'shared-secret'),
    });
    expect(actorProofGuard.canActivate(aiService.context)).toBe(true);
    expect(aiService.req.internalScopes).toContain('auth:admin-actor:verify');
    expect(aiService.req.internalScopes).toContain('agent-owner:admit');
  });

  it('gives the replay operator only its scope and requires its dedicated secret', () => {
    process.env.INTERNAL_SERVICE_SECRET = 'shared-secret';
    process.env.INTERNAL_SERVICE_CALLERS = 'ai-replay-operator';
    process.env.INTERNAL_SERVICE_CALLER_SECRETS = JSON.stringify({ 'ai-replay-operator': 'operator-secret' });
    delete process.env.INTERNAL_SERVICE_SCOPES;
    const replayReflector = { getAllAndOverride: () => ['ai:jobs:replay'] } as any;
    const replayGuard = new InternalGuard(replayReflector);
    const allowed = createHttpContext({
      'x-internal-secret': 'operator-secret',
      'x-internal-call': 'ai-replay-operator',
      'x-internal-token': createInternalToken('ai-replay-operator', 'operator-secret'),
    });

    expect(replayGuard.canActivate(allowed.context)).toBe(true);
    expect(allowed.req.internalScopes).toEqual(['ai:jobs:replay']);

    const spoofed = createHttpContext({
      'x-internal-secret': 'shared-secret',
      'x-internal-call': 'ai-replay-operator',
      'x-internal-token': createInternalToken('ai-replay-operator', 'shared-secret'),
    });
    expect(() => replayGuard.canActivate(spoofed.context)).toThrow();

    const actorProofGuard = new InternalGuard({ getAllAndOverride: () => ['auth:admin-actor:verify'] } as any);
    expect(() => actorProofGuard.canActivate(allowed.context)).toThrow('internal scope is not allowed');

    delete process.env.INTERNAL_SERVICE_CALLERS;
    const notAllowlisted = createHttpContext({
      'x-internal-secret': 'operator-secret',
      'x-internal-call': 'ai-replay-operator',
      'x-internal-token': createInternalToken('ai-replay-operator', 'operator-secret'),
    });
    expect(() => replayGuard.canActivate(notAllowlisted.context)).toThrow('invalid scoped internal caller');
  });

  it('fails closed for a mapped caller when its secret map is invalid', () => {
    process.env.INTERNAL_SERVICE_SECRET = 'shared-secret';
    process.env.INTERNAL_SERVICE_CALLERS = 'ai-replay-operator';
    process.env.INTERNAL_SERVICE_CALLER_SECRETS = '{invalid';
    const replayGuard = new InternalGuard({ getAllAndOverride: () => ['ai:jobs:replay'] } as any);
    const { context } = createHttpContext({
      'x-internal-secret': 'shared-secret',
      'x-internal-call': 'ai-replay-operator',
      'x-internal-token': createInternalToken('ai-replay-operator', 'shared-secret'),
    });
    expect(() => replayGuard.canActivate(context)).toThrow();
  });
});

describe('CreatorGuard', () => {
  const guard = new CreatorGuard();

  it('allows the CREATOR role', () => {
    const { context: ctxCreator, req: reqCreator } = createHttpContext({
      'x-user-id': 'creator-1',
      'x-user-role': 'CREATOR',
      'x-trace-id': 'trace-inst-1',
    });
    expect(guard.canActivate(ctxCreator)).toBe(true);
    expect(reqCreator.userId).toBe('creator-1');

  });

  it('rejects the retired INSTRUCTOR role', () => {
    const { context } = createHttpContext({
      'x-user-id': 'instructor-1',
      'x-user-role': 'INSTRUCTOR',
      'x-trace-id': 'trace-retired-role',
    });

    expect(() => guard.canActivate(context)).toThrow(HttpException);
  });

  it('allows ADMIN role to access creator routes', () => {
    const { context, req } = createHttpContext({
      'x-user-id': 'admin-1',
      'x-user-role': 'ADMIN',
      'x-trace-id': 'trace-admin',
    });
    expect(guard.canActivate(context)).toBe(true);
    expect(req.userId).toBe('admin-1');
  });

  it('denies STUDENT role with 403 Forbidden', () => {
    const { context } = createHttpContext({
      'x-user-id': 'student-1',
      'x-user-role': 'STUDENT',
      'x-trace-id': 'trace-student-denied',
    });

    try {
      guard.canActivate(context);
      expect.unreachable('should throw 403');
    } catch (err) {
      expect(err).toBeInstanceOf(HttpException);
      const body = (err as HttpException).getResponse() as Record<string, unknown>;
      expect(body.success).toBe(false);
      expect(body.code).toBe(403);
      expect(body.message).toContain('Forbidden — Creator only');
      expect(body.trace_id).toBe('trace-student-denied');
    }
  });

  it('denies missing userId with 401 Unauthorized', () => {
    const { context } = createHttpContext({
      'x-user-role': 'CREATOR',
      'x-trace-id': 'trace-missing-user',
    });

    try {
      guard.canActivate(context);
      expect.unreachable('should throw 401');
    } catch (err) {
      expect(err).toBeInstanceOf(HttpException);
      const body = (err as HttpException).getResponse() as Record<string, unknown>;
      expect(body.success).toBe(false);
      expect(body.code).toBe(401);
      expect(body.message).toBe('Unauthorized');
    }
  });
});

describe('AdminGuard', () => {
  const guard = new AdminGuard();

  it('allows ADMIN role', () => {
    const { context, req } = createHttpContext({
      'x-user-id': 'admin-1',
      'x-user-role': 'ADMIN',
      'x-trace-id': 'trace-admin-ok',
    });
    expect(guard.canActivate(context)).toBe(true);
    expect(req.userId).toBe('admin-1');
  });

  it('denies non-admin roles with 403 Forbidden', () => {
    const { context } = createHttpContext({
      'x-user-id': 'creator-1',
      'x-user-role': 'CREATOR',
      'x-trace-id': 'trace-creator-denied',
    });

    try {
      guard.canActivate(context);
      expect.unreachable('should throw 403');
    } catch (err) {
      expect(err).toBeInstanceOf(HttpException);
      const body = (err as HttpException).getResponse() as Record<string, unknown>;
      expect(body.success).toBe(false);
      expect(body.code).toBe(403);
      expect(body.message).toContain('Forbidden — admin only');
      expect(body.trace_id).toBe('trace-creator-denied');
    }
  });
});

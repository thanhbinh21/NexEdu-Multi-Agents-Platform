import { HttpException, type ExecutionContext } from '@nestjs/common';
import { GUARDS_METADATA, MODULE_METADATA } from '@nestjs/common/constants';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminGuard, AuthGuard, RoleGuard } from '@lms/nestjs-common';
import { logger } from '@lms/logger';
import { ActiveAccountGuard, AgentAccountGuard, assertActiveLearningActor } from '../../src/common/auth/active-account.guard.js';
import { AssessmentAttemptController, AssessmentAuthoringController, AssessmentQuizController, AdminAssessmentSupportController } from '../../src/modules/assessment/assessment.controller.js';
import { PracticeCoachController } from '../../src/modules/learning/practice-coach.controller.js';
import { FoundationController } from '../../src/modules/roadmap-knowledge/foundation/foundation.controller.js';
import { RetrievalDefinitionController } from '../../src/modules/roadmap-knowledge/knowledge/retrieval-definition.controller.js';
import { DlqController } from '../../src/infrastructure/recovery/dlq.controller.js';
import { DlqModule } from '../../src/infrastructure/recovery/dlq.module.js';
import { PilotMetricsController } from '../../src/modules/measurement/pilot-metrics.controller.js';
import { MetricsModule } from '../../src/modules/measurement/metrics.module.js';
import { LearningController } from '../../src/modules/learning/learning.controller.js';

function makeContext(request: Record<string, unknown>): ExecutionContext {
  return {
    switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as ExecutionContext;
}

function ownerResponse(status: string, id = 'learner-1', code = 200, role = 'LEARNER'): Response {
  return new Response(JSON.stringify({ success: true, code, data: { id, role, status } }), { status: 200 });
}

describe('ActiveAccountGuard', () => {
  let guard: ActiveAccountGuard;
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    guard = new ActiveAccountGuard();
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    vi.stubEnv('AUTH_SERVICE_URL', 'http://auth.test');
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it.each(['development', 'production'])('requires proof of an Agent session in %s before checking learner eligibility', async environment => {
    vi.stubEnv('NODE_ENV', environment);
    const user = { userId: 'learner-1', userRole: 'LEARNER' };
    const context = makeContext({ headers: {}, user });
    await expect(new AgentAccountGuard().canActivate(context)).rejects.toMatchObject({ status: 401 });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('rejects a Development Agent session when Auth returns a different actor', async () => {
    vi.stubEnv('NODE_ENV', 'development');
    fetchMock.mockResolvedValue(new Response(JSON.stringify({
      success: true, code: 200, data: { user: { id: 'learner-2', role: 'LEARNER' } },
    })));
    const context = makeContext({ headers: { authorization: 'Bearer session-fixture' },
      user: { userId: 'learner-1', userRole: 'LEARNER' } });
    await expect(new AgentAccountGuard().canActivate(context)).rejects.toMatchObject({ status: 401 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('retains the verified Learner lookup with an older Auth session response', async () => {
    vi.stubEnv('NODE_ENV', 'development');
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({
      success: true, code: 200, data: { user: { id: 'learner-1', role: 'LEARNER' } },
    }))).mockResolvedValueOnce(new Response(JSON.stringify({
      success: true, code: 200, data: { id: 'learner-1', role: 'LEARNER', status: 'ACTIVE', emailVerifiedAt: '2026-10-27T00:00:00.000Z' },
    })));
    const context = makeContext({ headers: { authorization: 'Bearer session-fixture' },
      user: { userId: 'learner-1', userRole: 'LEARNER' } });
    await expect(new AgentAccountGuard().canActivate(context)).resolves.toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it.each([
    ['LEARNER', true, 200],
    ['LEARNER', false, 403],
    ['CREATOR', true, 403],
    ['LEARNER', 'true', 503],
  ] as const)(
    'checks current Agent eligibility in one Auth request for %s, verified=%s', async (role, emailVerified, status) => {
      fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ success: true, code: 200,
        data: { user: { id: 'learner-1', role, emailVerified } },
      })));
      const context = makeContext({ headers: { authorization: 'Bearer session-fixture' },
        user: { userId: 'learner-1', userRole: role } });
      const access = new AgentAccountGuard().canActivate(context);
      if (status === 200) await expect(access).resolves.toBe(true);
      else await expect(access).rejects.toMatchObject({ status });
      expect(fetchMock).toHaveBeenCalledOnce();
    },
  );

  it.each([null, undefined, 'not-a-date'])('denies Agent access without verified email (%s)', async emailVerifiedAt => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ success: true, code: 200,
      data: { id: 'learner-1', role: 'LEARNER', status: 'ACTIVE', emailVerifiedAt } }), { status: 200 }));
    await expect(assertActiveLearningActor({ userId: 'learner-1', userRole: 'LEARNER', traceId: 'agent-verification' }, true))
      .rejects.toMatchObject({ status: 403 });
  });

  it.each(['LEARNER', 'CREATOR', 'ADMIN'])('checks current verified Learner eligibility for Agent role %s', async role => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ success: true, code: 200,
      data: { id: 'learner-1', role, status: 'ACTIVE', emailVerifiedAt: '2026-10-27T00:00:00.000Z' } }), { status: 200 }));
    const check = assertActiveLearningActor({ userId: 'learner-1', userRole: role, traceId: 'agent-role' }, true);
    if (role === 'LEARNER') await expect(check).resolves.toBeUndefined();
    else await expect(check).rejects.toMatchObject({ status: 403 });
  });

  it('checks the gateway identity with Auth on every request and allows only the current ACTIVE account', async () => {
    const request = {
      headers: { 'x-user-id': 'learner-1', 'x-user-role': 'LEARNER', 'x-trace-id': 'trace-account' },
      user: { userId: 'learner-1', userRole: 'LEARNER' },
    };
    fetchMock.mockResolvedValueOnce(ownerResponse('ACTIVE')).mockResolvedValueOnce(ownerResponse('SUSPENDED'));

    await expect(guard.canActivate(makeContext(request))).resolves.toBe(true);
    let secondError: unknown;
    try {
      await guard.canActivate(makeContext(request));
    } catch (error) {
      secondError = error;
    }

    expect(secondError).toBeInstanceOf(HttpException);
    expect((secondError as HttpException).getStatus()).toBe(403);
    expect((secondError as HttpException).getResponse()).toMatchObject({
      success: false, code: 403, data: null, trace_id: 'trace-account',
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[0][0]).toBe('http://auth.test/internal/users/learner-1');
    const firstCallHeaders = new Headers(fetchMock.mock.calls[0][1]?.headers);
    expect(firstCallHeaders.get('x-internal-call')).toBe('learning-service');
    expect(firstCallHeaders.get('x-trace-id')).toBe('trace-account');
  });

  it('blocks a missing Auth owner as restricted', async () => {
    fetchMock.mockResolvedValue(new Response('', { status: 404 }));

    let thrown: unknown;
    try {
      await guard.canActivate(makeContext({ user: { userId: 'learner-1' }, headers: { 'x-trace-id': 'trace-missing' } }));
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(HttpException);
    expect((thrown as HttpException).getStatus()).toBe(403);
    expect((thrown as HttpException).getResponse()).toMatchObject({ code: 403, trace_id: 'trace-missing' });
  });

  it('blocks an Auth permission denial as restricted account access', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({
      success: false, code: 403, message: 'Admin account is not authorized', data: null,
    }), { status: 403 }));

    await expect(guard.canActivate(makeContext({
      user: { userId: 'admin-1', userRole: 'ADMIN' },
      headers: { 'x-trace-id': 'trace-admin-allowlist-denied' },
    }))).rejects.toMatchObject({
      status: 403,
      response: { success: false, code: 403, trace_id: 'trace-admin-allowlist-denied' },
    });
  });

  it('blocks a recognized banned account as restricted', async () => {
    fetchMock.mockResolvedValue(ownerResponse('BANNED'));

    await expect(guard.canActivate(makeContext({ user: { userId: 'learner-1' }, headers: {} })))
      .rejects.toMatchObject({ status: 403 });
  });

  it('rejects a stale gateway role after Auth changes the current account role', async () => {
    fetchMock.mockResolvedValueOnce(ownerResponse('ACTIVE'));

    await expect(guard.canActivate(makeContext({
      user: { userId: 'learner-1', userRole: 'ADMIN' },
      headers: { 'x-user-id': 'learner-1', 'x-user-role': 'ADMIN', 'x-trace-id': 'trace-stale-role' },
    }))).rejects.toMatchObject({ status: 403 });
  });

  it('rejects a protected request without the gateway role claim', async () => {
    fetchMock.mockResolvedValue(ownerResponse('ACTIVE'));

    await expect(guard.canActivate(makeContext({
      user: { userId: 'learner-1' },
      headers: { 'x-trace-id': 'trace-missing-role' },
    }))).rejects.toMatchObject({ status: 403 });
  });

  it('applies current-account authorization to private assessment, quiz, coach and assessment support routes', () => {
    for (const controller of [
      AssessmentAttemptController,
      AssessmentAuthoringController,
      AssessmentQuizController,
      AdminAssessmentSupportController,
      PracticeCoachController,
    ]) {
      expect(Reflect.getMetadata(GUARDS_METADATA, controller)).toContain(ActiveAccountGuard);
    }
  });

  it('applies current-account authorization to every authenticated Foundation and retrieval-definition route', () => {
    const foundationMethods = Object.getOwnPropertyNames(FoundationController.prototype)
      .filter((method) => method !== 'constructor');
    const authenticatedFoundationMethods = foundationMethods.filter((method) => {
      const guards = Reflect.getMetadata(GUARDS_METADATA, (FoundationController.prototype as any)[method]) as unknown[] | undefined;
      return guards?.includes(AuthGuard) ?? false;
    });

    expect(authenticatedFoundationMethods.length).toBeGreaterThan(0);
    for (const method of authenticatedFoundationMethods) {
      expect(Reflect.getMetadata(GUARDS_METADATA, (FoundationController.prototype as any)[method]), method).toContain(ActiveAccountGuard);
    }
    expect(Reflect.getMetadata(GUARDS_METADATA, (FoundationController.prototype as any).publicLearningJourney) ?? [])
      .not.toContain(ActiveAccountGuard);

    for (const method of ['list', 'create', 'publish']) {
      expect(Reflect.getMetadata(GUARDS_METADATA, (RetrievalDefinitionController.prototype as any)[method]), method).toContain(ActiveAccountGuard);
    }
  });

  it('applies current-account authorization to admin DLQ, pilot metrics, and support routes', () => {
    expect(Reflect.getMetadata(GUARDS_METADATA, DlqController)).toEqual([AuthGuard, RoleGuard, ActiveAccountGuard]);
    expect(Reflect.getMetadata(MODULE_METADATA.PROVIDERS, DlqModule)).toContain(ActiveAccountGuard);
    expect(Reflect.getMetadata(GUARDS_METADATA, PilotMetricsController)).toEqual([AuthGuard, AdminGuard, ActiveAccountGuard]);
    expect(Reflect.getMetadata(MODULE_METADATA.PROVIDERS, MetricsModule)).toContain(ActiveAccountGuard);

    for (const method of [
      'getAdminSupportEvidence',
      'adminReconcileEnrollment',
      'adminRestoreEnrollment',
      'adminRevokeEnrollment',
      'adminReconcileCompletion',
    ]) {
      expect(Reflect.getMetadata(GUARDS_METADATA, (LearningController.prototype as any)[method]), method)
        .toEqual([AdminGuard, ActiveAccountGuard]);
    }
  });

  it.each([
    ['Auth returns a server error', () => new Response('', { status: 503 })],
    ['Auth transport fails', () => Promise.reject(new Error('connection failed'))],
    ['Auth response omits the owner ID', () => new Response(JSON.stringify({ success: true, data: { status: 'ACTIVE' } }), { status: 200 })],
    ['Auth response omits account status', () => new Response(JSON.stringify({ success: true, data: { id: 'learner-1' } }), { status: 200 })],
    ['Auth response omits role without a gateway role', () => new Response(JSON.stringify({ success: true, code: 200, data: { id: 'learner-1', status: 'ACTIVE' } }), { status: 200 })],
    ['Auth response has an unrecognized role without a gateway role', () => ownerResponse('ACTIVE', 'learner-1', 200, 'SUPPORT')],
    ['Auth envelope code disagrees with HTTP status', () => ownerResponse('ACTIVE', 'learner-1', 201)],
    ['Auth envelope omits code', () => new Response(JSON.stringify({ success: true, data: { id: 'learner-1', status: 'ACTIVE' } }), { status: 200 })],
    ['Auth response has an unknown account status', () => ownerResponse('DELETED')],
    ['Auth response is not a successful envelope', () => new Response(JSON.stringify({ success: false, code: 200, data: { id: 'learner-1', status: 'ACTIVE' } }), { status: 200 })],
  ])('fails closed when %s', async (_scenario, responseFactory) => {
    fetchMock.mockImplementation(() => responseFactory());

    let thrown: unknown;
    try {
      await guard.canActivate(makeContext({ user: { userId: 'learner-1' }, headers: { 'x-trace-id': 'trace-unavailable' } }));
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(HttpException);
    expect((thrown as HttpException).getStatus()).toBe(503);
    expect((thrown as HttpException).getResponse()).toMatchObject({ code: 503, trace_id: 'trace-unavailable' });
  });

  it('rejects an Auth response for a different user and a missing identity', async () => {
    fetchMock.mockResolvedValue(ownerResponse('ACTIVE', 'different-user'));

    let mismatchedOwner: unknown;
    try {
      await guard.canActivate(makeContext({ user: { userId: 'learner-1' }, headers: { 'x-trace-id': 'trace-mismatch' } }));
    } catch (error) {
      mismatchedOwner = error;
    }
    expect(mismatchedOwner).toBeInstanceOf(HttpException);
    expect((mismatchedOwner as HttpException).getStatus()).toBe(503);

    let missingIdentity: unknown;
    try {
      await guard.canActivate(makeContext({ headers: { 'x-trace-id': 'trace-no-identity' } }));
    } catch (error) {
      missingIdentity = error;
    }
    expect(missingIdentity).toBeInstanceOf(HttpException);
    expect((missingIdentity as HttpException).getStatus()).toBe(401);
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it('keeps transport diagnostics free of the raw exception and account identity', async () => {
    const warning = vi.spyOn(logger, 'warn').mockImplementation(() => {});
    fetchMock.mockRejectedValue(new Error('provider-token=fixture-secret learner-1'));
    try {
      await expect(assertActiveLearningActor({ userId: 'learner-1', userRole: 'LEARNER', traceId: 'trace-safe-auth' }, true))
        .rejects.toMatchObject({ status: 503 });
      expect(warning).toHaveBeenCalledWith({ event: 'learning.active_account_check_failed', traceId: 'trace-safe-auth' },
        'Learning active-account check failed');
      expect(JSON.stringify(warning.mock.calls)).not.toContain('fixture-secret');
      expect(JSON.stringify(warning.mock.calls)).not.toContain('learner-1');
    } finally {
      warning.mockRestore();
    }
  });
});

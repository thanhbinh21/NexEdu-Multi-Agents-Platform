import 'reflect-metadata';
import { afterEach, describe, expect, it } from 'vitest';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import { Reflector } from '@nestjs/core';
import { createInternalToken, InternalGuard, INTERNAL_SCOPES_METADATA_KEY, ServiceTokenGuard } from '@lms/nestjs-common';
import {
  InternalAssessmentQuizController,
  InternalAssessmentVersionController,
  InternalGoalPackProducerController,
} from '../../src/modules/assessment/assessment.controller.js';
import { RetrievalDefinitionController } from '../../src/modules/roadmap-knowledge/knowledge/retrieval-definition.controller.js';
import { LearningController } from '../../src/modules/learning/learning.controller.js';
import { OperationsMetricsController } from '../../src/infrastructure/observability/operations-metrics.controller.js';
import { AgentOwnerController } from '../../src/modules/agent-owner/agent-owner.controller.js';

const uncoveredInternalHandlers = [
  ['assessment version read', InternalAssessmentVersionController, 'getAssessmentVersion', 'learning:assessment:read'],
  ['goal-pack producer preflight', InternalGoalPackProducerController, 'preflight', 'learning:producer:preflight'],
  ['quiz status read', InternalAssessmentQuizController, 'checkQuizPassed', 'learning:quiz:check'],
  ['quiz regrade', InternalAssessmentQuizController, 'regradeAttempt', 'learning:quiz:regrade'],
  ['retrieval definition read', RetrievalDefinitionController, 'getInternal', 'learning:retrieval-definition:read'],
  ['certificate revocation', LearningController, 'revokeCertificate', 'learning:certificate:revoke'],
  ['course completion read', LearningController, 'internalGetCourseCompletion', 'learning:completion:read'],
  ['lesson completion read', LearningController, 'internalCheckLessonCompletion', 'learning:completion:read'],
  ['enrollment revocation', LearningController, 'internalRevokeEnrollment', 'learning:enrollment:revoke'],
  ['completion reconciliation', LearningController, 'internalReconcileCompletion', 'learning:completion:reconcile'],
  ['outbox metrics read', OperationsMetricsController, 'outbox', 'learning:ops-metrics:read'],
] as const;

const previousEnv = {
  secret: process.env.INTERNAL_SERVICE_SECRET,
  scopes: process.env.INTERNAL_SERVICE_SCOPES,
  callers: process.env.INTERNAL_SERVICE_CALLERS,
  requireScopedToken: process.env.INTERNAL_REQUIRE_SCOPED_TOKEN,
};

afterEach(() => {
  if (previousEnv.secret === undefined) delete process.env.INTERNAL_SERVICE_SECRET;
  else process.env.INTERNAL_SERVICE_SECRET = previousEnv.secret;
  if (previousEnv.scopes === undefined) delete process.env.INTERNAL_SERVICE_SCOPES;
  else process.env.INTERNAL_SERVICE_SCOPES = previousEnv.scopes;
  if (previousEnv.callers === undefined) delete process.env.INTERNAL_SERVICE_CALLERS;
  else process.env.INTERNAL_SERVICE_CALLERS = previousEnv.callers;
  if (previousEnv.requireScopedToken === undefined) delete process.env.INTERNAL_REQUIRE_SCOPED_TOKEN;
  else process.env.INTERNAL_REQUIRE_SCOPED_TOKEN = previousEnv.requireScopedToken;
});

describe('Learning internal route scopes', () => {
  it.each(uncoveredInternalHandlers)('requires scope for %s', (_name, controller, method, scope) => {
    const handler = controller.prototype[method];
    const reflector = new Reflector();
    const request = {
      headers: {
        'x-internal-secret': 'learning-scope-test-secret',
        'x-internal-call': 'learning-service',
        'x-internal-token': createInternalToken('learning-service', 'learning-scope-test-secret'),
      },
    };
    const context = {
      getHandler: () => handler,
      getClass: () => controller,
      switchToHttp: () => ({ getRequest: () => request }),
    } as any;

    process.env.INTERNAL_SERVICE_SECRET = 'learning-scope-test-secret';
    process.env.INTERNAL_SERVICE_SCOPES = JSON.stringify({ 'learning-service': [scope] });
    delete process.env.INTERNAL_REQUIRE_SCOPED_TOKEN;

    expect(reflector.getAllAndOverride(INTERNAL_SCOPES_METADATA_KEY, [handler, controller])).toEqual([scope]);
    expect(new InternalGuard(reflector).canActivate(context)).toBe(true);
  });

  it('adds the scoped internal-secret guard alongside signed service authentication for Owner routes', () => {
    const handler = AgentOwnerController.prototype.receipt;
    const reflector = new Reflector();
    const request = { headers: {
      'x-internal-secret': 'owner-test-secret', 'x-internal-call': 'ai-service',
      'x-internal-token': createInternalToken('ai-service', 'owner-test-secret'),
    } };
    const context = { getHandler: () => handler, getClass: () => AgentOwnerController,
      switchToHttp: () => ({ getRequest: () => request }) } as any;
    process.env.INTERNAL_SERVICE_SECRET = 'owner-test-secret';
    process.env.INTERNAL_SERVICE_CALLERS = 'ai-service';
    process.env.INTERNAL_SERVICE_SCOPES = JSON.stringify({ 'ai-service': ['agent-owner:receipt'] });

    expect(Reflect.getMetadata(GUARDS_METADATA, AgentOwnerController)).toContain(ServiceTokenGuard);
    expect(Reflect.getMetadata(GUARDS_METADATA, AgentOwnerController)).toContain(InternalGuard);
    expect(reflector.getAllAndOverride(INTERNAL_SCOPES_METADATA_KEY, [handler, AgentOwnerController])).toEqual(['agent-owner:receipt']);
    expect(new InternalGuard(reflector).canActivate(context)).toBe(true);

    delete request.headers['x-internal-secret'];
    expect(() => new InternalGuard(reflector).canActivate(context)).toThrow();
  });
});

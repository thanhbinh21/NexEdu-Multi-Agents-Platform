// Development-only HTTP entry: keep production guards; never start messaging workers.
import '../dist/infrastructure/runtime/load-env.js';
import 'reflect-metadata';
import { NestFactory, HttpAdapterHost } from '@nestjs/core';
import helmet from 'helmet';
import { json } from 'express';
import { createInterface } from 'node:readline';
import { createDrainMiddleware, DrainInterceptor, DrainTracker } from '@lms/nestjs-common';
import { AppModule } from '../dist/app.module.js';
import { LearningExceptionFilter } from '../dist/common/filters/learning-exception.filter.js';
import { ResponseStatusInterceptor } from '../dist/common/http.js';
import { resolveAgentQualificationPolicy } from '../dist/modules/agent-owner/facade/qualification-guard.js';
import { resolveDevelopmentTarget, verifyDevelopmentTarget } from '../../../scripts/lib/development-targets.mjs';

const qualificationPolicy = resolveAgentQualificationPolicy(
  process.env.NEXEDU_AGENT_QUALIFICATION_POLICY_JSON,
  process.env.NEXEDU_AI_QUALIFICATION_MANIFEST_JSON,
);
if (qualificationPolicy) process.env.NEXEDU_AGENT_QUALIFICATION_POLICY_JSON = JSON.stringify(qualificationPolicy);
if (process.env.NODE_ENV !== 'development' || !qualificationPolicy) {
  throw new Error('PREFLIGHT_QUALIFICATION_POLICY_REQUIRED');
}
const target = resolveDevelopmentTarget('learning');
await verifyDevelopmentTarget(target);
if (process.env.DATABASE_URL !== target.connectionString) throw new Error('PREFLIGHT_TARGET_MISMATCH');
const app = await NestFactory.create(AppModule, { logger: false, abortOnError: false });
const drain = app.get(DrainTracker);
const qualificationManifest = JSON.parse(process.env.NEXEDU_AI_QUALIFICATION_MANIFEST_JSON || '{}');
if (qualificationManifest.draftOnlyIntegration === true && qualificationManifest.mode === 'CHECK') {
  const { AgentOwnerService } = await import('../dist/modules/agent-owner/agent-owner.service.js');
  const { AgentAiClient } = await import('../dist/modules/agent-owner/clients/ai-service-client.js');
  const owners = app.get(AgentOwnerService, { strict: false });
  const ai = app.get(AgentAiClient, { strict: false });
  const requestIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu;
  let diagnosticCount = 0;
  const diagnosticCode = error => typeof error?.code === 'string' && /^[A-Z][A-Z0-9_]{1,63}$/u.test(error.code)
    ? error.code : 'UNAVAILABLE';
  const diagnosticId = value => typeof value === 'string' && requestIdPattern.test(value) ? value : undefined;
  const emitDiagnostic = details => {
    if (diagnosticCount >= 16) return;
    diagnosticCount++;
    process.stderr.write(JSON.stringify({ event: 'MVP_PREFLIGHT_LEARNING_DIAGNOSTIC', ...details }) + '\n');
  };
  const originalAiRequest = ai.request.bind(ai);
  ai.request = async input => {
    try { return await originalAiRequest(input); }
    catch (error) {
      const pathKind = typeof input.path === 'string' && input.path.endsWith('/control-context')
        ? 'OPERATOR_CONTROL_CONTEXT' : 'AI_SERVICE_REQUEST';
      emitDiagnostic({ phase: pathKind, method: ['GET', 'POST', 'DELETE'].includes(input.method) ? input.method : 'UNKNOWN',
        ...(diagnosticId(input.requestId) ? { requestId: diagnosticId(input.requestId) } : {}),
        ...(diagnosticId(input.actor?.traceId) ? { traceId: diagnosticId(input.actor.traceId) } : {}),
        ...(input.purpose === 'ai:operator:use' ? { purpose: input.purpose } : {}),
        ...(input.scope === 'ai:operator:use' ? { scope: input.scope } : {}), code: diagnosticCode(error),
        ...(Number.isInteger(error?.statusCode) && error.statusCode >= 400 && error.statusCode <= 599
          ? { statusCode: error.statusCode } : {}) });
      throw error;
    }
  };
  const originalInvalidate = owners.invalidate.bind(owners);
  owners.invalidate = async (intent, input) => {
    try { return await originalInvalidate(intent, input); }
    catch (error) {
      emitDiagnostic({ phase: 'OWNER_INVALIDATE', ...(diagnosticId(input?.requestId) ? { requestId: diagnosticId(input.requestId) } : {}),
        ...(diagnosticId(input?.taskId) ? { taskId: diagnosticId(input.taskId) } : {}),
        ...(diagnosticId(input?.operationId) ? { operationId: diagnosticId(input.operationId) } : {}),
        ...(input?.action === 'FEEDBACK' || input?.action === 'NEW_PROPOSAL' ? { action: input.action } : {}),
        ...(Number.isSafeInteger(input?.expectedTaskRevision) ? { expectedTaskRevision: input.expectedTaskRevision } : {}),
        ...(Number.isSafeInteger(input?.proposalRevision) ? { proposalRevision: input.proposalRevision } : {}),
        ...(Number.isSafeInteger(input?.controlEpoch) ? { controlEpoch: input.controlEpoch } : {}), code: diagnosticCode(error) });
      throw error;
    }
  };
}
app.use(createDrainMiddleware(drain));
app.useGlobalInterceptors(app.get(DrainInterceptor));
for (const [route, limit] of [['/api/my-roadmaps', '512kb'], ['/api/roadmap-intelligence', '128kb'],
  ['/api/learning-operator', '16kb'], ['/api/learning-companion', '16kb']]) {
  app.use(route, (req, res, next) => json({ limit, strict: true })(req, res, error => {
    if (!error) return next();
    const status = error.type === 'entity.too.large' ? 413 : error.type === 'entity.parse.failed' ? 400 : 0;
    if (!status) return next(error);
    return res.status(status).json({ success: false, code: status,
      message: 'Yêu cầu không hợp lệ. Hãy kiểm tra và thử lại.', data: null, trace_id: '' });
  }));
}
app.use(helmet());
app.enableCors({ origin: process.env.CORS_ORIGIN || 'http://localhost:3000', credentials: true });
app.useGlobalFilters(new LearningExceptionFilter(app.get(HttpAdapterHost)));
app.useGlobalInterceptors(new ResponseStatusInterceptor(app.get(HttpAdapterHost)));
await app.listen(3006, process.env.NEXEDU_DEV_LOOPBACK_ONLY === 'true' ? '127.0.0.1' : '0.0.0.0');
process.stdout.write(JSON.stringify({ event: 'MVP_PREFLIGHT_LEARNING_READY', port: 3006,
  mode: 'INFERENCE_ONLY', ownerPolicyApply: process.env.NEXEDU_OPERATOR_ALLOW_APPLY === 'true', messagingStarted: false }) + '\n');
const stopInput = createInterface({ input: process.stdin, crlfDelay: Infinity });
let stopPromise;
function gracefulStop(reason) {
  if (stopPromise) return stopPromise;
  stopPromise = (async () => {
    await drain.beginDrain();
    const drained = await drain.waitForDrain(18_000);
    await app.close();
    stopInput.close();
    const exitCode = drained ? 0 : 1;
    await new Promise(resolve => process.stdout.write(JSON.stringify({ event: 'MVP_PREFLIGHT_LEARNING_STOPPED', reason, drained }) + '\n', resolve));
    process.exit(exitCode);
  })();
  return stopPromise;
}
stopInput.on('line', line => { if (line === 'STOP') void gracefulStop('STOP_PIPE').catch(() => { process.exitCode = 1; }); });
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => {
  void gracefulStop(signal).catch(() => { process.exitCode = 1; });
});

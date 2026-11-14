// Development-only HTTP entry: keep production guards; never start messaging workers.
import '../dist/infrastructure/runtime/load-env.js';
import 'reflect-metadata';
import { NestFactory, HttpAdapterHost } from '@nestjs/core';
import helmet from 'helmet';
import { json } from 'express';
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
await app.listen(3006, '0.0.0.0');
process.stdout.write(JSON.stringify({ event: 'MVP_PREFLIGHT_LEARNING_READY', port: 3006,
  mode: 'INFERENCE_ONLY', ownerPolicyApply: process.env.NEXEDU_OPERATOR_ALLOW_APPLY === 'true', messagingStarted: false }) + '\n');
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, async () => {
  await drain.beginDrain();
  if (!await drain.waitForDrain(18_000)) process.exit(1);
  await app.close(); process.exit(0);
});

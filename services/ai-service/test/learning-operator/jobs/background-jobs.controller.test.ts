import 'reflect-metadata';
import { HttpException } from '@nestjs/common';
import { GUARDS_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { describe, expect, it, vi } from 'vitest';
import { INTERNAL_SCOPES_METADATA_KEY, InternalGuard, SERVICE_PURPOSE_METADATA_KEY, SERVICE_SCOPES_METADATA_KEY,
  ServiceTokenGuard } from '@lms/nestjs-common';
import { BackgroundJobsController } from '../../../src/learning-operator/jobs/background-jobs.controller.js';

describe('BackgroundJobsController replay boundary', () => {
  it('registers a replay-only route with both guards and dedicated scope/purpose', () => {
    const guards = Reflect.getMetadata(GUARDS_METADATA, BackgroundJobsController) as unknown[];
    expect(Reflect.getMetadata(PATH_METADATA, BackgroundJobsController)).toBe('internal/ai/background-jobs');
    expect(Reflect.getMetadata(PATH_METADATA, BackgroundJobsController.prototype.replay)).toBe(':id/replay');
    expect(guards).toContain(ServiceTokenGuard);
    expect(guards).toContain(InternalGuard);
    expect(Reflect.getMetadata(SERVICE_SCOPES_METADATA_KEY, BackgroundJobsController)).toEqual(['ai:jobs:replay']);
    expect(Reflect.getMetadata(SERVICE_PURPOSE_METADATA_KEY, BackgroundJobsController)).toBe('ai-background-job-replay');
    expect(Reflect.getMetadata(INTERNAL_SCOPES_METADATA_KEY, BackgroundJobsController)).toEqual(['ai:jobs:replay']);
  });

  it('rejects a missing Admin bearer proof before calling recovery', async () => {
    const recovery = { replay: vi.fn() };
    const controller = new BackgroundJobsController(recovery as never);
    await expect(controller.replay('11111111-1111-4111-8111-111111111111', {}, { headers: { 'x-trace-id': 'trace-test' } }))
      .rejects.toBeInstanceOf(HttpException);
    expect(recovery.replay).not.toHaveBeenCalled();
  });
});

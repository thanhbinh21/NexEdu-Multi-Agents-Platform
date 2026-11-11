import { describe, expect, it } from 'vitest';
import { BackgroundJobDispatcherService } from '../../../src/learning-operator/jobs/background-job-dispatcher.service.js';

describe('inactive AI background dispatcher', () => {
  it('has no startup hook that could schedule work before cutover', () => {
    expect(BackgroundJobDispatcherService.prototype).not.toHaveProperty('onModuleInit');
  });
});

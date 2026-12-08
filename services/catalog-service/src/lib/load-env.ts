import { loadLocalEnv } from '@lms/env-validator';

if (process.env.NODE_ENV !== 'test' && !process.env.VITEST) {
  loadLocalEnv();
}

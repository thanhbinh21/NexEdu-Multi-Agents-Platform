import { loadLocalEnv } from '@lms/env-validator';

export { loadLocalEnv };

if (process.env.NODE_ENV !== 'test' && !process.env.VITEST) {
  loadLocalEnv();
}

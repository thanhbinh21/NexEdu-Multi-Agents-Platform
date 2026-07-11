import { defineConfig } from 'vitest/config';

/**
 * Smoke / contract checks against a running stack (Gateway + services).
 * Does not run as part of turbo unit tests.
 */
export default defineConfig({
  test: {
    include: ['tests/integration/**/*.test.ts'],
    testTimeout: 15_000,
    hookTimeout: 15_000,
  },
});

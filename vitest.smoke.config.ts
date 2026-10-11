import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

const repositoryRoot = fileURLToPath(new URL('.', import.meta.url));

export default defineConfig({
  resolve: {
    alias: { '@': `${repositoryRoot}apps/web-client/src` },
  },
  test: {
    include: ['tests/integration/**/*.test.ts'],
    testTimeout: 10_000,
    environment: 'node',
  },
});

import { defineConfig, devices } from '@playwright/test';
import { loadDevelopmentIdentityEnv, resolveDevelopmentIdentities } from '../../scripts/lib/development-identities.cjs';
loadDevelopmentIdentityEnv();
resolveDevelopmentIdentities();

const baseURL = process.env.E2E_BASE_URL || 'http://localhost:3000';
const disableArtifacts = process.env.E2E_DISABLE_ARTIFACTS === 'true';

export default defineConfig({
  testDir: '.',
  // Frozen one-time M5 v4 evidence runner; its ledger/fixture must not be replayed.
  testIgnore: ['**/m5-ai-development.spec.ts'],
  globalSetup: './global-setup.ts',
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  preserveOutput: disableArtifacts ? 'never' : 'always',
  reporter: process.env.CI ? [['line'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL,
    trace: disableArtifacts ? 'off' : 'retain-on-failure',
    screenshot: disableArtifacts ? 'off' : 'only-on-failure',
    video: disableArtifacts ? 'off' : 'retain-on-failure',
    ...devices['Desktop Chrome'],
  },
  webServer: process.env.E2E_START_WEB === 'true'
    ? {
        command: 'pnpm dev:web',
        url: baseURL,
        reuseExistingServer: !process.env.CI,
        timeout: 120_000,
      }
    : undefined,
});

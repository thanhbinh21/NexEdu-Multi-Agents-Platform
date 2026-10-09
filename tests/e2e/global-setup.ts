import { spawnSync } from 'node:child_process';

const m64FixtureEnvNames = [
  'M6_4_CREATOR_COURSE_ID',
  'M6_4_EXISTING_LEARNER_ID',
  'M6_4_OLD_COURSE_VERSION_ID',
  'M6_4_PRIVATE_MEDIA_ASSET_ID',
];

export default function globalSetup() {
  if (
    process.env.E2E_SKIP_SEED !== 'true' &&
    m64FixtureEnvNames.some((name) => process.env[name]?.trim())
  ) {
    throw new Error('M6-4 fixture IDs require E2E_SKIP_SEED=true. Refusing to reset development data.');
  }

  const gate = spawnSync(process.execPath, ['scripts/assert-development-env.mjs', '--connect'], {
    cwd: process.cwd(),
    stdio: 'inherit',
    env: process.env,
  });
  if (gate.status !== 0) {
    throw new Error(`Development E2E target gate failed with exit code ${gate.status ?? 1}.`);
  }

  if (process.env.E2E_SKIP_SEED === 'true') return;

  const command = process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm';
  const result = spawnSync(command, ['dev:seed', '--', '--reset-runtime'], {
    cwd: process.cwd(),
    stdio: 'inherit',
    env: { ...process.env, NODE_ENV: 'development', NEXEDU_SEED_RESET_RUNTIME: 'true' },
    shell: process.platform === 'win32',
  });
  if (result.status !== 0) {
    throw new Error(`Development E2E seed failed with exit code ${result.status ?? 1}.`);
  }
}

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
}

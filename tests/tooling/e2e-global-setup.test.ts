import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('node:child_process', () => ({
  spawnSync: vi.fn(() => ({ status: 0, error: undefined })),
}));

import { spawnSync } from 'node:child_process';
import globalSetup from '../../tests/e2e/global-setup.js';

describe('E2E development setup', () => {
  const original = new Map<string, string | undefined>();
  const keys = ['E2E_SKIP_SEED', 'M6_4_CREATOR_COURSE_ID', 'M6_4_EXISTING_LEARNER_ID', 'M6_4_OLD_COURSE_VERSION_ID', 'M6_4_PRIVATE_MEDIA_ASSET_ID'];

  beforeEach(() => {
    original.clear();
    for (const key of keys) { original.set(key, process.env[key]); delete process.env[key]; }
    vi.mocked(spawnSync).mockClear();
    vi.mocked(spawnSync).mockReturnValue({ status: 0, error: undefined } as never);
  });

  afterEach(() => {
    for (const key of keys) {
      const value = original.get(key);
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
  });

  it('checks development target without automatically seeding or resetting application data', () => {
    globalSetup();

    expect(spawnSync).toHaveBeenCalledOnce();
    expect(spawnSync).toHaveBeenCalledWith(process.execPath, ['scripts/assert-development-env.mjs', '--connect'], expect.any(Object));
    expect(vi.mocked(spawnSync).mock.calls.flatMap((call) => call[1] as string[])).not.toContain('dev:seed');
  });
});

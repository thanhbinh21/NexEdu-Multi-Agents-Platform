import { describe, expect, it } from 'vitest';
import { createResearchFreezeManifestV2 } from '../../src/research/research-freeze-manifest-v2.js';

const input = {
  sourceRevision: 'a'.repeat(40),
  pnpmLockChecksum: 'b'.repeat(64),
  runtimeCaseBundleChecksum: 'c'.repeat(64),
  runtimeSplitBundleChecksum: 'd'.repeat(64),
  evaluationSeedCommitment: 'e'.repeat(64),
  evaluationOracleCommitment: 'f'.repeat(64),
  evaluationCustodianRole: 'USER_RESEARCHER' as const,
};

describe('research freeze manifest v2', () => {
  it('freezes source, dependency, case, tool, output, scorer, split, and D0 revisions deterministically', () => {
    const first = createResearchFreezeManifestV2(input);
    const second = createResearchFreezeManifestV2(input);
    expect(first).toEqual(second);
    expect(first).toMatchObject({
      schemaVersion: 2,
      sourceRevision: input.sourceRevision,
      runtimeCaseBundleChecksum: input.runtimeCaseBundleChecksum,
      runtimeSplitBundleChecksum: input.runtimeSplitBundleChecksum,
      toolSchemaRevision: 'research-read-tools-v2.2',
    });
    expect(first.manifestChecksum).toMatch(/^[a-f0-9]{64}$/);
  });

  it('refuses an unfrozen source label or malformed artifact checksum', () => {
    expect(() => createResearchFreezeManifestV2({ ...input, sourceRevision: 'dirty-worktree' })).toThrow(/sourceRevision/i);
    expect(() => createResearchFreezeManifestV2({ ...input, runtimeSplitBundleChecksum: 'not-a-checksum' })).toThrow(/checksum/i);
  });
});

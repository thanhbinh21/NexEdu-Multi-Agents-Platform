import { checksumResearchArtifact } from './research-contract-v2.js';
import { RESEARCH_READ_TOOL_SCHEMA_REVISION_V2 } from './research-read-tools-v2.js';

export type ResearchFreezeManifestV2 = {
  schemaVersion: 2;
  sourceRevision: string;
  pnpmLockChecksum: string;
  runtimeCaseBundleChecksum: string;
  runtimeSplitBundleChecksum: string;
  caseSchemaRevision: 'research-case-v2';
  toolSchemaRevision: typeof RESEARCH_READ_TOOL_SCHEMA_REVISION_V2;
  outputSchemaRevision: 'research-output-v2.1';
  scorerRevision: 'research-scorer-v2.1';
  splitRevision: 'research-split-v2.1';
  d0Revision: 'd0-v2.1';
  manifestChecksum: string;
};

function assertChecksum(value: string, field: string): void {
  if (!/^[a-f0-9]{64}$/.test(value)) throw new Error(`${field} must be a SHA-256 checksum`);
}

/** A manifest can only be emitted after runtime cases and their split exist. */
export function createResearchFreezeManifestV2(input: {
  sourceRevision: string;
  pnpmLockChecksum: string;
  runtimeCaseBundleChecksum: string;
  runtimeSplitBundleChecksum: string;
}): ResearchFreezeManifestV2 {
  if (!/^[a-f0-9]{40}$/.test(input.sourceRevision)) {
    throw new Error('sourceRevision must be a clean Git commit SHA');
  }
  assertChecksum(input.pnpmLockChecksum, 'pnpmLockChecksum');
  assertChecksum(input.runtimeCaseBundleChecksum, 'runtimeCaseBundleChecksum');
  assertChecksum(input.runtimeSplitBundleChecksum, 'runtimeSplitBundleChecksum');

  const content = {
    schemaVersion: 2 as const,
    ...input,
    caseSchemaRevision: 'research-case-v2' as const,
    toolSchemaRevision: RESEARCH_READ_TOOL_SCHEMA_REVISION_V2,
    outputSchemaRevision: 'research-output-v2.1' as const,
    scorerRevision: 'research-scorer-v2.1' as const,
    splitRevision: 'research-split-v2.1' as const,
    d0Revision: 'd0-v2.1' as const,
  };
  return { ...content, manifestChecksum: checksumResearchArtifact(content) };
}

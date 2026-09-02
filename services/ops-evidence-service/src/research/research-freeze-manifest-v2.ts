import { checksumResearchArtifact, RESEARCH_CONTRACT_SCHEMA_REVISION_V2 } from './research-contract-v2.js';
import { RESEARCH_READ_TOOL_SCHEMA_REVISION_V2 } from './research-read-tools-v2.js';

export type ResearchFreezeManifestV2 = {
  schemaVersion: 2;
  sourceRevision: string;
  pnpmLockChecksum: string;
  runtimeCaseBundleChecksum: string;
  runtimeSplitBundleChecksum: string;
  caseSchemaRevision: 'research-case-v2';
  contractRevision: typeof RESEARCH_CONTRACT_SCHEMA_REVISION_V2;
  toolSchemaRevision: typeof RESEARCH_READ_TOOL_SCHEMA_REVISION_V2;
  outputSchemaRevision: 'research-output-v2.2';
  scorerRevision: 'research-scorer-v2.2';
  splitRevision: 'research-split-v2.2';
  d0Revision: 'd0-v2.2';
  evaluationSeedCommitment: string;
  evaluationOracleCommitment: string;
  evaluationCustodianRole: 'USER_RESEARCHER';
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
  evaluationSeedCommitment: string;
  evaluationOracleCommitment: string;
  evaluationCustodianRole: 'USER_RESEARCHER';
}): ResearchFreezeManifestV2 {
  if (!/^[a-f0-9]{40}$/.test(input.sourceRevision)) {
    throw new Error('sourceRevision must be a clean Git commit SHA');
  }
  assertChecksum(input.pnpmLockChecksum, 'pnpmLockChecksum');
  assertChecksum(input.runtimeCaseBundleChecksum, 'runtimeCaseBundleChecksum');
  assertChecksum(input.runtimeSplitBundleChecksum, 'runtimeSplitBundleChecksum');
  assertChecksum(input.evaluationSeedCommitment, 'evaluationSeedCommitment');
  assertChecksum(input.evaluationOracleCommitment, 'evaluationOracleCommitment');
  if (input.evaluationCustodianRole !== 'USER_RESEARCHER') throw new Error('evaluationCustodianRole must be USER_RESEARCHER');

  const content = {
    schemaVersion: 2 as const,
    ...input,
    caseSchemaRevision: 'research-case-v2' as const,
    contractRevision: RESEARCH_CONTRACT_SCHEMA_REVISION_V2,
    toolSchemaRevision: RESEARCH_READ_TOOL_SCHEMA_REVISION_V2,
    outputSchemaRevision: 'research-output-v2.2' as const,
    scorerRevision: 'research-scorer-v2.2' as const,
    splitRevision: 'research-split-v2.2' as const,
    d0Revision: 'd0-v2.2' as const,
  };
  return { ...content, manifestChecksum: checksumResearchArtifact(content) };
}

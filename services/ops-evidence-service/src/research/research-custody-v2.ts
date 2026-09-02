import { checksumResearchArtifact } from './research-contract-v2.js';

export type EvaluationCustodyCommitmentV2 = {
  schemaVersion: 2;
  custodyRevision: 'research-custody-v2.2';
  custodianRole: 'USER_RESEARCHER';
  seedCommitment: string;
  oracleCommitment: string;
  accessLog: Array<{ action: 'SEALED' | 'UNLOCKED'; actorRole: 'USER_RESEARCHER'; at: string }>;
};

/** Keeps held-out seed/oracle material outside tracked treatment code. Only
 * commitments and a minimal access log are serializable into the repository. */
export function createEvaluationCustodyCommitmentV2(input: {
  seed: unknown;
  oracle: unknown;
  sealedAt: string;
}): EvaluationCustodyCommitmentV2 {
  if (Number.isNaN(new Date(input.sealedAt).getTime())) throw new Error('sealedAt must be an ISO timestamp');
  return {
    schemaVersion: 2,
    custodyRevision: 'research-custody-v2.2',
    custodianRole: 'USER_RESEARCHER',
    seedCommitment: checksumResearchArtifact({ purpose: 'EVALUATION_SEED', value: input.seed }),
    oracleCommitment: checksumResearchArtifact({ purpose: 'EVALUATION_ORACLE', value: input.oracle }),
    accessLog: [{ action: 'SEALED', actorRole: 'USER_RESEARCHER', at: input.sealedAt }],
  };
}


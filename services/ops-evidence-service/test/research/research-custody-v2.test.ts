import { describe, expect, it } from 'vitest';
import { createEvaluationCustodyCommitmentV2 } from '../../src/research/research-custody-v2.js';

describe('evaluation custody v2.2', () => {
  it('stores only commitments and user/researcher access metadata', () => {
    const commitment = createEvaluationCustodyCommitmentV2({
      seed: { private: 'held-out-seed' }, oracle: { answer: 'private-oracle' }, sealedAt: '2026-08-28T10:00:00.000Z',
    });
    expect(commitment.seedCommitment).toMatch(/^[a-f0-9]{64}$/);
    expect(commitment.oracleCommitment).toMatch(/^[a-f0-9]{64}$/);
    expect(commitment.custodianRole).toBe('USER_RESEARCHER');
    expect(JSON.stringify(commitment)).not.toMatch(/held-out-seed|private-oracle/);
  });
});


import { describe, expect, it } from 'vitest';
import { KNOWLEDGE_FOUNDATION_DATASET } from '../../scripts/knowledge-foundation/dataset.js';
import { validateKnowledgeDataset } from '../../packages/types/src/knowledge-foundation-validation.js';

describe('production dataset shared integrity preflight', () => {
  it('uses the same validation policy as registry writes and import', () => {
    expect(validateKnowledgeDataset(KNOWLEDGE_FOUNDATION_DATASET)).toEqual([]);
  });
});

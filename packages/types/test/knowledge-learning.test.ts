import { describe, expect, it } from 'vitest';
import { mergeKnowledgeUnitIds, validateKnowledgeLearningPathCreateInput, validateKnowledgeReviewInput } from '../src/knowledge-learning.js';

describe('Knowledge Learning contracts', () => {
  it('accepts either a graph entry or explicit custom Units, never both', () => {
    const entry = validateKnowledgeLearningPathCreateInput({
      idempotencyKey: 'create-path-0001', title: 'Java Backend', entryNodeId: 'role.java-backend',
      graphRevision: 4, technology: 'Java', includeOptional: false, selectedChoices: {},
    });
    expect(entry.success).toBe(true);

    const custom = validateKnowledgeLearningPathCreateInput({
      idempotencyKey: 'create-path-0002', title: 'My SQL track', orderedUnitIds: ['unit.sql', 'unit.docker'],
    });
    expect(custom.success).toBe(true);

    expect(validateKnowledgeLearningPathCreateInput({
      idempotencyKey: 'create-path-0003', title: 'Invalid', entryNodeId: 'role.x', orderedUnitIds: ['unit.sql'],
    })).toMatchObject({ success: false });
  });

  it('rejects empty, duplicate, or malformed custom Unit lists', () => {
    expect(validateKnowledgeLearningPathCreateInput({ idempotencyKey: 'create-path-01', title: 'Empty', orderedUnitIds: [] })).toMatchObject({ success: false });
    expect(validateKnowledgeLearningPathCreateInput({ idempotencyKey: 'create-path-02', title: 'Duplicate', orderedUnitIds: ['unit.sql', 'unit.sql'] })).toMatchObject({ success: false });
    expect(validateKnowledgeLearningPathCreateInput({ idempotencyKey: 'x', title: 'Bad key', orderedUnitIds: ['unit.sql'] })).toMatchObject({ success: false });
  });

  it('flattens Module composition without duplicating shared Unit identities', () => {
    expect(mergeKnowledgeUnitIds(['unit.sql', 'unit.http'], ['unit.http', 'unit.testing']))
      .toEqual(['unit.sql', 'unit.http', 'unit.testing']);
  });

  it('accepts an objective answer or a bounded reflection and rejects ambiguous input', () => {
    expect(validateKnowledgeReviewInput({ idempotencyKey: 'review-0001', graphRevision: 4, questionId: 'q.sql-1', selectedOption: 0 }).success).toBe(true);
    expect(validateKnowledgeReviewInput({ idempotencyKey: 'review-0002', graphRevision: 4, questionId: 'q.sql-2', reflection: 'A transaction groups database operations.' }).success).toBe(true);
    expect(validateKnowledgeReviewInput({ idempotencyKey: 'review-0003', graphRevision: 4, questionId: 'q.sql-2', selectedOption: 0, reflection: 'both' })).toMatchObject({ success: false });
    expect(validateKnowledgeReviewInput({ idempotencyKey: 'short', graphRevision: 0, questionId: 'q.sql-1', selectedOption: -1 })).toMatchObject({ success: false });
  });
});

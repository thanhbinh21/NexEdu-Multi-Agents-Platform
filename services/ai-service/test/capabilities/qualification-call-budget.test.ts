import { describe, expect, it } from 'vitest';
import { QualificationCallBudget } from '../../src/capabilities/qualification-call-budget.js';

const request = (requestId: string, purpose: 'operator-decision' | 'companion-text' = 'operator-decision', resourceId = 'task-1') => ({
  requestId, purpose, resource: { kind: purpose === 'operator-decision' ? 'OPERATOR_TASK' : 'COMPANION_TURN', id: resourceId },
} as any);

describe('QualificationCallBudget', () => {
  it('shares exactly twelve physical calls across six decisions for one task', () => {
    const budget = new QualificationCallBudget({ maxPhysicalCalls: 12, maxOperatorCalls: 6, maxOperatorTools: 8, maxCompanionGenerationsPerTurn: 1 });
    for (let index = 1; index <= 6; index++) {
      budget.reserve(request(`decision-${index}`), 'COUNT_TOKENS');
      budget.reserve(request(`decision-${index}`), 'GENERATE');
    }
    expect(budget.physicalCalls).toBe(12);
    expect(() => budget.reserve(request('decision-7'), 'COUNT_TOKENS')).toThrow('QUALIFICATION_CALL_LIMIT');
    expect(budget.operatorBudget({ generationSlots: 4, readSlots: 3, toolSlots: 5, activeMs: 20_000 }))
      .toEqual({ generationSlots: 4, readSlots: 3, toolSlots: 5, activeMs: 20_000 });
  });
  it('stops duplicate phases for one resource and stops at the aggregate physical-call cap', () => {
    const budget = new QualificationCallBudget({ maxPhysicalCalls: 3,
      maxOperatorCalls: 6, maxOperatorTools: 8, maxCompanionGenerationsPerTurn: 1 });

    budget.reserve(request('turn-1', 'companion-text'), 'COUNT_TOKENS');
    budget.reserve(request('turn-1', 'companion-text'), 'GENERATE');
    budget.reserve(request('decision-1'), 'COUNT_TOKENS');
    expect(() => budget.reserve(request('turn-1', 'companion-text'), 'GENERATE')).toThrow('QUALIFICATION_CALL_LIMIT');
    expect(() => budget.reserve(request('decision-2'), 'COUNT_TOKENS')).toThrow('QUALIFICATION_CALL_LIMIT');
    expect(() => budget.reserve(request('decision-1'), 'GENERATE')).toThrow('QUALIFICATION_CALL_LIMIT');
    expect(budget.physicalCalls).toBe(3);
  });

  it('clamps only run-scoped Operator and Companion bounds', () => {
    const budget = new QualificationCallBudget({ maxPhysicalCalls: 180,
      maxOperatorCalls: 6, maxOperatorTools: 8, maxCompanionGenerationsPerTurn: 3 });

    expect(budget.operatorBudget({ generationSlots: 8, readSlots: 8, toolSlots: 12, activeMs: 120_000 }))
      .toEqual({ generationSlots: 6, readSlots: 8, toolSlots: 8, activeMs: 120_000 });
    expect(budget.companionGenerationLimit(3)).toBe(3);
  });

  it('accepts a Tranche A policy with one decision, one Companion generation and six aggregate calls', () => {
    const budget = new QualificationCallBudget({ maxPhysicalCalls: 6,
      maxOperatorCalls: 1, maxOperatorTools: 8, maxCompanionGenerationsPerTurn: 1 });
    expect(budget.operatorBudget({ generationSlots: 8, readSlots: 8, toolSlots: 12, activeMs: 120_000 }))
      .toEqual({ generationSlots: 1, readSlots: 8, toolSlots: 8, activeMs: 120_000 });
    expect(budget.companionGenerationLimit(3)).toBe(1);
  });

  it('does not allow a second request ID to consume one Operator decision allowance', () => {
    const budget = new QualificationCallBudget({ maxPhysicalCalls: 6,
      maxOperatorCalls: 1, maxOperatorTools: 8, maxCompanionGenerationsPerTurn: 1 });
    budget.reserve(request('decision-1'), 'COUNT_TOKENS');
    expect(() => budget.reserve(request('decision-2'), 'COUNT_TOKENS')).toThrow('QUALIFICATION_CALL_LIMIT');
    budget.reserve(request('decision-1'), 'GENERATE');
    expect(budget.physicalCalls).toBe(2);
  });
});

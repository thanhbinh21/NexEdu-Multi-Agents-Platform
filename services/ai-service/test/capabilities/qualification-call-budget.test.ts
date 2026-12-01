import { describe, expect, it } from 'vitest';
import { QualificationCallBudget } from '../../src/capabilities/qualification-call-budget.js';

const request = (requestId: string, purpose: 'operator-decision' | 'companion-text' = 'operator-decision', resourceId = 'task-1') => ({
  requestId, purpose, resource: { kind: purpose === 'operator-decision' ? 'OPERATOR_TASK' : 'COMPANION_TURN', id: resourceId },
} as any);

describe('QualificationCallBudget', () => {
  it.each(['research-text', 'career-intelligence', 'operator-decision'] as const)('bounds multiple compatible %s steps without a commercial ceiling', (purpose) => {
    const budget = new QualificationCallBudget({ maxPhysicalCalls: 2, maxGenerateCalls: 2, maxInputTokens: 100,
      maxOutputTokens: 100, maxOperatorCalls: 2, maxOperatorTools: 8, maxCompanionGenerationsPerTurn: 3, noRetry: true });
    const first = { requestId: 'first', purpose, resource: { id: 'same-owner-resource' } } as any;
    const usage = { inputTokens: 10, outputTokens: 5, usdMicros: 2000 };
    budget.reserve(first, 'GENERATE', usage, Date.now(), 'groq');
    budget.settle(first, 'GENERATE', usage, 'groq');
    budget.reserve({ ...first, requestId: 'second' }, 'GENERATE', usage, Date.now(), 'groq');
    expect(budget.physicalCalls).toBe(2);
    expect(() => budget.reserve({ ...first, requestId: 'third' }, 'GENERATE', usage, Date.now(), 'groq')).toThrow('QUALIFICATION_CALL_LIMIT');
    expect(() => budget.reserve(first, 'GENERATE', usage, Date.now(), 'groq')).toThrow('QUALIFICATION_CALL_LIMIT');
  });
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

  it('counts Groq benchmark generations against a zero-cost, no-retry budget', () => {
    const budget = new QualificationCallBudget({ maxPhysicalCalls: 14, maxGenerateCalls: 14, maxGroqGenerateCalls: 14,
      maxOperatorCalls: 6, maxOperatorTools: 8, maxCompanionGenerationsPerTurn: 1,
      maxInputTokens: 28_000, maxOutputTokens: 14_000, maxUsdMicros: 0, noRetry: true });
    const generation = { requestId: 'groq-1', purpose: 'career-intelligence' } as any;
    budget.reserve(generation, 'GENERATE', { inputTokens: 2_000, outputTokens: 1_000, usdMicros: 0 }, Date.now(), 'groq');
    budget.settle(generation, 'GENERATE', { inputTokens: 1_200, outputTokens: 300, usdMicros: 0 }, 'groq');

    expect(budget.snapshot()).toMatchObject({ calls: 1, generateCalls: 1, inputTokens: 1_200, outputTokens: 300, usdMicros: 0,
      providerPhaseCalls: { groqGenerateCalls: 1 } });
    expect(() => budget.reserve(generation, 'GENERATE', { inputTokens: 10, outputTokens: 10, usdMicros: 0 }, Date.now(), 'groq'))
      .toThrow('QUALIFICATION_CALL_LIMIT');
    expect(() => budget.reserve({ ...generation, requestId: 'groq-2' }, 'GENERATE',
      { inputTokens: 1, outputTokens: 1, usdMicros: 1 }, Date.now(), 'groq')).toThrow('QUALIFICATION_CALL_LIMIT');
    budget.markFreeProviderCostAnomaly();
    expect(budget.snapshot().freeProviderCostAnomaly).toBe(true);
    expect(() => budget.reserve({ ...generation, requestId: 'groq-3' }, 'GENERATE',
      { inputTokens: 1, outputTokens: 1, usdMicros: 0 }, Date.now(), 'groq')).toThrow('QUALIFICATION_CALL_LIMIT');
    const restored = new QualificationCallBudget({ maxPhysicalCalls: 14, maxGenerateCalls: 14, maxGroqGenerateCalls: 14,
      maxInputTokens: 28_000, maxOutputTokens: 14_000, maxUsdMicros: 0, noRetry: true,
      maxOperatorCalls: 1, maxOperatorTools: 1, maxCompanionGenerationsPerTurn: 1 }, true, budget.snapshot());
    expect(() => restored.reserve({ ...generation, requestId: 'groq-4' }, 'GENERATE',
      { inputTokens: 1, outputTokens: 1, usdMicros: 0 }, Date.now(), 'groq')).toThrow('QUALIFICATION_CALL_LIMIT');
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

  it('reserves campaign token and USD ceilings before generation and settles only actual usage', () => {
    const budget = new QualificationCallBudget({ maxPhysicalCalls: 4, maxOperatorCalls: 2, maxOperatorTools: 8,
      maxCompanionGenerationsPerTurn: 1, maxInputTokens: 10, maxOutputTokens: 8, maxUsdMicros: 50 });
    budget.reserve(request('decision-1'), 'COUNT_TOKENS');
    budget.reserve(request('decision-1'), 'GENERATE', { inputTokens: 6, outputTokens: 5, usdMicros: 40 });
    budget.settle(request('decision-1'), 'GENERATE', { inputTokens: 4, outputTokens: 3, usdMicros: 30 });
    budget.reserve(request('decision-2'), 'COUNT_TOKENS');
    expect(() => budget.reserve(request('decision-2'), 'GENERATE', { inputTokens: 7, outputTokens: 1, usdMicros: 1 }))
      .toThrow('QUALIFICATION_CALL_LIMIT');
    expect(budget.physicalCalls).toBe(3);
  });

  it('replaces a generation reservation with settled usage and releases NOT_SENT reservations', () => {
    const budget = new QualificationCallBudget({ maxPhysicalCalls: 4, maxOperatorCalls: 2, maxOperatorTools: 8,
      maxCompanionGenerationsPerTurn: 1, maxInputTokens: 10, maxOutputTokens: 10, maxUsdMicros: 10 });
    const first = request('decision-1');
    budget.reserve(first, 'GENERATE', { inputTokens: 8, outputTokens: 8, usdMicros: 8 });
    budget.settle(first, 'GENERATE', { inputTokens: 2, outputTokens: 3, usdMicros: 4 });

    const second = request('decision-2');
    budget.reserve(second, 'GENERATE', { inputTokens: 8, outputTokens: 7, usdMicros: 6 });
    budget.release(second, 'GENERATE');
    expect(budget.physicalCalls).toBe(1);

    const third = request('decision-3');
    expect(() => budget.reserve(third, 'GENERATE', { inputTokens: 8, outputTokens: 7, usdMicros: 6 }))
      .not.toThrow();
  });

  it('blocks all provider reservations while leaving bounded Operator decisions available', () => {
    const budget = new QualificationCallBudget({ maxPhysicalCalls: 6, maxOperatorCalls: 1, maxOperatorTools: 8,
      maxCompanionGenerationsPerTurn: 1 }, false);
    expect(budget.operatorBudget({ generationSlots: 4, readSlots: 3, toolSlots: 5, activeMs: 20_000 }))
      .toEqual({ generationSlots: 1, readSlots: 3, toolSlots: 5, activeMs: 20_000 });
    expect(() => budget.reserve(request('decision-1'), 'COUNT_TOKENS')).toThrow('QUALIFICATION_CALL_LIMIT');
    expect(budget.physicalCalls).toBe(0);
  });

  it('enforces WP-R4 phase caps (36 COUNT_TOKENS, 36 GENERATE, 72 physical), per-decision 5k/1k, no-retry, expiry, COUNT_TOKENS isolation, and cross-manifest continuity', () => {
    const now = 1_700_000_000_000;
    const budget = new QualificationCallBudget({
      maxPhysicalCalls: 72,
      maxCountTokensCalls: 36,
      maxGenerateCalls: 36,
      maxOperatorCalls: 2,
      maxOperatorTools: 8,
      maxCompanionGenerationsPerTurn: 1,
      maxDecisionInputTokens: 5_000,
      maxDecisionOutputTokens: 1_000,
      maxInputTokens: 180_000,
      maxOutputTokens: 36_000,
      maxUsdMicros: 1_000_000,
      noRetry: true,
      expiresAtMs: now + 45 * 60_000,
    }, true);

    // Per-decision 5k input and 1k output caps fail closed before GENERATE dispatch.
    budget.reserve(request('over-in'), 'COUNT_TOKENS', { inputTokens: 0, outputTokens: 0, usdMicros: 0 }, now);
    budget.settle(request('over-in'), 'COUNT_TOKENS', { inputTokens: 0, outputTokens: 0, usdMicros: 0 });
    expect(() => budget.reserve(request('over-in'), 'GENERATE', { inputTokens: 5_001, outputTokens: 500, usdMicros: 0 }, now))
      .toThrow('QUALIFICATION_CALL_LIMIT');
    expect(() => budget.reserve(request('over-out'), 'GENERATE', { inputTokens: 500, outputTokens: 1_001, usdMicros: 0 }, now))
      .toThrow('QUALIFICATION_CALL_LIMIT');

    // COUNT_TOKENS counts toward physicalCalls & usdMicros without adding into GENERATE inputTokens.
    budget.reserve(request('d-1'), 'COUNT_TOKENS', { inputTokens: 0, outputTokens: 0, usdMicros: 10 }, now);
    budget.settle(request('d-1'), 'COUNT_TOKENS', { inputTokens: 0, outputTokens: 0, usdMicros: 10 });
    expect((budget as any).countTokensCalls).toBe(2);
    expect((budget as any).usage.inputTokens).toBe(0);
    expect((budget as any).usage.usdMicros).toBe(10);

    budget.reserve(request('d-1'), 'GENERATE', { inputTokens: 4_000, outputTokens: 1_000, usdMicros: 5 }, now);
    budget.settle(request('d-1'), 'GENERATE', { inputTokens: 3_200, outputTokens: 400, usdMicros: 5 });
    expect((budget as any).generateCalls).toBe(1);
    expect(budget.physicalCalls).toBe(3);
    expect((budget as any).usage).toMatchObject({ inputTokens: 3_200, outputTokens: 400, usdMicros: 15 });

    // Cross-manifest sequential continuity carries usage, phase counts, expiry, and seen request IDs.
    const carried = new QualificationCallBudget({
      maxPhysicalCalls: 72, maxCountTokensCalls: 36, maxGenerateCalls: 36,
      maxOperatorCalls: 2, maxOperatorTools: 8, maxCompanionGenerationsPerTurn: 1,
      maxDecisionInputTokens: 5_000, maxDecisionOutputTokens: 1_000,
      maxInputTokens: 180_000, maxOutputTokens: 36_000, maxUsdMicros: 1_000_000,
      noRetry: true, expiresAtMs: now + 45 * 60_000,
    }, true, (budget as any).snapshot());

    expect(carried.physicalCalls).toBe(3);
    expect((carried as any).countTokensCalls).toBe(2);
    expect((carried as any).generateCalls).toBe(1);
    expect(() => carried.reserve(request('d-1'), 'COUNT_TOKENS', undefined, now)).toThrow('QUALIFICATION_CALL_LIMIT');
    expect(() => carried.reserve(request('d-2'), 'COUNT_TOKENS', undefined, now + 45 * 60_000)).toThrow('QUALIFICATION_CALL_LIMIT');

    // Separate COUNT_TOKENS ceiling (36) stops before GENERATE when reached.
    for (let index = 0; index < 34; index++) {
      const id = `ct-${index}`;
      carried.reserve(request(id, 'operator-decision', `task-${index}`), 'COUNT_TOKENS', { inputTokens: 0, outputTokens: 0, usdMicros: 0 }, now);
      carried.settle(request(id, 'operator-decision', `task-${index}`), 'COUNT_TOKENS', { inputTokens: 0, outputTokens: 0, usdMicros: 0 });
    }
    expect((carried as any).countTokensCalls).toBe(36);
    expect(() => carried.reserve(request('ct-34', 'operator-decision', 'task-34'), 'COUNT_TOKENS', undefined, now)).toThrow('QUALIFICATION_CALL_LIMIT');
  });

  it('enforces non-study Companion 12k/3k and batch $0.002 / 12-call caps with same absolute expiry and noRetry', () => {
    const now = 1_700_000_000_000;
    const budget = new QualificationCallBudget({
      maxPhysicalCalls: 4,
      maxCountTokensCalls: 2,
      maxGenerateCalls: 2,
      maxOperatorCalls: 1,
      maxOperatorTools: 8,
      maxCompanionGenerationsPerTurn: 1,
      maxDecisionInputTokens: 12_000,
      maxDecisionOutputTokens: 3_000,
      maxInputTokens: 24_000,
      maxOutputTokens: 6_000,
      maxUsdMicros: 2_000,
      noRetry: true,
      expiresAtMs: now + 45 * 60_000,
    }, true);

    expect(() => budget.reserve(request('c-over-in', 'companion-text', 'turn-1'), 'GENERATE',
      { inputTokens: 12_001, outputTokens: 1_000, usdMicros: 10 }, now)).toThrow('QUALIFICATION_CALL_LIMIT');
    expect(() => budget.reserve(request('c-over-out', 'companion-text', 'turn-1'), 'GENERATE',
      { inputTokens: 1_000, outputTokens: 3_001, usdMicros: 10 }, now)).toThrow('QUALIFICATION_CALL_LIMIT');

    budget.reserve(request('c-1', 'companion-text', 'turn-1'), 'COUNT_TOKENS', { inputTokens: 0, outputTokens: 0, usdMicros: 0 }, now);
    budget.settle(request('c-1', 'companion-text', 'turn-1'), 'COUNT_TOKENS', { inputTokens: 0, outputTokens: 0, usdMicros: 0 });
    budget.reserve(request('c-1', 'companion-text', 'turn-1'), 'GENERATE', { inputTokens: 2_500, outputTokens: 800, usdMicros: 5 }, now);
    budget.settle(request('c-1', 'companion-text', 'turn-1'), 'GENERATE', { inputTokens: 2_200, outputTokens: 500, usdMicros: 3 });

    // noRetry blocks same request+phase and expiry blocks at expiresAtMs
    expect(() => budget.reserve(request('c-1', 'companion-text', 'turn-1'), 'COUNT_TOKENS', undefined, now))
      .toThrow('QUALIFICATION_CALL_LIMIT');
    expect(() => budget.reserve(request('c-2', 'companion-text', 'turn-2'), 'COUNT_TOKENS', undefined, now + 45 * 60_000))
      .toThrow('QUALIFICATION_CALL_LIMIT');

    // Second turn within window succeeds up to phase limit (2 COUNT + 2 GENERATE = 4 physical calls)
    budget.reserve(request('c-2', 'companion-text', 'turn-2'), 'COUNT_TOKENS', { inputTokens: 0, outputTokens: 0, usdMicros: 0 }, now + 1_000);
    budget.settle(request('c-2', 'companion-text', 'turn-2'), 'COUNT_TOKENS', { inputTokens: 0, outputTokens: 0, usdMicros: 0 });
    budget.reserve(request('c-2', 'companion-text', 'turn-2'), 'GENERATE', { inputTokens: 3_000, outputTokens: 900, usdMicros: 5 }, now + 1_000);
    budget.settle(request('c-2', 'companion-text', 'turn-2'), 'GENERATE', { inputTokens: 2_800, outputTokens: 700, usdMicros: 4 });
    expect(budget.physicalCalls).toBe(4);
    expect(budget.usage).toEqual({ inputTokens: 5_000, outputTokens: 1_200, usdMicros: 7 });
  });

  it('enforces shared per-provider phase caps, preserving settled counts across snapshots and releasing only NOT_SENT reservations', () => {
    const limits = { maxPhysicalCalls: 48, maxOperatorCalls: 6, maxOperatorTools: 8, maxCompanionGenerationsPerTurn: 1,
      maxCountTokensCalls: 6, maxGenerateCalls: 42, maxGeminiCountTokensCalls: 6, maxGeminiGenerateCalls: 6,
      maxOpenRouterGenerateCalls: 36, noRetry: false };
    const budget = new QualificationCallBudget(limits);
    for (let index = 0; index < 36; index++) {
      const req = request(`or-${index}`, 'operator-decision', `task-or-${index}`);
      budget.reserve(req, 'GENERATE', undefined, Date.now(), 'openrouter');
      budget.settle(req, 'GENERATE', { inputTokens: 1, outputTokens: 1, usdMicros: 0 }, 'openrouter');
    }
    expect(() => budget.reserve(request('or-over'), 'GENERATE', undefined, Date.now(), 'openrouter')).toThrow('QUALIFICATION_CALL_LIMIT');
    for (let index = 0; index < 6; index++) {
      const req = request(`gem-${index}`);
      budget.reserve(req, 'COUNT_TOKENS');
      budget.reserve(req, 'GENERATE');
    }
    expect(budget.physicalCalls).toBe(48);
    expect(() => budget.reserve(request('gem-7'), 'GENERATE')).toThrow('QUALIFICATION_CALL_LIMIT');
    expect(() => budget.reserve(request('gem-7'), 'COUNT_TOKENS')).toThrow('QUALIFICATION_CALL_LIMIT');

    const carried = new QualificationCallBudget(limits, true, budget.snapshot());
    expect(carried.snapshot().providerPhaseCalls).toEqual({ geminiCountTokensCalls: 6, geminiGenerateCalls: 6,
      openRouterGenerateCalls: 36, groqGenerateCalls: 0 });
    expect(() => carried.reserve(request('or-after'), 'GENERATE', undefined, Date.now(), 'openrouter')).toThrow('QUALIFICATION_CALL_LIMIT');

    const release = new QualificationCallBudget({ ...limits, maxPhysicalCalls: 2 }, true);
    const notSent = request('or-not-sent');
    release.reserve(notSent, 'GENERATE', undefined, Date.now(), 'openrouter');
    release.release(notSent, 'GENERATE', 'openrouter');
    expect(release.snapshot().providerPhaseCalls?.openRouterGenerateCalls).toBe(0);
  });
});

import { describe, expect, it } from 'vitest';
import {
  getFrozenPhase6Protocol,
  PHASE6_BUDGET_CONSTRAINTS,
  PHASE6_HERO_JOURNEYS,
  PHASE6_HYPOTHESES,
  PHASE6_MEANINGFUL_EFFECT_THRESHOLDS,
  PHASE6_PROTOCOL_REVISION,
  PHASE6_RESEARCH_QUESTIONS,
  phase6ProtocolSchema,
} from '../../src/research/phase6-protocol.js';

describe('Phase 6 Research Protocol (P6-00)', () => {
  it('validates the frozen protocol against schema', () => {
    const protocol = getFrozenPhase6Protocol();
    const parsed = phase6ProtocolSchema.safeParse(protocol);
    expect(parsed.success).toBe(true);
    expect(protocol.revision).toBe(PHASE6_PROTOCOL_REVISION);
  });

  it('defines 5 core hypotheses aligned with research direction', () => {
    expect(Object.keys(PHASE6_HYPOTHESES)).toEqual(['H1', 'H2', 'H3', 'H4', 'H5']);
    expect(PHASE6_HYPOTHESES.H1).toContain('D0 is equal or superior');
    expect(PHASE6_HYPOTHESES.H4).toContain('A2 improves A1 only if specialization');
  });

  it('defines Hero Journeys HJ1 (Payment->Enrollment) and HJ2 (Completion->Certificate)', () => {
    expect(PHASE6_HERO_JOURNEYS.HJ1.name).toBe('PAYMENT_ENROLLMENT');
    expect(PHASE6_HERO_JOURNEYS.HJ2.name).toBe('COMPLETION_CERTIFICATE');
  });

  it('enforces equal tool call budget (8 max) across all treatments', () => {
    expect(PHASE6_BUDGET_CONSTRAINTS.D0.maxReadToolCalls).toBe(8);
    expect(PHASE6_BUDGET_CONSTRAINTS.A1.maxReadToolCalls).toBe(8);
    expect(PHASE6_BUDGET_CONSTRAINTS.A2_TOTAL.maxReadToolCalls).toBe(8);
  });

  it('specifies meaningful effect thresholds for A1 vs D0 and A2 vs A1', () => {
    expect(PHASE6_MEANINGFUL_EFFECT_THRESHOLDS.A1_vs_D0.minGcrrImprovementPp).toBe(10);
    expect(PHASE6_MEANINGFUL_EFFECT_THRESHOLDS.A2_vs_A1.minGcrrImprovementPp).toBe(5);
  });
});

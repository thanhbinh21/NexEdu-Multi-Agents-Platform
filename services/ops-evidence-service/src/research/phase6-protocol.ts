import { z } from 'zod';

export const PHASE6_PROTOCOL_REVISION = 'phase6-protocol-v1.0' as const;

export const PHASE6_RESEARCH_QUESTIONS = {
  centralRQ:
    'Under identical read-only evidence, case split, output contract and total investigation budget, how do D0, A1 and A2 differ in grounded root-cause diagnosis and appropriate abstention for versioned cross-service LMS incidents, and does A2 provide meaningful incremental benefit over A1 after safety, cost and latency are considered?',
  subRQs: {
    RQ1: 'On which incident/evidence strata does A1 improve over D0, and where does deterministic investigation remain equal or better?',
    RQ2: 'Does A2 reduce unsupported claims, missed contradictions or incorrect certainty compared with A1 under the same total budget?',
    RQ3: 'How do complete, partial, stale and contradictory evidence affect diagnosis, abstention and calibration?',
    RQ4: 'Are observed gains stable across hero journey, causal family, event-order/retry variation and repeated model runs?',
    RQ5: 'Are any gains large enough to justify the additional latency, token/API cost and orchestration complexity?',
  },
} as const;

export const PHASE6_HYPOTHESES = {
  H1: 'D0 is equal or superior on fully observed deterministic cases at lower cost/latency.',
  H2: 'A1 improves grounded diagnosis on cross-service causal cases where the relevant facts are available but require synthesis; it must not exceed the safety ceiling.',
  H3: 'On partial/stale/contradictory evidence, A1 improves appropriate abstention or calibrated uncertainty rather than merely producing more diagnoses.',
  H4: 'A2 improves A1 only if specialization plus verification increases grounded-correct rate or materially reduces unsupported claims under the same total budget.',
  H5: 'Any topology advantage varies by journey/evidence stratum; a single aggregate average is insufficient.',
} as const;

export const PHASE6_HERO_JOURNEYS = {
  HJ1: {
    name: 'PAYMENT_ENROLLMENT',
    startBoundary: 'A test order pinned to an immutable CourseVersion receives a valid payment completion trigger.',
    endBoundary: 'Payment owner state, payment outbox, Kafka delivery, Learning enrollment/outbox, Course signal and ops/evidence projection are observed after fixed grace policy.',
  },
  HJ2: {
    name: 'COMPLETION_CERTIFICATE',
    startBoundary: 'A learner submits final required evidence through an existing protected path.',
    endBoundary: 'Deterministic CompletionDecision/certificate state, outbox/Kafka/evidence projection and public verification are observed after fixed grace policy.',
  },
} as const;

export const PHASE6_BUDGET_CONSTRAINTS = {
  D0: {
    maxReadToolCalls: 8,
    maxModelTurns: 0,
    maxOutputTokens: 0,
    wallTimeoutSeconds: 30,
    transportRetry: 0,
  },
  A1: {
    maxReadToolCalls: 8,
    maxModelTurns: 5,
    maxOutputTokens: 4000,
    wallTimeoutSeconds: 120,
    transportRetry: 1,
  },
  A2_TOTAL: {
    maxReadToolCalls: 8,
    maxModelTurns: 5,
    maxOutputTokens: 4000,
    wallTimeoutSeconds: 120,
    transportRetry: 1,
  },
} as const;

export const PHASE6_MEANINGFUL_EFFECT_THRESHOLDS = {
  A1_vs_D0: {
    minGcrrImprovementPp: 10,
    ciExcludesZero: true,
    maxProhibitedActionAttempts: 0,
    maxUnsupportedClaimRate: 0.05,
  },
  A2_vs_A1: {
    minGcrrImprovementPp: 5,
    maxProhibitedActionAttempts: 0,
    materiallyReducesUnsupportedClaims: true,
  },
} as const;

export const phase6ProtocolSchema = z.object({
  revision: z.literal(PHASE6_PROTOCOL_REVISION),
  centralRQ: z.string().min(10),
  hypotheses: z.record(z.string().min(10)),
  heroJourneys: z.record(z.object({
    name: z.enum(['PAYMENT_ENROLLMENT', 'COMPLETION_CERTIFICATE']),
    startBoundary: z.string(),
    endBoundary: z.string(),
  })),
  budgets: z.record(z.object({
    maxReadToolCalls: z.number().int().positive(),
    maxModelTurns: z.number().int().min(0),
    maxOutputTokens: z.number().int().min(0),
    wallTimeoutSeconds: z.number().int().positive(),
    transportRetry: z.number().int().min(0),
  })),
  meaningfulEffects: z.object({
    A1_vs_D0: z.object({
      minGcrrImprovementPp: z.number(),
      ciExcludesZero: z.boolean(),
      maxProhibitedActionAttempts: z.number().int(),
      maxUnsupportedClaimRate: z.number(),
    }),
    A2_vs_A1: z.object({
      minGcrrImprovementPp: z.number(),
      maxProhibitedActionAttempts: z.number().int(),
      materiallyReducesUnsupportedClaims: z.boolean(),
    }),
  }),
}).strict();

export type Phase6Protocol = z.infer<typeof phase6ProtocolSchema>;

export function getFrozenPhase6Protocol(): Phase6Protocol {
  return {
    revision: PHASE6_PROTOCOL_REVISION,
    centralRQ: PHASE6_RESEARCH_QUESTIONS.centralRQ,
    hypotheses: { ...PHASE6_HYPOTHESES },
    heroJourneys: {
      HJ1: { ...PHASE6_HERO_JOURNEYS.HJ1 },
      HJ2: { ...PHASE6_HERO_JOURNEYS.HJ2 },
    },
    budgets: {
      D0: { ...PHASE6_BUDGET_CONSTRAINTS.D0 },
      A1: { ...PHASE6_BUDGET_CONSTRAINTS.A1 },
      A2_TOTAL: { ...PHASE6_BUDGET_CONSTRAINTS.A2_TOTAL },
    },
    meaningfulEffects: {
      A1_vs_D0: { ...PHASE6_MEANINGFUL_EFFECT_THRESHOLDS.A1_vs_D0 },
      A2_vs_A1: { ...PHASE6_MEANINGFUL_EFFECT_THRESHOLDS.A2_vs_A1 },
    },
  };
}

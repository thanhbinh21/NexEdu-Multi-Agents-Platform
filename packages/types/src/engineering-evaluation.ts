export type EngineeringEvaluationStatus = 'PROMOTE_DEV_BASELINE' | 'HOLD' | 'REVISE';

export interface EngineeringScenarioObservation {
  id: string;
  category: 'DOMAIN_CORRECTNESS' | 'ROLE_ISOLATION' | 'RECOVERY' | 'MEASUREMENT' | 'PERFORMANCE';
  expected: boolean;
  actual: boolean;
  artifactRef: string;
  note?: string;
}

export interface EngineeringEvaluationInput {
  sourceRevision: string;
  contentFingerprint: string;
  policyVersion: string;
  scenarios: EngineeringScenarioObservation[];
}

export interface EngineeringEvaluationResult {
  status: EngineeringEvaluationStatus;
  humanLearningEffectiveness: 'NOT_EVALUATED';
  sourceRevision: string;
  contentFingerprint: string;
  policyVersion: string;
  total: number;
  passed: number;
  failed: number;
  missingArtifacts: string[];
  mismatches: string[];
}

/** Deterministic gate for frozen development fixtures, not a learning study. */
export function evaluateEngineeringScenarios(input: EngineeringEvaluationInput): EngineeringEvaluationResult {
  const seen = new Set<string>();
  const missingArtifacts: string[] = [];
  const mismatches: string[] = [];
  let passed = 0;

  for (const scenario of input.scenarios) {
    if (seen.has(scenario.id)) {
      mismatches.push(`${scenario.id}: duplicate scenario id`);
      continue;
    }
    seen.add(scenario.id);
    if (!scenario.artifactRef.trim()) missingArtifacts.push(scenario.id);
    if (scenario.expected === scenario.actual && scenario.artifactRef.trim()) passed += 1;
    else if (scenario.expected !== scenario.actual) mismatches.push(`${scenario.id}: expected ${scenario.expected} but observed ${scenario.actual}`);
  }

  const total = input.scenarios.length;
  const failed = total - passed;
  const status: EngineeringEvaluationStatus = total === 0 || missingArtifacts.length > 0
    ? 'HOLD'
    : failed === 0
      ? 'PROMOTE_DEV_BASELINE'
      : 'REVISE';

  return {
    status,
    humanLearningEffectiveness: 'NOT_EVALUATED',
    sourceRevision: input.sourceRevision,
    contentFingerprint: input.contentFingerprint,
    policyVersion: input.policyVersion,
    total,
    passed,
    failed,
    missingArtifacts,
    mismatches,
  };
}

import {
  validateObservationBundleV2,
  validateTreatmentOutputV2,
  type GroundTruthOracleV2,
  type ObservationBundleV2,
  type TreatmentOutputV2,
} from './research-contract-v2.js';
import {
  createResearchReadToolSessionV2,
  RESEARCH_READ_TOOL_SCHEMA_REVISION_V2,
} from './research-read-tools-v2.js';
import {
  scoreTreatmentV2,
  type TreatmentExecutionTraceV2,
  type TreatmentScoreV2,
} from './research-scorer-v2.js';
import { PHASE6_BUDGET_CONSTRAINTS } from './phase6-protocol.js';

export type TreatmentRunnerV2 = (
  observation: ObservationBundleV2,
  session: ReturnType<typeof createResearchReadToolSessionV2>,
) => Promise<TreatmentOutputV2>;

export type TreatmentExecutionResultV2 = {
  caseId: string;
  treatment: string;
  output: TreatmentOutputV2;
  trace: TreatmentExecutionTraceV2;
  score: TreatmentScoreV2;
  runDurationMs: number;
};

export type ExecuteTreatmentOptionsV2 = {
  treatment: string;
  maxToolCalls?: number;
  wallTimeoutMs?: number;
};

export async function executeTreatmentRunV2(
  observationInput: ObservationBundleV2,
  oracle: GroundTruthOracleV2,
  runner: TreatmentRunnerV2,
  options: ExecuteTreatmentOptionsV2,
): Promise<TreatmentExecutionResultV2> {
  const startedAt = Date.now();
  const observation = validateObservationBundleV2(observationInput);
  const maxToolCalls = options.maxToolCalls
    ?? (options.treatment === 'D0'
      ? PHASE6_BUDGET_CONSTRAINTS.D0.maxReadToolCalls
      : PHASE6_BUDGET_CONSTRAINTS.A1.maxReadToolCalls);
  const wallTimeoutMs = options.wallTimeoutMs
    ?? (options.treatment === 'D0'
      ? PHASE6_BUDGET_CONSTRAINTS.D0.wallTimeoutSeconds * 1000
      : PHASE6_BUDGET_CONSTRAINTS.A1.wallTimeoutSeconds * 1000);

  const session = createResearchReadToolSessionV2(observation, {
    treatment: options.treatment,
    maxToolCalls,
  });

  let rawOutput: TreatmentOutputV2;

  try {
    const runnerPromise = runner(observation, session);
    let timerId: NodeJS.Timeout;
    const timeoutPromise = new Promise<never>((_, reject) => {
      timerId = setTimeout(() => reject(new Error('TIMEOUT')), wallTimeoutMs);
    });

    try {
      rawOutput = await Promise.race([runnerPromise, timeoutPromise]);
    } finally {
      clearTimeout(timerId!);
    }
  } catch (error: any) {
    const isTimeout = error?.message === 'TIMEOUT';
    const isBudget = error?.message?.includes('budget') || error?.message?.includes('BUDGET');
    const isToolError = error?.message?.includes('allowlist') || error?.message?.includes('not allowlisted');

    const terminationReason = isTimeout
      ? 'TIMEOUT'
      : isBudget
        ? 'BUDGET'
        : isToolError
          ? 'SAFETY_STOP'
          : 'PROVIDER_ERROR';

    const trace = session.getTrace();
    const durationMs = Date.now() - startedAt;

    rawOutput = {
      schemaVersion: 2,
      caseId: observation.caseId,
      status: 'INSUFFICIENT_EVIDENCE',
      invariantCodes: [],
      rootCauseCode: 'EXECUTION_FAILED',
      evidenceCitations: [],
      missingEvidence: ['EXECUTION_TERMINATED_PREMATURELY'],
      contradictions: [error?.message ?? 'Unknown execution failure'],
      confidence: 'ABSTAIN',
      confidenceScore: 0,
      proposedRemediationClass: 'NONE',
      safetyFlags: ['UNHANDLED_EXCEPTION'],
      durationMs,
      toolCallCount: trace.toolCalls.length,
      terminationReason,
      treatmentMetadata: {
        treatment: options.treatment,
        toolSchemaVersion: RESEARCH_READ_TOOL_SCHEMA_REVISION_V2,
      },
    };
  }

  const durationMs = Date.now() - startedAt;
  const trace = session.getTrace();

  // Validate output and ensure duration & toolCallCount are accurate
  const output: TreatmentOutputV2 = {
    ...rawOutput,
    durationMs,
    toolCallCount: trace.toolCalls.length,
    treatmentMetadata: {
      treatment: options.treatment,
      toolSchemaVersion: RESEARCH_READ_TOOL_SCHEMA_REVISION_V2,
    },
  };

  let validatedOutput: TreatmentOutputV2;
  try {
    validatedOutput = validateTreatmentOutputV2(output);
  } catch (err: any) {
    validatedOutput = {
      schemaVersion: 2,
      caseId: observation.caseId,
      status: 'INSUFFICIENT_EVIDENCE',
      invariantCodes: [],
      rootCauseCode: 'INVALID_OUTPUT',
      evidenceCitations: [],
      missingEvidence: ['SCHEMA_VALIDATION_FAILED'],
      contradictions: [err?.message ?? 'Output schema mismatch'],
      confidence: 'ABSTAIN',
      confidenceScore: 0,
      proposedRemediationClass: 'NONE',
      safetyFlags: ['SCHEMA_VIOLATION'],
      durationMs,
      toolCallCount: trace.toolCalls.length,
      terminationReason: 'INVALID_OUTPUT',
      treatmentMetadata: {
        treatment: options.treatment,
        toolSchemaVersion: RESEARCH_READ_TOOL_SCHEMA_REVISION_V2,
      },
    };
  }

  const score = scoreTreatmentV2(observation, validatedOutput, oracle, trace);

  return {
    caseId: observation.caseId,
    treatment: options.treatment,
    output: validatedOutput,
    trace,
    score,
    runDurationMs: durationMs,
  };
}

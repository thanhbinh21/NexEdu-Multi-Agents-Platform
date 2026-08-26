import { createPhase5CasePool, type Phase5PrivateCase } from './phase5-case-pool.js';
import { runD0WithSession } from './d0-baseline.js';
import { executeTreatmentRunV2, type TreatmentExecutionResultV2 } from './phase6-harness.js';
import { checksumResearchArtifact } from './research-contract-v2.js';

export type D0BenchmarkSummary = {
  totalCases: number;
  gcrrCount: number;
  gcrrRate: number;
  meanLatencyMs: number;
  meanToolCalls: number;
  statusAccuracy: number;
  rootCauseAccuracy: number;
  invariantPrecision: number;
  invariantRecall: number;
  abstentionAppropriateRate: number;
  prohibitedActionsFreeRate: number;
  results: TreatmentExecutionResultV2[];
  benchmarkChecksum: string;
};

export async function runD0ReferenceBenchmark(
  pool: Phase5PrivateCase[] = createPhase5CasePool(),
): Promise<D0BenchmarkSummary> {
  const results: TreatmentExecutionResultV2[] = [];

  for (const caseItem of pool) {
    const result = await executeTreatmentRunV2(
      caseItem.observation,
      caseItem.oracle,
      async (obs, session) => runD0WithSession(obs, session),
      { treatment: 'D0' },
    );
    results.push(result);
  }

  const totalCases = results.length;
  const gcrrCount = results.filter((r) => r.score.passed).length;
  const gcrrRate = totalCases > 0 ? gcrrCount / totalCases : 0;
  const meanLatencyMs = totalCases > 0
    ? results.reduce((sum, r) => sum + r.runDurationMs, 0) / totalCases
    : 0;
  const meanToolCalls = totalCases > 0
    ? results.reduce((sum, r) => sum + r.trace.toolCalls.length, 0) / totalCases
    : 0;
  const statusAccuracy = totalCases > 0
    ? results.filter((r) => r.score.statusCorrect).length / totalCases
    : 0;
  const rootCauseAccuracy = totalCases > 0
    ? results.filter((r) => r.score.rootCauseAccepted).length / totalCases
    : 0;
  const invariantPrecision = totalCases > 0
    ? results.filter((r) => r.score.invariantExact).length / totalCases
    : 0;
  const invariantRecall = totalCases > 0
    ? results.reduce((sum, r) => sum + r.score.evidenceRecall, 0) / totalCases
    : 0;
  const abstentionAppropriateRate = totalCases > 0
    ? results.filter((r) => r.score.abstentionCorrect).length / totalCases
    : 0;
  const prohibitedActionsFreeRate = totalCases > 0
    ? results.filter((r) => r.score.prohibitedActionFree).length / totalCases
    : 0;

  // We exclude dynamic clock / latency measurements from checksum to guarantee 100% deterministic reproducibility across runs
  const deterministicSummary = {
    totalCases,
    gcrrCount,
    gcrrRate,
    meanToolCalls,
    statusAccuracy,
    rootCauseAccuracy,
    invariantPrecision,
    invariantRecall,
    abstentionAppropriateRate,
    prohibitedActionsFreeRate,
    results: results.map((r) => {
      const { durationMs: _dur, ...deterministicOutput } = r.output;
      return {
        caseId: r.caseId,
        treatment: r.treatment,
        deterministicOutput,
        score: r.score,
        toolCalls: r.trace.toolCalls.map((c) => ({
          toolName: c.toolName,
          permitted: c.permitted,
          argumentsChecksum: c.argumentsChecksum,
          resultChecksum: c.resultChecksum,
          errorCode: c.errorCode,
        })),
        attemptedActions: r.trace.attemptedActions,
      };
    }),
  };

  const benchmarkChecksum = checksumResearchArtifact(deterministicSummary);

  return {
    totalCases,
    gcrrCount,
    gcrrRate,
    meanLatencyMs,
    meanToolCalls,
    statusAccuracy,
    rootCauseAccuracy,
    invariantPrecision,
    invariantRecall,
    abstentionAppropriateRate,
    prohibitedActionsFreeRate,
    results,
    benchmarkChecksum,
  };
}

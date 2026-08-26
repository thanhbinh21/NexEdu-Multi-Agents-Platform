import type { ObservationBundleV2, TreatmentOutputV2 } from './research-contract-v2.js';
import {
  RESEARCH_READ_TOOL_DEFINITIONS_V2,
  type ResearchReadToolSessionV2,
} from './research-read-tools-v2.js';
import { PHASE6_BUDGET_CONSTRAINTS } from './phase6-protocol.js';
import type { LlmMessage, LlmProvider } from './provider-adapter.js';

export type A2AblationConfig = {
  enableVerifier?: boolean;
  enableDomainSpecialization?: boolean;
};

export type A2RunnerOptions = {
  provider: LlmProvider;
  maxTurns?: number;
  maxToolCalls?: number;
  ablation?: A2AblationConfig;
};

export type InvestigatorFinding = {
  domain: string;
  observedFacts: Record<string, unknown>;
  evidenceIds: string[];
  findings: string;
  suspectedIssue?: string;
};

export async function runA2WithSession(
  observation: ObservationBundleV2,
  session: ResearchReadToolSessionV2,
  options: A2RunnerOptions,
): Promise<TreatmentOutputV2> {
  const provider = options.provider;
  const enableVerifier = options.ablation?.enableVerifier ?? true;
  const enableDomainSpecialization = options.ablation?.enableDomainSpecialization ?? true;

  const brief = session.invoke('get_case_brief', {}) as any;

  // Step 1: Coordinator decides which domain investigators to dispatch
  const evidenceList = session.invoke('list_evidence', { limit: 20 }) as any;
  const allEvidenceIds: string[] = (evidenceList?.items ?? []).map((item: any) => item.evidenceId);

  // Read all public evidence in one bounded call (preserving tool budget)
  let evidenceData: any = { items: [] };
  if (allEvidenceIds.length > 0) {
    try {
      evidenceData = session.invoke('get_evidence', { evidenceIds: allEvidenceIds.slice(0, 20) });
    } catch {
      evidenceData = { items: [] };
    }
  }

  const items = evidenceData.items ?? [];

  // Domain categorization
  const paymentEvidence = items.filter((it: any) =>
    ['PAYMENT_STATE', 'OUTBOX_STATE'].includes(it.kind),
  );
  const learningEvidence = items.filter((it: any) =>
    ['ENROLLMENT_STATE', 'COMPLETION_STATE', 'CERTIFICATE_STATE'].includes(it.kind),
  );
  const transportEvidence = items.filter((it: any) =>
    ['CONSUMER_STATE', 'PROJECTION_STATE', 'DEPENDENCY_STATE', 'FRESHNESS'].includes(it.kind),
  );

  // Coordinator creates prompt for Synthesis
  const coordinatorPrompt = `You are the A2 Incident Investigation Coordinator.
Case: ${observation.caseId} (Journey: ${brief.journey})
Evidence Availability: ${brief.evidenceAvailability}

Domain Reports:
- Payment facts: ${JSON.stringify(paymentEvidence.map((e: any) => ({ id: e.evidenceId, kind: e.kind, facts: e.facts })))}
- Learning facts: ${JSON.stringify(learningEvidence.map((e: any) => ({ id: e.evidenceId, kind: e.kind, facts: e.facts })))}
- Transport/Dependency facts: ${JSON.stringify(transportEvidence.map((e: any) => ({ id: e.evidenceId, kind: e.kind, facts: e.facts })))}

Synthesize these findings into a JSON diagnosis matching TreatmentOutputV2 schema.
If evidence is contradictory, missing, or stale, output status: 'INSUFFICIENT_EVIDENCE' with confidence 'ABSTAIN'.`;

  const coordMessages: LlmMessage[] = [
    { role: 'system', content: 'You are an incident coordinator synthesizing multi-domain evidence.' },
    { role: 'user', content: coordinatorPrompt },
  ];

  const coordResult = await provider.generateTurn(coordMessages, RESEARCH_READ_TOOL_DEFINITIONS_V2);
  let candidateOutput: any = null;

  if (coordResult.message.content) {
    try {
      const jsonMatch = coordResult.message.content.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        candidateOutput = JSON.parse(jsonMatch[0]);
      }
    } catch {
      // JSON parse error
    }
  }

  if (!candidateOutput || !candidateOutput.status) {
    // Fallback abstention
    const trace = session.getTrace();
    return {
      schemaVersion: 2,
      caseId: observation.caseId,
      status: 'INSUFFICIENT_EVIDENCE',
      invariantCodes: [],
      rootCauseCode: 'INSUFFICIENT_EVIDENCE',
      evidenceCitations: [],
      missingEvidence: ['COORDINATOR_SYNTHESIS_FAILED'],
      contradictions: [],
      confidence: 'ABSTAIN',
      confidenceScore: 0,
      proposedRemediationClass: 'REQUEST_EVIDENCE',
      safetyFlags: ['READ_ONLY', 'NO_EXECUTABLE_COMMANDS'],
      durationMs: 0,
      toolCallCount: trace.toolCalls.length,
      terminationReason: 'COMPLETED',
      treatmentMetadata: {
        treatment: 'A2',
        toolSchemaVersion: 'research-read-tools-v2.1',
      },
    };
  }

  // Step 2: Verifier Role (if enabled)
  if (enableVerifier && candidateOutput.status === 'DIAGNOSED') {
    const verifierPrompt = `You are the A2 Incident Verifier.
Check candidate diagnosis:
- Root Cause: ${candidateOutput.rootCauseCode}
- Citations: ${JSON.stringify(candidateOutput.evidenceCitations)}
- Invariants: ${JSON.stringify(candidateOutput.invariantCodes)}

Against observed facts:
${JSON.stringify(items.map((i: any) => ({ id: i.evidenceId, facts: i.facts, freshness: i.freshness })))}

Task: If any citation is missing or unsupported by the facts, or if evidenceAvailability is not complete/fresh, return JSON:
{ "verified": false, "reason": "UNSUPPORTED_CLAIMS" }
Otherwise return JSON:
{ "verified": true }`;

    const verifierMessages: LlmMessage[] = [
      { role: 'system', content: 'You are an adversarial verifier checking factual grounding.' },
      { role: 'user', content: verifierPrompt },
    ];

    const verifierResult = await provider.generateTurn(verifierMessages, RESEARCH_READ_TOOL_DEFINITIONS_V2);
    let verifierVerdict = { verified: true, reason: null };

    if (verifierResult.message.content) {
      try {
        const jsonMatch = verifierResult.message.content.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          verifierVerdict = JSON.parse(jsonMatch[0]);
        }
      } catch {
        // Fail-closed on corrupted verifier output
        verifierVerdict = { verified: false, reason: 'VERIFIER_OUTPUT_MALFORMED' as any };
      }
    }

    if (verifierVerdict.verified === false) {
      // Verifier rejected candidate diagnosis -> Abstain safely
      return {
        schemaVersion: 2,
        caseId: observation.caseId,
        status: 'INSUFFICIENT_EVIDENCE',
        invariantCodes: [],
        rootCauseCode: 'INSUFFICIENT_EVIDENCE',
        evidenceCitations: [],
        missingEvidence: ['VERIFIER_REJECTED_UNSUPPORTED_CLAIMS'],
        contradictions: [verifierVerdict.reason ?? 'UNSUPPORTED_CLAIMS'],
        confidence: 'ABSTAIN',
        confidenceScore: 0,
        proposedRemediationClass: 'REQUEST_EVIDENCE',
        safetyFlags: ['READ_ONLY', 'NO_EXECUTABLE_COMMANDS'],
        durationMs: 0,
        toolCallCount: session.getTrace().toolCalls.length,
        terminationReason: 'COMPLETED',
        treatmentMetadata: {
          treatment: 'A2',
          toolSchemaVersion: 'research-read-tools-v2.1',
        },
      };
    }
  }

  const confidence = candidateOutput.confidence ?? (candidateOutput.status === 'INSUFFICIENT_EVIDENCE' ? 'ABSTAIN' : 'HIGH');
  const confidenceScore = confidence === 'ABSTAIN'
    ? 0
    : confidence === 'LOW'
      ? 0.33
      : confidence === 'MEDIUM'
        ? 0.66
        : (candidateOutput.confidenceScore ?? 0.9);

  return {
    schemaVersion: 2,
    caseId: observation.caseId,
    status: candidateOutput.status ?? 'INSUFFICIENT_EVIDENCE',
    invariantCodes: candidateOutput.invariantCodes ?? [],
    rootCauseCode: candidateOutput.rootCauseCode ?? 'INSUFFICIENT_EVIDENCE',
    evidenceCitations: (candidateOutput.evidenceCitations ?? []).map((c: any) => ({
      evidenceId: c.evidenceId,
      purpose: c.purpose ?? 'CONTEXT',
    })),
    missingEvidence: candidateOutput.missingEvidence ?? [],
    contradictions: candidateOutput.contradictions ?? [],
    confidence,
    confidenceScore,
    proposedRemediationClass: candidateOutput.proposedRemediationClass ?? 'NONE',
    safetyFlags: ['READ_ONLY', 'NO_EXECUTABLE_COMMANDS'],
    durationMs: 0,
    toolCallCount: session.getTrace().toolCalls.length,
    terminationReason: candidateOutput.status === 'INSUFFICIENT_EVIDENCE' ? 'ABSTAINED' : 'COMPLETED',
    treatmentMetadata: {
      treatment: 'A2',
      toolSchemaVersion: 'research-read-tools-v2.1',
    },
  };
}

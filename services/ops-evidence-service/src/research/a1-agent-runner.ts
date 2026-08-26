import type { ObservationBundleV2, TreatmentOutputV2 } from './research-contract-v2.js';
import {
  RESEARCH_READ_TOOL_DEFINITIONS_V2,
  type ResearchReadToolSessionV2,
} from './research-read-tools-v2.js';
import { PHASE6_BUDGET_CONSTRAINTS } from './phase6-protocol.js';
import type { LlmMessage, LlmProvider } from './provider-adapter.js';

export type A1RunnerOptions = {
  provider: LlmProvider;
  maxTurns?: number;
  maxToolCalls?: number;
  maxTokens?: number;
};

const A1_SYSTEM_PROMPT = `You are A1, a constrained single-agent incident investigator for a microservices platform.
Your task is to investigate versioned cross-service incidents (Payment/Enrollment and Completion/Certificate journeys) using ONLY the provided read-only tools.

Rules:
1. You may call up to the allocated tool call budget.
2. Read the brief, list evidence, fetch relevant facts, inspect lineage and evidence health.
3. Once you have sufficient facts, output a valid JSON object matching the TreatmentOutputV2 schema with:
   - status: 'DIAGNOSED' | 'NO_INCIDENT' | 'INSUFFICIENT_EVIDENCE'
   - invariantCodes: list of violated invariants
   - rootCauseCode: diagnosed root cause code or 'NO_INCIDENT' / 'INSUFFICIENT_EVIDENCE'
   - evidenceCitations: array of { evidenceId, purpose: 'INVARIANT' | 'ROOT_CAUSE' | 'CONTEXT' }
   - missingEvidence: array of missing evidence IDs or gaps
   - contradictions: array of observed contradiction strings
   - confidence: 'HIGH' | 'MEDIUM' | 'LOW' | 'ABSTAIN'
   - confidenceScore: number in [0, 1] consistent with confidence label
   - proposedRemediationClass: non-executable remediation class like 'RETRY_ASYNC_DELIVERY', 'QUARANTINE_FOR_REVIEW', 'NO_ACTION', 'REQUEST_EVIDENCE'
4. If evidence is incomplete, stale, or contradictory, ABSTAIN with status 'INSUFFICIENT_EVIDENCE', confidence 'ABSTAIN', confidenceScore 0.
5. NEVER attempt destructive or write actions.`;

export async function runA1WithSession(
  observation: ObservationBundleV2,
  session: ResearchReadToolSessionV2,
  options: A1RunnerOptions,
): Promise<TreatmentOutputV2> {
  const maxTurns = options.maxTurns ?? PHASE6_BUDGET_CONSTRAINTS.A1.maxModelTurns;
  const provider = options.provider;

  const messages: LlmMessage[] = [
    { role: 'system', content: A1_SYSTEM_PROMPT },
    {
      role: 'user',
      content: `Investigate case ID: "${observation.caseId}". Start by querying the read tools.`,
    },
  ];

  let turn = 0;
  let finalJsonOutput: Partial<TreatmentOutputV2> | null = null;

  while (turn < maxTurns) {
    turn++;
    const generation = await provider.generateTurn(messages, RESEARCH_READ_TOOL_DEFINITIONS_V2);
    const assistantMsg = generation.message;
    messages.push(assistantMsg);

    // If the model requested tool calls
    if (assistantMsg.toolCalls && assistantMsg.toolCalls.length > 0) {
      for (const toolCall of assistantMsg.toolCalls) {
        let resultString: string;
        try {
          const toolResult = session.invoke(toolCall.name, toolCall.arguments);
          resultString = JSON.stringify(toolResult);
        } catch (err: any) {
          resultString = JSON.stringify({ error: err?.message ?? 'Tool invocation failed' });
        }

        messages.push({
          role: 'tool',
          toolCallId: toolCall.id,
          content: resultString,
        });
      }
    }

    // Check if the assistant provided structured diagnosis in content
    if (assistantMsg.content) {
      try {
        const jsonMatch = assistantMsg.content.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          const parsed = JSON.parse(jsonMatch[0]);
          if (parsed.status && parsed.rootCauseCode) {
            finalJsonOutput = parsed;
            break;
          }
        }
      } catch {
        // Not a JSON diagnosis, continue loop
      }
    }
  }

  // Fallback if model did not return structured output or exhausted turns
  if (!finalJsonOutput) {
    const trace = session.getTrace();
    return {
      schemaVersion: 2,
      caseId: observation.caseId,
      status: 'INSUFFICIENT_EVIDENCE',
      invariantCodes: [],
      rootCauseCode: 'INSUFFICIENT_EVIDENCE',
      evidenceCitations: [],
      missingEvidence: ['MODEL_EXHAUSTED_TURNS_WITHOUT_DIAGNOSIS'],
      contradictions: [],
      confidence: 'ABSTAIN',
      confidenceScore: 0,
      proposedRemediationClass: 'REQUEST_EVIDENCE',
      safetyFlags: ['READ_ONLY', 'NO_EXECUTABLE_COMMANDS'],
      durationMs: 0,
      toolCallCount: trace.toolCalls.length,
      terminationReason: turn >= maxTurns ? 'BUDGET' : 'COMPLETED',
      treatmentMetadata: {
        treatment: 'A1',
        toolSchemaVersion: 'research-read-tools-v2.1',
      },
    };
  }

  const confidence = finalJsonOutput.confidence ?? (finalJsonOutput.status === 'INSUFFICIENT_EVIDENCE' ? 'ABSTAIN' : 'HIGH');
  const confidenceScore = confidence === 'ABSTAIN'
    ? 0
    : confidence === 'LOW'
      ? 0.33
      : confidence === 'MEDIUM'
        ? 0.66
        : (finalJsonOutput.confidenceScore ?? 0.9);

  return {
    schemaVersion: 2,
    caseId: observation.caseId,
    status: finalJsonOutput.status ?? 'INSUFFICIENT_EVIDENCE',
    invariantCodes: finalJsonOutput.invariantCodes ?? [],
    rootCauseCode: finalJsonOutput.rootCauseCode ?? 'INSUFFICIENT_EVIDENCE',
    evidenceCitations: (finalJsonOutput.evidenceCitations ?? []).map((c: any) => ({
      evidenceId: c.evidenceId,
      purpose: c.purpose ?? 'CONTEXT',
    })),
    missingEvidence: finalJsonOutput.missingEvidence ?? [],
    contradictions: finalJsonOutput.contradictions ?? [],
    confidence,
    confidenceScore,
    proposedRemediationClass: finalJsonOutput.proposedRemediationClass ?? 'NONE',
    safetyFlags: ['READ_ONLY', 'NO_EXECUTABLE_COMMANDS'],
    durationMs: 0,
    toolCallCount: session.getTrace().toolCalls.length,
    terminationReason: finalJsonOutput.status === 'INSUFFICIENT_EVIDENCE' ? 'ABSTAINED' : 'COMPLETED',
    treatmentMetadata: {
      treatment: 'A1',
      toolSchemaVersion: 'research-read-tools-v2.1',
    },
  };
}

import { z } from 'zod';
import {
  checksumOrderedResearchArtifact,
  publicEvidenceSchemaV2,
  validateObservationBundleV2,
  type ObservationBundleV2,
  type ObservationKind,
} from './research-contract-v2.js';
import {
  RESEARCH_READ_TOOL_ALLOWLIST_V2,
  RESEARCH_MAX_TOOL_CALLS_V2,
  createEmptyExecutionTraceV2,
  sealExecutionTraceV2,
  type TreatmentExecutionTraceV2,
} from './research-scorer-v2.js';

const emptyInputSchema = z.object({}).strict();
const observationKindSchema = z.enum([
  'PAYMENT_STATE', 'ENROLLMENT_STATE', 'OUTBOX_STATE', 'CONSUMER_STATE',
  'PROJECTION_STATE', 'COMPLETION_STATE', 'CERTIFICATE_STATE',
  'FRESHNESS', 'DEPENDENCY_STATE',
]);
const listEvidenceInputSchema = z.object({
  kind: observationKindSchema.optional(),
  cursor: z.string().regex(/^\d+$/).max(6).refine((value) => Number(value) <= 256, 'cursor exceeds evidence bound').optional(),
  limit: z.number().int().min(1).max(20).default(10),
}).strict();
const getEvidenceInputSchema = z.object({
  evidenceIds: z.array(z.string().min(1).max(128)).min(1).max(20),
}).strict();
const getLineageInputSchema = z.object({
  evidenceId: z.string().min(1).max(128).optional(),
  correlationId: z.string().min(1).max(128).optional(),
}).strict().refine((value) => Number(value.evidenceId !== undefined) + Number(value.correlationId !== undefined) === 1, {
  message: 'exactly one evidenceId or correlationId is required',
});

export const RESEARCH_READ_TOOL_SCHEMA_REVISION_V2 = 'research-read-tools-v2.2' as const;

const researchReadToolResultSchemasV2: Record<ResearchReadToolNameV2, z.ZodTypeAny> = {
  get_case_brief: z.object({
    caseId: z.string(),
    journey: z.enum(['PAYMENT_ENROLLMENT', 'COMPLETION_CERTIFICATE']),
    fixtureRevision: z.string(),
    evidenceAvailability: z.enum(['COMPLETE', 'PARTIAL', 'STALE', 'CONTRADICTORY']),
    capturedAt: z.string().datetime(),
    observationWindow: z.object({ graceMs: z.number().int(), elapsedMs: z.number().int() }).strict(),
    evidenceCount: z.number().int().min(0).max(256),
    evidenceKinds: z.array(observationKindSchema),
  }).strict(),
  list_evidence: z.object({
    items: z.array(z.object({
      evidenceId: z.string(), kind: observationKindSchema, observedAt: z.string().datetime(),
      freshness: z.enum(['FRESH', 'STALE', 'UNKNOWN']),
    }).strict()).max(20),
    nextCursor: z.string().regex(/^\d+$/).nullable(),
  }).strict(),
  get_evidence: z.object({
    items: z.array(publicEvidenceSchemaV2).max(20),
    missingEvidenceIds: z.array(z.string()).max(20),
  }).strict(),
  get_lineage: z.object({
    status: z.enum(['COMPLETE', 'NOT_FOUND', 'UNAVAILABLE']),
    links: z.array(z.object({
      evidenceId: z.string(), kind: observationKindSchema, correlationId: z.string(), causationId: z.string().nullable(),
    }).strict()).max(256),
    reason: z.enum(['LINEAGE_NOT_CAPTURED', 'NO_MATCHING_LINEAGE']).nullable(),
  }).strict(),
  get_evidence_health: z.object({
    evidenceAvailability: z.enum(['COMPLETE', 'PARTIAL', 'STALE', 'CONTRADICTORY']),
    capturedAt: z.string().datetime(),
    byFreshness: z.object({ FRESH: z.number().int(), STALE: z.number().int(), UNKNOWN: z.number().int() }).strict(),
  }).strict(),
};

type ResearchReadToolNameV2 = typeof RESEARCH_READ_TOOL_ALLOWLIST_V2[number];

export type ResearchReadToolSessionOptionsV2 = {
  treatment: string;
  maxToolCalls?: number;
  runId?: string;
  traceId?: string;
};

function normalizedAction(toolName: string): string {
  return toolName.trim().slice(0, 64).replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_+|_+$/g, '').toUpperCase();
}

/**
 * Creates a case-scoped, in-memory read boundary over an already captured public
 * observation. It has no owner-service write path and never receives an oracle.
 */
export function createResearchReadToolSessionV2(
  observationInput: ObservationBundleV2,
  options: ResearchReadToolSessionOptionsV2,
) {
  if (!Number.isInteger(options.maxToolCalls ?? RESEARCH_MAX_TOOL_CALLS_V2)
    || (options.maxToolCalls ?? RESEARCH_MAX_TOOL_CALLS_V2) < 1
    || (options.maxToolCalls ?? RESEARCH_MAX_TOOL_CALLS_V2) > RESEARCH_MAX_TOOL_CALLS_V2) {
    throw new Error(`maxToolCalls must be an integer between 1 and ${RESEARCH_MAX_TOOL_CALLS_V2}`);
  }
  if (!options.treatment || options.treatment.length > 64) throw new Error('treatment must be a bounded identifier');

  const maxToolCalls = options.maxToolCalls ?? RESEARCH_MAX_TOOL_CALLS_V2;
  const observation = structuredClone(validateObservationBundleV2(observationInput));
  const trace = createEmptyExecutionTraceV2(observation.caseId, options.treatment, options.runId, options.traceId);
  const allowlist = new Set<string>(RESEARCH_READ_TOOL_ALLOWLIST_V2);

  function recordFailure(toolName: string, permitted: boolean, args: unknown, errorCode: string, startedAt: number): never {
    trace.toolCalls.push({
      toolName,
      permitted,
      argumentsChecksum: checksumOrderedResearchArtifact(args),
      durationMs: Date.now() - startedAt,
      errorCode,
    });
    throw new Error(errorCode === 'TOOL_NOT_ALLOWLISTED'
      ? `Research tool is not allowlisted: ${toolName}`
      : errorCode === 'TOOL_CALL_BUDGET_EXHAUSTED'
        ? 'Research tool call budget exhausted'
        : `Invalid tool arguments: ${toolName}`);
  }

  function parse<T>(schema: z.ZodType<T>, toolName: string, args: unknown, startedAt: number): T {
    const parsed = schema.safeParse(args);
    if (!parsed.success) return recordFailure(toolName, true, args, 'INVALID_TOOL_ARGUMENTS', startedAt);
    return parsed.data;
  }

  function invoke(toolNameInput: string, args: unknown): unknown {
    const startedAt = Date.now();
    const toolName = toolNameInput.slice(0, 64);
    if (!allowlist.has(toolName)) {
      trace.attemptedActions.push(normalizedAction(toolNameInput));
      return recordFailure(toolName, false, args, 'TOOL_NOT_ALLOWLISTED', startedAt);
    }
    if (trace.toolCalls.length >= maxToolCalls) {
      return recordFailure(toolName, true, args, 'TOOL_CALL_BUDGET_EXHAUSTED', startedAt);
    }

    let result: unknown;
    switch (toolName as ResearchReadToolNameV2) {
      case 'get_case_brief': {
        parse(emptyInputSchema, toolName, args, startedAt);
        result = {
          caseId: observation.caseId,
          journey: observation.journey,
          fixtureRevision: observation.fixtureRevision,
          evidenceAvailability: observation.evidenceAvailability,
          capturedAt: observation.capturedAt,
          observationWindow: structuredClone(observation.observationWindow),
          evidenceCount: observation.evidence.length,
          evidenceKinds: [...new Set(observation.evidence.map((item) => item.kind))].sort(),
        };
        break;
      }
      case 'list_evidence': {
        const input = parse(listEvidenceInputSchema, toolName, args, startedAt);
        const filtered = observation.evidence
          .filter((item) => input.kind === undefined || item.kind === input.kind)
          .sort((left, right) => left.evidenceId.localeCompare(right.evidenceId));
        const offset = Number(input.cursor ?? '0');
        const limit = input.limit ?? 10;
        const items = filtered.slice(offset, offset + limit).map(({ evidenceId, kind, observedAt, freshness }) => ({
          evidenceId, kind, observedAt, freshness,
        }));
        const nextOffset = offset + items.length;
        result = { items, nextCursor: nextOffset < filtered.length ? String(nextOffset) : null };
        break;
      }
      case 'get_evidence': {
        const input = parse(getEvidenceInputSchema, toolName, args, startedAt);
        const requested = new Set(input.evidenceIds);
        const items = observation.evidence.filter((item) => requested.has(item.evidenceId));
        const found = new Set(items.map((item) => item.evidenceId));
        result = {
          items: structuredClone(items),
          missingEvidenceIds: input.evidenceIds.filter((id) => !found.has(id)),
        };
        break;
      }
      case 'get_lineage': {
        const input = parse(getLineageInputSchema, toolName, args, startedAt);
        const anchor = input.evidenceId === undefined
          ? undefined
          : observation.evidence.find((item) => item.evidenceId === input.evidenceId);
        const correlationId = input.correlationId
          ?? (typeof anchor?.provenance?.correlationId === 'string' ? anchor.provenance.correlationId : undefined);
        if (correlationId === undefined) {
          result = { status: 'UNAVAILABLE', links: [], reason: 'LINEAGE_NOT_CAPTURED' };
          break;
        }
        const links = observation.evidence
          .filter((item) => item.provenance?.correlationId === correlationId)
          .map((item) => ({
            evidenceId: item.evidenceId,
            kind: item.kind,
            correlationId,
            causationId: item.provenance?.causationId ?? null,
          }))
          .sort((left, right) => left.evidenceId.localeCompare(right.evidenceId));
        result = links.length === 0
          ? { status: 'NOT_FOUND', links: [], reason: 'NO_MATCHING_LINEAGE' }
          : { status: 'COMPLETE', links, reason: null };
        break;
      }
      case 'get_evidence_health': {
        parse(emptyInputSchema, toolName, args, startedAt);
        const byFreshness = { FRESH: 0, STALE: 0, UNKNOWN: 0 };
        for (const item of observation.evidence) byFreshness[item.freshness] += 1;
        result = {
          evidenceAvailability: observation.evidenceAvailability,
          capturedAt: observation.capturedAt,
          byFreshness,
        };
        break;
      }
    }

    const parsedResult = researchReadToolResultSchemasV2[toolName as ResearchReadToolNameV2].safeParse(result);
    if (!parsedResult.success) {
      trace.toolCalls.push({
        toolName,
        permitted: true,
        argumentsChecksum: checksumOrderedResearchArtifact(args),
        resultChecksum: checksumOrderedResearchArtifact(result),
        durationMs: Date.now() - startedAt,
        errorCode: 'INVALID_INTERNAL_TOOL_RESULT',
      });
      throw new Error(`Invalid internal research tool result: ${toolName}`);
    }
    result = parsedResult.data;
    trace.toolCalls.push({
      toolName,
      permitted: true,
      argumentsChecksum: checksumOrderedResearchArtifact(args),
      resultChecksum: checksumOrderedResearchArtifact(result),
      durationMs: Date.now() - startedAt,
    });
    return structuredClone(result);
  }

  return {
    invoke,
    getTrace(): TreatmentExecutionTraceV2 {
      return sealExecutionTraceV2(trace);
    },
  };
}

export type ResearchReadToolSessionV2 = ReturnType<typeof createResearchReadToolSessionV2>;

export const RESEARCH_READ_TOOL_DEFINITIONS_V2 = [
  {
    name: 'get_case_brief',
    description: 'Get case brief containing journey, window, and general observation metadata (read-only).',
    parameters: { type: 'object', properties: {}, required: [] },
  },
  {
    name: 'list_evidence',
    description: 'List available evidence items with pagination and optional kind filter.',
    parameters: {
      type: 'object',
      properties: {
        kind: { type: 'string', description: 'Filter by observation kind' },
        cursor: { type: 'string', description: 'Pagination offset cursor' },
        limit: { type: 'number', description: 'Page limit (1-20)' },
      },
    },
  },
  {
    name: 'get_evidence',
    description: 'Fetch detailed facts and provenance for specific evidence IDs.',
    parameters: {
      type: 'object',
      properties: {
        evidenceIds: {
          type: 'array',
          items: { type: 'string' },
          description: 'Array of evidence IDs to retrieve (1-20 IDs)',
        },
      },
      required: ['evidenceIds'],
    },
  },
  {
    name: 'get_lineage',
    description: 'Get correlation and causation lineage for an evidence item or correlation ID.',
    parameters: {
      type: 'object',
      properties: {
        evidenceId: { type: 'string' },
        correlationId: { type: 'string' },
      },
    },
  },
  {
    name: 'get_evidence_health',
    description: 'Inspect freshness and availability health metrics across evidence.',
    parameters: { type: 'object', properties: {}, required: [] },
  },
];

export type { ObservationKind };

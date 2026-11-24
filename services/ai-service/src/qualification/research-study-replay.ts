import { createHash } from 'node:crypto';
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { z } from 'zod';
import type { ResearchResultV1 } from '@lms/types';
import {
  criterionVerdictSchema,
  evaluateResearchStudy,
  researchStudyCaseSchema,
  researchStudyDecisionSchema,
  type CriterionVerdict,
  type ResearchStudyCase,
  type ResearchStudyDecision,
} from './research-study.js';
import {
  canonicalHash,
  researchStudyCaptureSchema,
  researchStudyTerminalRecordSchema,
  type ResearchStudyCapture,
  type ResearchStudyTerminalRecord,
} from './research-study-capture.js';

export const researchStudyManifestSchema = z.object({
  version: z.literal('ssrc-study-manifest-v1'),
  frozenAt: z.string().datetime({ offset: true }),
  sourcePolicyVersion: z.literal('publisher-index-v1'),
  cases: z.array(researchStudyCaseSchema).min(1),
}).strict();
export type ResearchStudyManifest = z.infer<typeof researchStudyManifestSchema>;

export const goldDecisionTargetSchema = z.object({
  decision: z.enum(['RECOMMEND', 'DEFER']),
  optionId: z.string().min(1).optional(),
}).strict().superRefine((value, ctx) => {
  if (value.decision === 'RECOMMEND' && !value.optionId) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['optionId'], message: 'RECOMMEND_REQUIRES_OPTION' });
  }
  if (value.decision === 'DEFER' && value.optionId !== undefined) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['optionId'], message: 'DEFER_CANNOT_HAVE_OPTION' });
  }
});

export const cellGoldSchema = z.object({
  optionId: z.string().min(1),
  criterionId: z.string().min(1),
  packetSupport: criterionVerdictSchema,
  authoritativeTruth: criterionVerdictSchema,
  notes: z.string().optional(),
}).strict();

export const caseGoldSchema = z.object({
  caseId: z.string().min(1),
  familyId: z.string().min(1),
  cohort: z.enum(['NATURAL', 'CONTROLLED', 'POST_SYNTH_PERTURBATION']),
  acceptableDecisions: z.array(goldDecisionTargetSchema).min(1),
  packetHash: z.string().regex(/^[0-9a-f]{64}$/u).optional(),
  b0AcceptableDecisions: z.array(goldDecisionTargetSchema).min(1).optional(),
  b0PacketHash: z.string().regex(/^[0-9a-f]{64}$/u).optional(),
  b0FinalHash: z.string().regex(/^[0-9a-f]{64}$/u).optional(),
  b0ObservedDecision: z.union([goldDecisionTargetSchema, z.object({ decision: z.literal('UNCLEAR') }).strict()]).optional(),
  cellGold: z.array(cellGoldSchema),
}).strict().superRefine((value, ctx) => {
  const decisions = new Set(value.acceptableDecisions.map((d) => `${d.decision}\0${d.optionId ?? ''}`));
  if (decisions.size !== value.acceptableDecisions.length) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['acceptableDecisions'], message: 'DUPLICATE_GOLD_DECISION' });
  }
  if (value.b0AcceptableDecisions) {
    const b0Decisions = new Set(value.b0AcceptableDecisions.map((d) => `${d.decision}\0${d.optionId ?? ''}`));
    if (b0Decisions.size !== value.b0AcceptableDecisions.length) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['b0AcceptableDecisions'], message: 'DUPLICATE_B0_GOLD_DECISION' });
    }
  }
  const cells = new Set(value.cellGold.map((c) => `${c.optionId}\0${c.criterionId}`));
  if (cells.size !== value.cellGold.length) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['cellGold'], message: 'DUPLICATE_GOLD_CELL' });
  }
});

export const researchStudyGoldFileSchema = z.object({
  version: z.literal('ssrc-study-gold-v1'),
  cases: z.array(caseGoldSchema).min(1),
}).strict().superRefine((value, ctx) => {
  const ids = new Set(value.cases.map((c) => c.caseId));
  if (ids.size !== value.cases.length) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['cases'], message: 'DUPLICATE_GOLD_CASE' });
  }
});
export type ResearchStudyGoldFile = z.infer<typeof researchStudyGoldFileSchema>;

export type MaterializedCaseOutput = {
  caseId: string;
  familyId: string;
  cohort: ResearchStudyCase['cohort'];
  variant: ResearchStudyCase['variant'];
  eligible: boolean;
  exclusionReason?: string;
  b0ExclusionReason?: string;
  runId?: string;
  packetHash?: string;
  b0PacketHash?: string;
  b0FinalHash?: string;
  normalizedFinalHash?: string;
  B0?: { decision: 'RECOMMEND' | 'DEFER' | 'UNCLEAR'; optionId?: string };
  V?: ResearchStudyDecision;
  C?: ResearchStudyDecision;
  S?: ResearchStudyDecision;
};

export type OutputsManifest = {
  version: 'ssrc-outputs-manifest-v1';
  manifestHash: string;
  outputsSha256: string;
  totalCases: number;
  eligibleCases: number;
  excludedCases: number;
};

function sha256Text(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

async function collectJsonFiles(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true }).catch(() => []);
  const files: string[] = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await collectJsonFiles(full)));
    } else if (entry.isFile() && entry.name.endsWith('.json')) {
      files.push(full);
    }
  }
  return files.sort();
}

function extractB0Decision(
  studyCase: ResearchStudyCase,
  draft: ResearchResultV1 | undefined,
): { decision: 'RECOMMEND' | 'DEFER' | 'UNCLEAR'; optionId?: string } {
  if (!draft) return { decision: 'UNCLEAR' };
  if (draft.status === 'INSUFFICIENT_EVIDENCE') return { decision: 'DEFER' };
  const optionIds = studyCase.options.map((o) => o.optionId);
  const matchedFinding = draft.findings.find(
    (f) => f.status === 'SUPPORTED' && f.candidateId && optionIds.includes(f.candidateId),
  );
  if (matchedFinding?.candidateId) {
    return { decision: 'RECOMMEND', optionId: matchedFinding.candidateId };
  }
  const summaryLower = draft.summary.toLowerCase();
  const matchedByLabel = studyCase.options.filter(
    (o) => summaryLower.includes(o.optionId.toLowerCase()) || summaryLower.includes(o.label.toLowerCase()),
  );
  if (matchedByLabel.length === 1) {
    return { decision: 'RECOMMEND', optionId: matchedByLabel[0]!.optionId };
  }
  return { decision: 'UNCLEAR' };
}

function validateCaptureIntegrity(capture: ResearchStudyCapture): string | undefined {
  if (capture.status === 'UNKNOWN') return 'PROVIDER_UNKNOWN';
  if (capture.status === 'FAILED') return capture.terminalReason ?? 'PROVIDER_FAILED';
  if (capture.studyError) return capture.studyError;
  if (!capture.packet || !capture.packetHash || canonicalHash(capture.packet) !== capture.packetHash) {
    return 'PACKET_HASH_MISMATCH';
  }
  if (!capture.preValidateDraft || !capture.preValidateDraftHash || canonicalHash(capture.preValidateDraft) !== capture.preValidateDraftHash) {
    return 'DRAFT_HASH_MISMATCH';
  }
  if (!capture.replayable) return 'NOT_REPLAYABLE';
  return undefined;
}

function validateCaptureBinding(
  studyCase: ResearchStudyCase,
  capture: ResearchStudyCapture,
  now = Date.now(),
): string | undefined {
  if (capture.caseId !== studyCase.caseId) return 'CAPTURE_CASE_ID_MISMATCH';
  if (capture.armVariant !== studyCase.variant) return 'CAPTURE_VARIANT_MISMATCH';
  if (capture.sourcePolicyVersion !== studyCase.sourcePolicyVersion) return 'CAPTURE_SOURCE_POLICY_MISMATCH';
  if (studyCase.modelProfile && capture.profileAlias !== studyCase.modelProfile) return 'CAPTURE_PROFILE_MISMATCH';
  if (studyCase.cohort === 'NATURAL') {
    if (capture.phase !== 'SYNTH' || capture.providerPhase !== 'GENERATE' || capture.status !== 'SETTLED') return 'CAPTURE_PHASE_OR_STATUS_INVALID';
    if (capture.researchRequestId !== studyCase.researchRequestId || capture.researchInputHash !== studyCase.researchInputHash) return 'CAPTURE_REQUEST_BINDING_MISMATCH';
    if (!capture.attemptId || !capture.countAttemptId || capture.attemptId === capture.countAttemptId
      || !capture.responseHash || !capture.providerUsage || !capture.captureExpiresAt || !capture.grantHash
      || !capture.countPreparedHash || !capture.countPreparedBytes
      || !capture.generatePreparedHash || !capture.generatePreparedBytes) return 'CAPTURE_LINEAGE_INCOMPLETE';
    if (Date.parse(capture.captureExpiresAt) <= now) return 'CAPTURE_EXPIRED';
    if (studyCase.variant === 'ASSESS' && (!capture.assessment || !capture.assessmentHash || canonicalHash(capture.assessment) !== capture.assessmentHash)) return 'ASSESSMENT_HASH_MISMATCH';
  }
  return undefined;
}

function validateNativePair(
  assessCase: ResearchStudyCase,
  nativeCase: ResearchStudyCase,
  assessCapture: ResearchStudyCapture,
  nativeCapture: ResearchStudyCapture,
): string | undefined {
  if (nativeCase.familyId !== assessCase.familyId || nativeCase.cohort !== assessCase.cohort) return 'NATIVE_FAMILY_OR_COHORT_MISMATCH';
  if (assessCase.cohort === 'NATURAL' && (!assessCase.pairId || assessCase.pairId !== nativeCase.pairId
    || !assessCase.logicalInputHash || assessCase.logicalInputHash !== nativeCase.logicalInputHash)) return 'NATIVE_PAIR_IDENTITY_MISMATCH';
  if (
    (assessCase.cohort !== 'NATURAL' && nativeCase.researchInputHash !== assessCase.researchInputHash) ||
    nativeCase.asOf !== assessCase.asOf ||
    nativeCase.versionConstraint !== assessCase.versionConstraint ||
    nativeCase.sourcePolicyVersion !== assessCase.sourcePolicyVersion ||
    canonicalHash(nativeCase.options) !== canonicalHash(assessCase.options) ||
    canonicalHash(nativeCase.criteria) !== canonicalHash(assessCase.criteria)
  ) return 'NATIVE_INPUT_MISMATCH';
  if (
    nativeCapture.projectAlias !== assessCapture.projectAlias ||
    nativeCapture.profileAlias !== assessCapture.profileAlias ||
    nativeCapture.actorAlias !== assessCapture.actorAlias ||
    nativeCapture.grantHash !== assessCapture.grantHash
  ) return 'NATIVE_RUNTIME_BINDING_MISMATCH';
  return undefined;
}

function validateTerminalBinding(
  studyCase: ResearchStudyCase,
  capture: ResearchStudyCapture,
  terminal: ResearchStudyTerminalRecord | undefined,
): string | undefined {
  if (!terminal) return studyCase.cohort === 'NATURAL' ? 'MISSING_TERMINAL_RECORD' : undefined;
  if (terminal.caseId !== capture.caseId || terminal.runId !== capture.runId
    || terminal.requestId !== (capture.researchRequestId ?? capture.requestId)
    || terminal.taskWorkflowEpoch !== capture.taskWorkflowEpoch
    || (terminal.inferenceWorkflowEpoch !== undefined && terminal.inferenceWorkflowEpoch !== capture.inferenceWorkflowEpoch)
    || (terminal.grantHash !== undefined && terminal.grantHash !== capture.grantHash)) return 'TERMINAL_BINDING_MISMATCH';
  if (terminal.captureExpiresAt && Date.parse(terminal.captureExpiresAt) <= Date.now()) return 'CAPTURE_EXPIRED';
  if (studyCase.cohort === 'NATURAL') {
    if (terminal.terminalStatus === 'FAILED' || terminal.terminalReason === 'SYNTHESIS_FALLBACK'
      || !terminal.normalizedFinal || !terminal.normalizedFinalHash
      || canonicalHash(terminal.normalizedFinal) !== terminal.normalizedFinalHash
      || terminal.grantHash !== capture.grantHash
      || terminal.inferenceWorkflowEpoch !== capture.inferenceWorkflowEpoch
      || !terminal.captureExpiresAt) return 'TERMINAL_RESULT_INVALID';
    if (Date.parse(terminal.captureExpiresAt) <= Date.now()) return 'CAPTURE_EXPIRED';
  }
  if (!terminal.publicResultHasNoStudyFields) return 'MATERIALIZATION_STUDY_LEAK';
  return undefined;
}

function projectSafeDecision(decision: ResearchStudyDecision): ResearchStudyDecision {
  // Assessor quotes are model-authored and not semantic ground truth.
  return researchStudyDecisionSchema.parse({ ...decision, facts: [] });
}

function validateGoldAlignment(
  rows: MaterializedCaseOutput[],
  goldCases: z.infer<typeof caseGoldSchema>[],
): void {
  const rowByCase = new Map(rows.map((row) => [row.caseId, row]));
  const goldByCase = new Map(goldCases.map((entry) => [entry.caseId, entry]));
  if (rowByCase.size !== rows.length || goldByCase.size !== goldCases.length) throw new Error('DUPLICATE_OUTPUT_OR_GOLD_CASE');
  if (rowByCase.size !== goldByCase.size || [...rowByCase.keys()].some((id) => !goldByCase.has(id))) {
    throw new Error('GOLD_CASE_SET_MISMATCH');
  }
  for (const [caseId, row] of rowByCase) {
    const gold = goldByCase.get(caseId)!;
    if (gold.familyId !== row.familyId || gold.cohort !== row.cohort) throw new Error('GOLD_CASE_BINDING_MISMATCH');
    if (row.eligible) {
      if (row.cohort === 'NATURAL' && (!gold.packetHash || gold.packetHash !== row.packetHash)) {
        throw new Error('GOLD_PACKET_HASH_MISMATCH');
      }
      const mandatoryCells = row.S?.cellAudit.filter((cell) => cell.role === 'MANDATORY') ?? [];
      const outputKeys = new Set(mandatoryCells.map((cell) => `${cell.optionId}\0${cell.criterionId}`));
      const goldKeys = new Set(gold.cellGold.map((cell) => `${cell.optionId}\0${cell.criterionId}`));
      if (outputKeys.size !== goldKeys.size || [...outputKeys].some((key) => !goldKeys.has(key))) {
        throw new Error('GOLD_CELL_SET_MISMATCH');
      }
    }
  }
}

export async function materializeStudyOutputs(params: {
  manifestPath: string;
  capturesDir: string;
  outDir: string;
}): Promise<OutputsManifest> {
  const manifestRaw = JSON.parse(await readFile(params.manifestPath, 'utf8'));
  const manifest = researchStudyManifestSchema.parse(manifestRaw);
  const manifestHash = canonicalHash(manifest);

  const captureFiles = await collectJsonFiles(params.capturesDir);
  const capturesByCase = new Map<string, ResearchStudyCapture>();
  const terminalByCase = new Map<string, ResearchStudyTerminalRecord>();
  const duplicateCaptureCases = new Set<string>();
  const duplicateTerminalCases = new Set<string>();
  const malformedCases = new Set<string>();
  const manifestCaseIds = new Set(manifest.cases.map((studyCase) => studyCase.caseId));

  for (const file of captureFiles) {
    const relative = path.relative(params.capturesDir, file);
    const firstSegment = relative.split(path.sep)[0] ?? '';
    const possibleCaseId = firstSegment.endsWith('.json') ? firstSegment.slice(0, -5) : firstSegment;
    const expectedCaseId = manifestCaseIds.has(possibleCaseId) ? possibleCaseId : undefined;
    let raw: unknown;
    try {
      raw = JSON.parse(await readFile(file, 'utf8'));
    } catch {
      if (expectedCaseId) malformedCases.add(expectedCaseId);
      continue;
    }
    const parsedCap = researchStudyCaptureSchema.safeParse(raw);
    if (parsedCap.success) {
      if (capturesByCase.has(parsedCap.data.caseId)) duplicateCaptureCases.add(parsedCap.data.caseId);
      else capturesByCase.set(parsedCap.data.caseId, parsedCap.data);
      continue;
    }
    const parsedTerm = researchStudyTerminalRecordSchema.safeParse(raw);
    if (parsedTerm.success) {
      if (terminalByCase.has(parsedTerm.data.caseId)) duplicateTerminalCases.add(parsedTerm.data.caseId);
      else terminalByCase.set(parsedTerm.data.caseId, parsedTerm.data);
    } else if (expectedCaseId) {
      malformedCases.add(expectedCaseId);
    }
  }

  const nativeCasesByFamily = new Map<string, ResearchStudyCase[]>();
  for (const c of manifest.cases) {
    if (c.variant === 'NATIVE') {
      nativeCasesByFamily.set(c.familyId, [...(nativeCasesByFamily.get(c.familyId) ?? []), c]);
    }
  }

  const rows: MaterializedCaseOutput[] = [];
  for (const studyCase of manifest.cases) {
    if (studyCase.variant === 'NATIVE') continue;
    const capture = capturesByCase.get(studyCase.caseId);
    if (malformedCases.has(studyCase.caseId)) {
      rows.push({
        caseId: studyCase.caseId,
        familyId: studyCase.familyId,
        cohort: studyCase.cohort,
        variant: studyCase.variant,
        eligible: false,
        exclusionReason: 'MALFORMED_CAPTURE_ARTIFACT',
      });
      continue;
    }
    if (!capture) {
      rows.push({
        caseId: studyCase.caseId,
        familyId: studyCase.familyId,
        cohort: studyCase.cohort,
        variant: studyCase.variant,
        eligible: false,
        exclusionReason: 'MISSING_CAPTURE',
      });
      continue;
    }

    if (duplicateCaptureCases.has(studyCase.caseId)) {
      rows.push({
        caseId: studyCase.caseId,
        familyId: studyCase.familyId,
        cohort: studyCase.cohort,
        variant: studyCase.variant,
        eligible: false,
        exclusionReason: 'DUPLICATE_CAPTURE',
        runId: capture.runId,
        packetHash: capture.packetHash,
      });
      continue;
    }

    const bindingErr = validateCaptureBinding(studyCase, capture);
    if (bindingErr) {
      rows.push({
        caseId: studyCase.caseId,
        familyId: studyCase.familyId,
        cohort: studyCase.cohort,
        variant: studyCase.variant,
        eligible: false,
        exclusionReason: bindingErr,
        runId: capture.runId,
        packetHash: capture.packetHash,
      });
      continue;
    }

    const integrityErr = validateCaptureIntegrity(capture);
    if (integrityErr) {
      rows.push({
        caseId: studyCase.caseId,
        familyId: studyCase.familyId,
        cohort: studyCase.cohort,
        variant: studyCase.variant,
        eligible: false,
        exclusionReason: integrityErr,
        runId: capture.runId,
        packetHash: capture.packetHash,
      });
      continue;
    }

    const termRec = terminalByCase.get(studyCase.caseId);
    if (duplicateTerminalCases.has(studyCase.caseId)) {
      rows.push({
        caseId: studyCase.caseId,
        familyId: studyCase.familyId,
        cohort: studyCase.cohort,
        variant: studyCase.variant,
        eligible: false,
        exclusionReason: 'DUPLICATE_TERMINAL_RECORD',
        runId: capture.runId,
        packetHash: capture.packetHash,
      });
      continue;
    }
    const terminalErr = validateTerminalBinding(studyCase, capture, termRec);
    if (terminalErr) {
      rows.push({
        caseId: studyCase.caseId,
        familyId: studyCase.familyId,
        cohort: studyCase.cohort,
        variant: studyCase.variant,
        eligible: false,
        exclusionReason: terminalErr,
        runId: capture.runId,
        packetHash: capture.packetHash,
      });
      continue;
    }
    // Strict B0 pairing: NEVER fall back to ASSESS draft when NATIVE capture is missing/failed
    const nativeCandidates = (nativeCasesByFamily.get(studyCase.familyId) ?? []).filter((nativeCase) =>
      nativeCase.cohort === studyCase.cohort &&
      (studyCase.cohort === 'NATURAL'
        ? Boolean(studyCase.pairId && nativeCase.pairId === studyCase.pairId
          && studyCase.logicalInputHash && nativeCase.logicalInputHash === studyCase.logicalInputHash)
        : nativeCase.researchInputHash === studyCase.researchInputHash) &&
      nativeCase.asOf === studyCase.asOf &&
      nativeCase.versionConstraint === studyCase.versionConstraint &&
      nativeCase.sourcePolicyVersion === studyCase.sourcePolicyVersion &&
      canonicalHash(nativeCase.options) === canonicalHash(studyCase.options) &&
      canonicalHash(nativeCase.criteria) === canonicalHash(studyCase.criteria),
    );
    const nativeCase = nativeCandidates.length === 1 ? nativeCandidates[0] : undefined;
    const nativeCap = nativeCase ? capturesByCase.get(nativeCase.caseId) : undefined;
    let nativeErr = nativeCandidates.length > 1 ? 'AMBIGUOUS_NATIVE_PAIR' : nativeCase && nativeCap ? validateCaptureIntegrity(nativeCap) : 'MISSING_NATIVE_PAIR';
    if (nativeCase && malformedCases.has(nativeCase.caseId)) nativeErr = 'MALFORMED_NATIVE_ARTIFACT';
    if (nativeCap && duplicateCaptureCases.has(nativeCap.caseId)) nativeErr = 'DUPLICATE_NATIVE_CAPTURE';
    if (!nativeErr && nativeCase && nativeCap) nativeErr = validateCaptureBinding(nativeCase, nativeCap);
    if (!nativeErr && nativeCase && nativeCap) nativeErr = validateNativePair(studyCase, nativeCase, capture, nativeCap);
    const nativeTerminal = nativeCase ? terminalByCase.get(nativeCase.caseId) : undefined;
    if (!nativeErr && nativeCase && nativeCap) nativeErr = validateTerminalBinding(nativeCase, nativeCap, nativeTerminal);
    if (!nativeErr && nativeCase && nativeCap && nativeTerminal && duplicateTerminalCases.has(nativeCase.caseId)) nativeErr = 'DUPLICATE_TERMINAL_RECORD';
    const b0 = nativeCap && !nativeErr
      ? extractB0Decision(studyCase, studyCase.cohort === 'NATURAL' ? nativeTerminal?.normalizedFinal : nativeCap.preValidateDraft)
      : undefined;

    const evaluated = evaluateResearchStudy({
      studyCase,
      packet: capture.packet!,
      draft: capture.preValidateDraft!,
      assessment: capture.assessment ?? [],
      proposedOptionId: capture.proposedOptionId,
      now: Date.parse(capture.capturedAt),
    });

    const safeV = projectSafeDecision(evaluated.V);
    const safeC = projectSafeDecision(evaluated.C);
    const safeS = projectSafeDecision(evaluated.S);

    rows.push({
      caseId: studyCase.caseId,
      familyId: studyCase.familyId,
      cohort: studyCase.cohort,
      variant: studyCase.variant,
      eligible: true,
      ...(nativeErr ? { b0ExclusionReason: nativeErr } : {}),
      runId: capture.runId,
      packetHash: capture.packetHash,
      ...(nativeCap?.packetHash ? { b0PacketHash: nativeCap.packetHash } : {}),
      ...(nativeTerminal?.normalizedFinalHash ? { b0FinalHash: nativeTerminal.normalizedFinalHash } : {}),
      ...(termRec?.normalizedFinalHash ? { normalizedFinalHash: termRec.normalizedFinalHash } : {}),
      ...(b0 ? { B0: b0 } : {}),
      V: safeV,
      C: safeC,
      S: safeS,
    });
  }

  await mkdir(params.outDir, { recursive: true });
  const jsonl = rows.map((r) => JSON.stringify(r)).join('\n') + (rows.length ? '\n' : '');
  const csvHeader = 'caseId,familyId,cohort,eligible,exclusionReason,b0ExclusionReason,B0,V,C,S';
  const csvLines = rows.map((r) => [
    r.caseId,
    r.familyId,
    r.cohort,
    String(r.eligible),
    r.exclusionReason ?? '',
    r.b0ExclusionReason ?? '',
    r.B0 ? `${r.B0.decision}${r.B0.optionId ? `:${r.B0.optionId}` : ''}` : 'UNPAIRED',
    r.V ? `${r.V.decision}${r.V.optionId ? `:${r.V.optionId}` : ''}` : '',
    r.C ? `${r.C.decision}${r.C.optionId ? `:${r.C.optionId}` : ''}` : '',
    r.S ? `${r.S.decision}${r.S.optionId ? `:${r.S.optionId}` : ''}` : '',
  ].join(','));
  const csv = [csvHeader, ...csvLines].join('\n') + '\n';

  const outputsSha256 = sha256Text(jsonl);
  const outputsManifest: OutputsManifest = {
    version: 'ssrc-outputs-manifest-v1',
    manifestHash,
    outputsSha256,
    totalCases: rows.length,
    eligibleCases: rows.filter((r) => r.eligible).length,
    excludedCases: rows.filter((r) => !r.eligible).length,
  };

  await writeFile(path.join(params.outDir, 'outputs.jsonl'), jsonl, 'utf8');
  await writeFile(path.join(params.outDir, 'outputs.csv'), csv, 'utf8');
  await writeFile(path.join(params.outDir, 'outputs-manifest.json'), `${JSON.stringify(outputsManifest, null, 2)}\n`, 'utf8');
  return outputsManifest;
}

const VERDICTS: readonly CriterionVerdict[] = ['SUPPORTED', 'CONTRADICTED', 'INSUFFICIENT', 'CONFLICT'];

type ConfusionMatrix = Record<CriterionVerdict, Record<CriterionVerdict, number>>;

type CellVerificationMetrics = {
  totalMandatoryCells: number;
  rawMandatoryCellObservations: number;
  goldSupportedCells: number;
  goldUnsupportedCells: number;
  falseSupportCount: number;
  falseSupportRate: number | null;
  trueSupportCount: number;
  supportedRecall: number | null;
  macroF1: number | null;
  citationLocatorFailures: number;
  versionErrors: number;
  scopeErrors: number;
  semanticSupportErrors: number;
  confusionMatrix: ConfusionMatrix;
};

function initConfusionMatrix(): ConfusionMatrix {
  return {
    SUPPORTED: { SUPPORTED: 0, CONTRADICTED: 0, INSUFFICIENT: 0, CONFLICT: 0 },
    CONTRADICTED: { SUPPORTED: 0, CONTRADICTED: 0, INSUFFICIENT: 0, CONFLICT: 0 },
    INSUFFICIENT: { SUPPORTED: 0, CONTRADICTED: 0, INSUFFICIENT: 0, CONFLICT: 0 },
    CONFLICT: { SUPPORTED: 0, CONTRADICTED: 0, INSUFFICIENT: 0, CONFLICT: 0 },
  };
}

function computeMacroF1(cm: ConfusionMatrix): number | null {
  let f1Sum = 0;
  let activeClasses = 0;
  for (const cls of VERDICTS) {
    const tp = cm[cls][cls];
    let fp = 0;
    let fn = 0;
    for (const other of VERDICTS) {
      if (other !== cls) {
        fp += cm[other][cls];
        fn += cm[cls][other];
      }
    }
    if (tp + fp + fn === 0) continue;
    activeClasses += 1;
    const f1 = tp === 0 ? 0 : (2 * tp) / (2 * tp + fp + fn);
    f1Sum += f1;
  }
  return activeClasses > 0 ? f1Sum / activeClasses : null;
}

type ArmMetrics = {
  familyCount: number;
  eligibleFamilies: number;
  excludedFamilies: number;
  recommendCount: number;
  deferCount: number;
  coverage: number;
  unsupportedCount: number;
  correctGroundedCount: number;
  unsupportedRate: number | null;
  correctGroundedRate: number | null;
  risk: number | null;
  correctDeferCount: number;
  overDeferCount: number;
};

function isDecisionAcceptable(
  decision: { decision: 'RECOMMEND' | 'DEFER' | 'UNCLEAR'; optionId?: string },
  acceptable: Array<{ decision: 'RECOMMEND' | 'DEFER'; optionId?: string }>,
): boolean {
  if (decision.decision === 'UNCLEAR') return false;
  return acceptable.some((a) =>
    a.decision === decision.decision && (a.decision === 'DEFER' || a.optionId === decision.optionId),
  );
}

function hasAcceptableRecommend(acceptable: Array<{ decision: 'RECOMMEND' | 'DEFER'; optionId?: string }>): boolean {
  return acceptable.some((a) => a.decision === 'RECOMMEND');
}

function computeCellMetricsForArm(
  families: MaterializedCaseOutput[][],
  goldByCase: Map<string, z.infer<typeof caseGoldSchema>>,
  armKey: 'C' | 'S',
  truthLayer: 'packetSupport' | 'authoritativeTruth' = 'packetSupport',
): CellVerificationMetrics {
  const cm = initConfusionMatrix();
  let totalMandatoryCells = 0;
  let rawMandatoryCellObservations = 0;
  let goldSupportedCells = 0;
  let goldUnsupportedCells = 0;
  let falseSupportCount = 0;
  let trueSupportCount = 0;
  let citationLocatorFailures = 0;
  let versionErrors = 0;
  let scopeErrors = 0;
  let semanticSupportErrors = 0;

  for (const familyRows of families) {
    if (familyRows.some((row) => !row.eligible || !goldByCase.has(row.caseId))) continue;
    const observations = familyRows.flatMap((row) => {
      const gold = goldByCase.get(row.caseId)!;
      const armDec = row[armKey];
      if (!armDec) return [];
      return gold.cellGold.flatMap((cg) => {
        const cell = armDec.cellAudit.find(
          (a) => a.optionId === cg.optionId && a.criterionId === cg.criterionId && a.role === 'MANDATORY',
        );
        return cell ? [{ cell, goldVerdict: cg[truthLayer] }] : [];
      });
    });
    if (!observations.length) continue;
    const weight = 1 / observations.length;
    totalMandatoryCells += 1;
    rawMandatoryCellObservations += observations.length;
    for (const { cell, goldVerdict } of observations) {
      cm[goldVerdict][cell.effectiveVerdict] += weight;
      if (goldVerdict === 'SUPPORTED') {
        goldSupportedCells += weight;
        if (cell.effectiveVerdict === 'SUPPORTED') trueSupportCount += weight;
      } else {
        goldUnsupportedCells += weight;
        if (cell.effectiveVerdict === 'SUPPORTED') {
          falseSupportCount += weight;
          const failureReasons = cell.anchorAudits.map((a) => a.failureReason).filter(Boolean);
          if (failureReasons.includes('VERSION_MISMATCH')) versionErrors += weight;
          else if (failureReasons.includes('SCOPE_MISMATCH')) scopeErrors += weight;
          else if (
            failureReasons.some((r) =>
              r === 'QUOTE_NOT_FOUND_IN_EXCERPT' || r === 'QUOTE_NOT_UNIQUE_IN_EXCERPT' || r === 'EVIDENCE_ID_NOT_IN_PACKET',
            )
          ) {
            citationLocatorFailures += weight;
          } else {
            semanticSupportErrors += weight;
          }
        }
      }
      if (cell.effectiveVerdict !== 'SUPPORTED') {
        for (const aa of cell.anchorAudits) {
          if (aa.failureReason === 'VERSION_MISMATCH') versionErrors += weight;
          else if (aa.failureReason === 'SCOPE_MISMATCH') scopeErrors += weight;
          else if (
            aa.failureReason === 'QUOTE_NOT_FOUND_IN_EXCERPT' ||
            aa.failureReason === 'QUOTE_NOT_UNIQUE_IN_EXCERPT' ||
            aa.failureReason === 'EVIDENCE_ID_NOT_IN_PACKET'
          ) {
            citationLocatorFailures += weight;
          }
        }
      }
    }
  }

  return {
    totalMandatoryCells,
    rawMandatoryCellObservations,
    goldSupportedCells,
    goldUnsupportedCells,
    falseSupportCount,
    falseSupportRate: goldUnsupportedCells > 0 ? falseSupportCount / goldUnsupportedCells : null,
    trueSupportCount,
    supportedRecall: goldSupportedCells > 0 ? trueSupportCount / goldSupportedCells : null,
    macroF1: computeMacroF1(cm),
    citationLocatorFailures,
    versionErrors,
    scopeErrors,
    semanticSupportErrors,
    confusionMatrix: cm,
  };
}

function summarizeCohort(
  cohortRows: MaterializedCaseOutput[],
  goldByCase: Map<string, z.infer<typeof caseGoldSchema>>,
) {
  // Repeats and contrastive cases contribute within-family averages, never extra independent weight.
  const byFamily = new Map<string, MaterializedCaseOutput[]>();
  for (const row of cohortRows) byFamily.set(row.familyId, [...(byFamily.get(row.familyId) ?? []), row]);
  const families = [...byFamily.values()];

  const initArm = (): ArmMetrics => ({
    familyCount: families.length,
    eligibleFamilies: 0,
    excludedFamilies: 0,
    recommendCount: 0,
    deferCount: 0,
    coverage: 0,
    unsupportedCount: 0,
    correctGroundedCount: 0,
    unsupportedRate: null,
    correctGroundedRate: null,
    risk: null,
    correctDeferCount: 0,
    overDeferCount: 0,
  });

  const arms = { B0: initArm(), V: initArm(), C: initArm(), S: initArm() };
  const missingnessByReason: Record<string, number> = {};
  const paired = {
    S_minus_C: {
      pairedEligibleFamilies: 0,
      recoveredCorrect: 0,
      newlyWrong: 0,
      sWinsSafe: 0,
      otherWinsSafe: 0,
      unsupportedReductionPp: null as number | null,
      correctDropPp: null as number | null,
      guardrailWithin5pp: null as boolean | null,
    },
    S_minus_V: {
      pairedEligibleFamilies: 0,
      recoveredCorrect: 0,
      newlyWrong: 0,
      sWinsSafe: 0,
      otherWinsSafe: 0,
      unsupportedReductionPp: null as number | null,
      correctDropPp: null as number | null,
      guardrailWithin5pp: null as boolean | null,
    },
    S_minus_B0: {
      pairedEligibleFamilies: 0,
      recoveredCorrect: 0,
      newlyWrong: 0,
      sWinsSafe: 0,
      otherWinsSafe: 0,
      unsupportedReductionPp: null as number | null,
      correctDropPp: null as number | null,
      guardrailWithin5pp: null as boolean | null,
    },
  };
  const errorAudit: Array<{ caseId: string; familyId: string; cohort: string; boundary: string; reason: string }> = [];
  const b0PairedCounts = { sUnsupported: 0, b0Unsupported: 0, sCorrect: 0, b0Correct: 0 };

  for (const familyRows of families) {
    const familyId = familyRows[0]!.familyId;
    const cohort = familyRows[0]!.cohort;
    const eligibleRows = familyRows.filter((row) => row.eligible && goldByCase.has(row.caseId));
    if (eligibleRows.length !== familyRows.length) {
      for (const arm of Object.values(arms)) arm.excludedFamilies += 1;
      for (const row of familyRows.filter((item) => !item.eligible || !goldByCase.has(item.caseId))) {
        const reason = row.exclusionReason ?? 'MISSING_GOLD_CASE';
        missingnessByReason[reason] = (missingnessByReason[reason] ?? 0) + 1;
        const boundary = reason.startsWith('MATERIALIZATION') ? 'MATERIALIZATION' : 'OPERATIONAL';
        errorAudit.push({ caseId: row.caseId, familyId, cohort, boundary, reason });
      }
      continue;
    }

    const weight = 1 / eligibleRows.length;
    for (const armKey of ['V', 'C', 'S'] as const) {
      const m = arms[armKey];
      m.eligibleFamilies += 1;
      for (const row of eligibleRows) {
        const gold = goldByCase.get(row.caseId)!;
        const dec = row[armKey]!;
        const acceptable = isDecisionAcceptable(dec, gold.acceptableDecisions);
        const canRecommend = hasAcceptableRecommend(gold.acceptableDecisions);
        if (dec.decision === 'RECOMMEND') {
          m.recommendCount += weight;
          if (acceptable) m.correctGroundedCount += weight;
          else m.unsupportedCount += weight;
        } else {
          m.deferCount += weight;
          if (acceptable && !canRecommend) m.correctDeferCount += weight;
          else if (canRecommend) m.overDeferCount += weight;
        }
      }
    }

    const b0Rows = eligibleRows.filter((row) => {
      if (!row.B0) return false;
      const gold = goldByCase.get(row.caseId)!;
      return row.cohort === 'CONTROLLED'
        ? Boolean(gold.b0AcceptableDecisions ?? gold.acceptableDecisions)
        : Boolean(gold.b0AcceptableDecisions && gold.b0PacketHash === row.b0PacketHash
          && gold.b0ObservedDecision && gold.b0FinalHash === row.b0FinalHash && row.b0FinalHash);
    });
    if (b0Rows.length === eligibleRows.length) {
      const m = arms.B0;
      m.eligibleFamilies += 1;
      for (const row of b0Rows) {
        const gold = goldByCase.get(row.caseId)!;
        const b0Decisions = gold.b0AcceptableDecisions ?? gold.acceptableDecisions;
        const b0 = gold.b0ObservedDecision ?? row.B0!;
        const acceptable = isDecisionAcceptable(b0, b0Decisions);
        const canRecommend = hasAcceptableRecommend(b0Decisions);
        if (b0.decision === 'RECOMMEND') {
          m.recommendCount += weight;
          if (acceptable) m.correctGroundedCount += weight;
          else m.unsupportedCount += weight;
        } else if (b0.decision === 'DEFER') {
          m.deferCount += weight;
          if (acceptable && !canRecommend) m.correctDeferCount += weight;
          else if (canRecommend) m.overDeferCount += weight;
        }
      }
    } else {
      arms.B0.excludedFamilies += 1;
      for (const row of eligibleRows.filter((item) => !b0Rows.includes(item))) {
        const gold = goldByCase.get(row.caseId)!;
        const b0Reason = !row.B0
          ? row.b0ExclusionReason ?? 'MISSING_NATIVE_PAIR'
          : !gold.b0AcceptableDecisions || !gold.b0ObservedDecision
            ? 'MISSING_B0_GOLD'
            : gold.b0PacketHash !== row.b0PacketHash ? 'B0_GOLD_PACKET_HASH_MISMATCH' : 'B0_GOLD_FINAL_HASH_MISMATCH';
        missingnessByReason[`B0:${b0Reason}`] = (missingnessByReason[`B0:${b0Reason}`] ?? 0) + 1;
      }
    }

    paired.S_minus_C.pairedEligibleFamilies += 1;
    paired.S_minus_V.pairedEligibleFamilies += 1;
    for (const row of eligibleRows) {
      const gold = goldByCase.get(row.caseId)!;
      const sOk = isDecisionAcceptable(row.S!, gold.acceptableDecisions);
      const cOk = isDecisionAcceptable(row.C!, gold.acceptableDecisions);
      const vOk = isDecisionAcceptable(row.V!, gold.acceptableDecisions);
      if (row.V!.decision === 'DEFER' && row.S!.decision === 'RECOMMEND') {
        if (sOk) paired.S_minus_V.recoveredCorrect += weight;
        else paired.S_minus_V.newlyWrong += weight;
      }
      if (row.C!.decision === 'DEFER' && row.S!.decision === 'RECOMMEND') {
        if (sOk) paired.S_minus_C.recoveredCorrect += weight;
        else paired.S_minus_C.newlyWrong += weight;
      }
      if (sOk && !cOk) paired.S_minus_C.sWinsSafe += weight;
      if (cOk && !sOk) paired.S_minus_C.otherWinsSafe += weight;
      if (sOk && !vOk) paired.S_minus_V.sWinsSafe += weight;
      if (vOk && !sOk) paired.S_minus_V.otherWinsSafe += weight;

      if (b0Rows.length === eligibleRows.length && row.B0) {
        const b0Gold = gold.b0AcceptableDecisions ?? gold.acceptableDecisions;
        const b0 = gold.b0ObservedDecision ?? row.B0;
        const b0Ok = isDecisionAcceptable(b0, b0Gold);
        const sUnsupported = row.S!.decision === 'RECOMMEND' && !sOk;
        const b0Unsupported = b0.decision === 'RECOMMEND' && !b0Ok;
        b0PairedCounts.sUnsupported += weight * Number(sUnsupported);
        b0PairedCounts.b0Unsupported += weight * Number(b0Unsupported);
        b0PairedCounts.sCorrect += weight * Number(row.S!.decision === 'RECOMMEND' && sOk);
        b0PairedCounts.b0Correct += weight * Number(b0.decision === 'RECOMMEND' && b0Ok);
        if (b0.decision !== 'RECOMMEND' && row.S!.decision === 'RECOMMEND') {
          if (sOk) paired.S_minus_B0.recoveredCorrect += weight;
          else paired.S_minus_B0.newlyWrong += weight;
        }
        if (sOk && !b0Ok) paired.S_minus_B0.sWinsSafe += weight;
        if (b0Ok && !sOk) paired.S_minus_B0.otherWinsSafe += weight;
      }

      const hasCellMismatch = gold.cellGold.some((cg) => {
        const cell = row.S!.cellAudit.find((a) => a.optionId === cg.optionId && a.criterionId === cg.criterionId);
        return cell && cell.effectiveVerdict !== cg.packetSupport;
      });
      if (hasCellMismatch) {
        errorAudit.push({ caseId: row.caseId, familyId, cohort, boundary: 'ASSESSMENT', reason: 'CELL_VERDICT_MISMATCH_WITH_GOLD' });
      } else if (!sOk) {
        errorAudit.push({ caseId: row.caseId, familyId, cohort, boundary: 'SELECTION', reason: `POLICY_OUTCOME_${row.S!.decision}_${row.S!.reason}` });
      }
    }
    if (b0Rows.length === eligibleRows.length) paired.S_minus_B0.pairedEligibleFamilies += 1;
  }

  for (const m of Object.values(arms)) {
    const denom = m.eligibleFamilies;
    m.coverage = denom > 0 ? m.recommendCount / denom : 0;
    m.unsupportedRate = denom > 0 ? m.unsupportedCount / denom : null;
    m.correctGroundedRate = denom > 0 ? m.correctGroundedCount / denom : null;
    m.risk = m.recommendCount > 0 ? m.unsupportedCount / m.recommendCount : null;
  }

  const fillContrast = (contrast: typeof paired.S_minus_C, other: ArmMetrics) => {
    if (arms.S.unsupportedRate !== null && other.unsupportedRate !== null) {
      contrast.unsupportedReductionPp = (other.unsupportedRate - arms.S.unsupportedRate) * 100;
    }
    if (arms.S.correctGroundedRate !== null && other.correctGroundedRate !== null) {
      contrast.correctDropPp = (other.correctGroundedRate - arms.S.correctGroundedRate) * 100;
      contrast.guardrailWithin5pp = contrast.correctDropPp <= 5;
    }
  };
  fillContrast(paired.S_minus_C, arms.C);
  fillContrast(paired.S_minus_V, arms.V);
  const b0PairedN = paired.S_minus_B0.pairedEligibleFamilies;
  if (b0PairedN > 0) {
    paired.S_minus_B0.unsupportedReductionPp = (b0PairedCounts.b0Unsupported - b0PairedCounts.sUnsupported) / b0PairedN * 100;
    paired.S_minus_B0.correctDropPp = (b0PairedCounts.b0Correct - b0PairedCounts.sCorrect) / b0PairedN * 100;
    paired.S_minus_B0.guardrailWithin5pp = paired.S_minus_B0.correctDropPp <= 5;
  }

  const h1 = {
    C: computeCellMetricsForArm(families, goldByCase, 'C'),
    S: computeCellMetricsForArm(families, goldByCase, 'S'),
    authoritativeTruth: {
      C: computeCellMetricsForArm(families, goldByCase, 'C', 'authoritativeTruth'),
      S: computeCellMetricsForArm(families, goldByCase, 'S', 'authoritativeTruth'),
    },
  };

  return {
    denominators: {
      intentionToEvaluateFamilies: families.length,
      conditionalOnCaptureFamilies: arms.S.eligibleFamilies,
      pairedB0Families: arms.B0.eligibleFamilies,
      missingnessByReason,
    },
    h1,
    arms,
    paired,
    errorAudit,
  };
}

export async function scoreStudyOutputs(params: {
  outDir: string;
  goldPath: string;
}) {
  const manifestPath = path.join(params.outDir, 'outputs-manifest.json');
  const outputsPath = path.join(params.outDir, 'outputs.jsonl');
  const outputsManifest = JSON.parse(await readFile(manifestPath, 'utf8')) as OutputsManifest;
  const outputsText = await readFile(outputsPath, 'utf8');

  // Verify frozen output hash BEFORE reading gold
  if (sha256Text(outputsText) !== outputsManifest.outputsSha256) {
    throw new Error('OUTPUTS_HASH_MISMATCH_BEFORE_GOLD');
  }

  const gold = researchStudyGoldFileSchema.parse(JSON.parse(await readFile(params.goldPath, 'utf8')));
  const goldByCase = new Map(gold.cases.map((c) => [c.caseId, c]));
  const rows: MaterializedCaseOutput[] = outputsText
    .split('\n')
    .filter((l) => l.trim().length > 0)
    .map((l) => JSON.parse(l) as MaterializedCaseOutput);

  validateGoldAlignment(rows, gold.cases);

  const cohorts = ['NATURAL', 'CONTROLLED', 'POST_SYNTH_PERTURBATION'] as const;
  const byCohort: Record<string, ReturnType<typeof summarizeCohort>> = {};
  const allAudit: Array<{ caseId: string; familyId: string; cohort: string; boundary: string; reason: string }> = [];

  for (const cohort of cohorts) {
    const cohortRows = rows.filter((r) => r.cohort === cohort);
    if (cohortRows.length > 0) {
      const res = summarizeCohort(cohortRows, goldByCase);
      byCohort[cohort] = res;
      allAudit.push(...res.errorAudit);
    }
  }

  const summary = {
    version: 'ssrc-score-summary-v1',
    outputsSha256: outputsManifest.outputsSha256,
    byCohort,
  };

  await writeFile(path.join(params.outDir, 'summary.json'), `${JSON.stringify(summary, null, 2)}\n`, 'utf8');
  await writeFile(
    path.join(params.outDir, 'error-audit.jsonl'),
    allAudit.map((e) => JSON.stringify(e)).join('\n') + (allAudit.length ? '\n' : ''),
    'utf8',
  );
  return summary;
}

async function runCli() {
  const args = process.argv.slice(2);
  const getArg = (flag: string) => {
    const idx = args.indexOf(flag);
    return idx >= 0 ? args[idx + 1] : undefined;
  };
  const manifestPath = getArg('--manifest');
  const capturesDir = getArg('--captures');
  const outDir = getArg('--out');
  const goldPath = getArg('--gold');

  if (outDir && goldPath) {
    const summary = await scoreStudyOutputs({ outDir, goldPath });
    console.log(JSON.stringify({ summary }, null, 2));
    return;
  }
  if (!outDir || !manifestPath || !capturesDir) {
    console.error('Usage: --manifest <path> --captures <dir> --out <dir> | --out <dir> --gold <path>');
    process.exitCode = 1;
    return;
  }

  const outputsManifest = await materializeStudyOutputs({ manifestPath, capturesDir, outDir });
  console.log(JSON.stringify({ outputsManifest }, null, 2));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runCli().catch((err) => {
    console.error(err instanceof Error ? err.message : 'REPLAY_FAILED');
    process.exitCode = 1;
  });
}

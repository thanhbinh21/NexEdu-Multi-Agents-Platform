import { createHash, randomUUID } from 'node:crypto';
import { lstat, mkdir, realpath, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { z } from 'zod';
import { AI_REQUEST_MAX_BYTES, RESEARCH_GRAPH_BOUNDS, researchEvidenceV1Schema, researchResultV1Schema } from '@lms/types';
import { serviceBodyHash } from '@lms/nestjs-common/service-auth';
import { researchCriterionAssessmentSchema } from './research-study.js';

const sha256 = z.string().regex(/^[0-9a-f]{64}$/u);
const safeRef = z.string().trim().min(1).max(160).regex(/^[a-zA-Z0-9][a-zA-Z0-9._:-]*$/u);
const timestamp = z.string().datetime({ offset: true });

export const researchStudyCaptureSchema = z.object({
  version: z.literal(1),
  caseId: safeRef,
  runId: safeRef,
  armVariant: z.enum(['NATIVE', 'ASSESS']),
  grantHash: sha256.optional(),
  actorAlias: safeRef,
  taskWorkflowEpoch: z.number().int().positive(),
  inferenceWorkflowEpoch: z.number().int().positive(),
  requestId: z.string().uuid(),
  researchRequestId: z.string().uuid().optional(),
  researchInputHash: sha256.optional(),
  attemptId: safeRef.optional(),
  countAttemptId: z.string().uuid().optional(),
  providerPhase: z.enum(['COUNT_TOKENS', 'GENERATE']).optional(),
  responseHash: sha256.optional(),
  assessmentHash: sha256.optional(),
  captureExpiresAt: timestamp.optional(),
  providerUsage: z.object({
    inputTokens: z.number().int().nonnegative(),
    outputTokens: z.number().int().nonnegative(),
  }).strict().optional(),
  phase: z.enum(['PLAN', 'DECIDE', 'SYNTH']),
  sourcePolicyVersion: z.string().trim().min(1).max(120),
  projectAlias: safeRef,
  profileAlias: safeRef,
  status: z.enum(['ADMITTED', 'SETTLED', 'FAILED', 'UNKNOWN']),
  schemaHash: sha256,
  promptHash: sha256,
  packet: z.array(researchEvidenceV1Schema).max(RESEARCH_GRAPH_BOUNDS.maxSources).optional(),
  packetHash: sha256.optional(),
  packetOmittedReason: z.string().trim().min(1).max(160).optional(),
  countPreparedHash: sha256.optional(),
  countPreparedBytes: z.number().int().nonnegative().optional(),
  generatePreparedHash: sha256.optional(),
  generatePreparedBytes: z.number().int().nonnegative().optional(),
  preValidateDraft: researchResultV1Schema.optional(),
  preValidateDraftHash: sha256.optional(),
  normalizedFinalHash: sha256.optional(),
  terminalReason: z.string().trim().min(1).max(160).optional(),
  assessment: z.array(researchCriterionAssessmentSchema).max(18).optional(),
  proposedOptionId: safeRef.optional(),
  studyError: z.string().trim().min(1).max(160).optional(),
  replayable: z.boolean(),
  capturedAt: timestamp,
}).strict();
export type ResearchStudyCapture = z.infer<typeof researchStudyCaptureSchema>;

export function canonicalHash(value: unknown): string {
  return serviceBodyHash(value);
}

export function sha256Hex(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

type CaptureSource = { publisherKey: string; rightsRef: string };

export function studyCaptureAllowsSources(approved: readonly CaptureSource[], sources: readonly CaptureSource[]): boolean {
  return sources.every((item) => approved.some((source) =>
    source.publisherKey === item.publisherKey && source.rightsRef === item.rightsRef));
}

type CaptureSnapshot = { normalizedUrl?: string; contentHash: string };

export function studyCaptureAllowsSnapshots(approved: readonly CaptureSnapshot[] | undefined, sources: readonly CaptureSnapshot[]): boolean {
  return !approved || sources.every(item => approved.some(snapshot =>
    snapshot.normalizedUrl === item.normalizedUrl && snapshot.contentHash === item.contentHash));
}

function resolveCapturePaths(env: NodeJS.ProcessEnv): { root: string; dir: string } | undefined {
  if (env.NEXEDU_RESEARCH_STUDY_CAPTURE_ENABLED !== 'true') return undefined;
  const rawDir = env.NEXEDU_RESEARCH_STUDY_CAPTURE_DIR?.trim();
  if (!rawDir) return undefined;

  const defaultRoot = path.resolve(process.cwd(), 'docs/research/ssrc-2026/study-v1/captures');
  const configuredRoot = env.NEXEDU_RESEARCH_STUDY_CAPTURE_ROOT?.trim()
    ? path.resolve(env.NEXEDU_RESEARCH_STUDY_CAPTURE_ROOT.trim())
    : defaultRoot;

  const target = path.resolve(rawDir);
  const rel = path.relative(configuredRoot, target);
  if (rel === '..' || rel.startsWith(`..${path.sep}`) || path.isAbsolute(rel)) {
    return undefined;
  }
  return { root: configuredRoot, dir: target };
}

export function resolveAuthorizedCaptureDir(env: NodeJS.ProcessEnv = process.env): string | undefined {
  return resolveCapturePaths(env)?.dir;
}

async function captureDirectory(env: NodeJS.ProcessEnv, ...segments: string[]): Promise<string> {
  const config = resolveCapturePaths(env);
  if (!config) throw new Error('CAPTURE_DISABLED_OR_UNAUTHORIZED');
  const root = await realpath(config.root);
  let dir = root;
  const relative = path.relative(config.root, config.dir);
  for (const segment of [...relative.split(path.sep).filter(Boolean), ...segments]) {
    dir = path.join(dir, segment);
    await mkdir(dir, { mode: 0o700 }).catch((error: NodeJS.ErrnoException) => {
      if (error.code !== 'EEXIST') throw error;
    });
    const info = await lstat(dir);
    if (!info.isDirectory() || info.isSymbolicLink()) throw new Error('CAPTURE_PATH_UNAUTHORIZED');
  }
  if (await realpath(dir) !== dir) throw new Error('CAPTURE_PATH_UNAUTHORIZED');
  return dir;
}

export async function checkResearchStudyCaptureSink(env = process.env): Promise<boolean> {
  try {
    const dir = await captureDirectory(env);
    const probe = path.join(dir, `.probe-${randomUUID()}`);
    await writeFile(probe, '', { flag: 'wx', mode: 0o600 });
    await unlink(probe);
    return true;
  } catch {
    return false;
  }
}

export function computeCaptureReplayable(input: {
  status: ResearchStudyCapture['status'];
  phase: ResearchStudyCapture['phase'];
  providerPhase?: ResearchStudyCapture['providerPhase'];
  armVariant: ResearchStudyCapture['armVariant'];
  packet?: unknown[];
  packetHash?: string;
  preValidateDraft?: unknown;
  preValidateDraftHash?: string;
  assessment?: unknown[];
  studyError?: string;
  attemptId?: string;
}): boolean {
  if (input.status !== 'SETTLED' || input.phase !== 'SYNTH' || !input.attemptId
    || input.providerPhase === 'COUNT_TOKENS') return false;
  if (!input.packet || !input.packetHash || canonicalHash(input.packet) !== input.packetHash) return false;
  if (!input.preValidateDraft || !input.preValidateDraftHash || canonicalHash(input.preValidateDraft) !== input.preValidateDraftHash) {
    return false;
  }
  if (input.studyError) return false;
  if (input.armVariant === 'ASSESS' && !Array.isArray(input.assessment)) return false;
  return true;
}

function sanitizeSegment(value: string): string {
  return value.replace(/[^a-zA-Z0-9._-]/gu, '_');
}

async function writeStudyRecord(
  record: { caseId: string; runId: string; captureExpiresAt?: string },
  name: string,
  env: NodeJS.ProcessEnv,
): Promise<string> {
  const encoded = `${JSON.stringify(record, null, 2)}\n`;
  if (Buffer.byteLength(encoded) > 4 * AI_REQUEST_MAX_BYTES
    || (record.captureExpiresAt && Date.parse(record.captureExpiresAt) <= Date.now())) {
    throw new Error('CAPTURE_BOUND_EXCEEDED');
  }
  const caseDir = await captureDirectory(env, sanitizeSegment(record.caseId), sanitizeSegment(record.runId));
  const filePath = path.join(caseDir, name);
  await writeFile(filePath, encoded, { flag: 'wx', encoding: 'utf8', mode: 0o600 });
  return filePath;
}

export async function writeResearchStudyCapture(
  capture: ResearchStudyCapture,
  env: NodeJS.ProcessEnv = process.env,
): Promise<{ written: boolean; filePath?: string; reason?: string }> {
  const dir = resolveAuthorizedCaptureDir(env);
  if (!dir) {
    return { written: false, reason: 'CAPTURE_DISABLED_OR_UNAUTHORIZED' };
  }

  const parsed = researchStudyCaptureSchema.safeParse(capture);
  if (!parsed.success) {
    return { written: false, reason: 'CAPTURE_SCHEMA_INVALID' };
  }

  const attemptPart = sanitizeSegment(parsed.data.attemptId ?? parsed.data.requestId);
  const fileName = `${parsed.data.phase}_${attemptPart}.json`;

  try {
    const filePath = await writeStudyRecord(parsed.data, fileName, env);
    return { written: true, filePath };
  } catch (error) {
    const code = (error as NodeJS.ErrnoException | undefined)?.code;
    if (code === 'EEXIST') {
      return { written: false, reason: 'CAPTURE_ALREADY_EXISTS' };
    }
    return { written: false, reason: 'CAPTURE_WRITE_FAILED' };
  }
}

export const researchStudyTerminalRecordSchema = z.object({
  version: z.literal(1),
  caseId: safeRef,
  runId: safeRef,
  requestId: z.string().uuid(),
  taskWorkflowEpoch: z.number().int().positive(),
  inferenceWorkflowEpoch: z.number().int().positive().optional(),
  grantHash: sha256.optional(),
  captureExpiresAt: timestamp.optional(),
  terminalStatus: z.enum(['COMPLETED', 'PARTIAL', 'FAILED']),
  terminalReason: z.string().trim().min(1).max(160).optional(),
  normalizedFinalHash: sha256.optional(),
  normalizedFinal: researchResultV1Schema.optional(),
  publicResultHasNoStudyFields: z.boolean(),
  recordedAt: timestamp,
}).strict();
export type ResearchStudyTerminalRecord = z.infer<typeof researchStudyTerminalRecordSchema>;

export async function writeResearchStudyTerminalRecord(
  record: ResearchStudyTerminalRecord,
  env: NodeJS.ProcessEnv = process.env,
): Promise<{ written: boolean; filePath?: string; reason?: string }> {
  const dir = resolveAuthorizedCaptureDir(env);
  if (!dir) {
    return { written: false, reason: 'CAPTURE_DISABLED_OR_UNAUTHORIZED' };
  }
  const parsed = researchStudyTerminalRecordSchema.safeParse(record);
  if (!parsed.success) {
    return { written: false, reason: 'TERMINAL_SCHEMA_INVALID' };
  }
  try {
    const filePath = await writeStudyRecord(parsed.data, `TERMINAL_${sanitizeSegment(parsed.data.requestId)}.json`, env);
    return { written: true, filePath };
  } catch (error) {
    const code = (error as NodeJS.ErrnoException | undefined)?.code;
    if (code === 'EEXIST') {
      return { written: false, reason: 'TERMINAL_ALREADY_EXISTS' };
    }
    return { written: false, reason: 'TERMINAL_WRITE_FAILED' };
  }
}

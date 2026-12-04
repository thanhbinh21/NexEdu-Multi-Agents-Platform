import { randomUUID } from 'node:crypto';
import { RESEARCH_MODEL_DISPATCH_MAX_AGE_MS } from '@lms/types';
import { resolveAiProcessRole } from '../process-role.js';

export { RESEARCH_MODEL_DISPATCH_MAX_AGE_MS };

const SAFE_EXECUTION_SESSION_ID = /^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,119}$/u;

let processBootStartedAt = Date.now();
let bootSessionId = `boot:${randomUUID()}`;
let testSessionIdOverride: string | undefined;

export type ResearchExecutionSessionCheck =
  | { allowed: true }
  | { allowed: false; reason: 'RESEARCH_DISPATCH_WINDOW_EXPIRED' | 'RESEARCH_EXECUTION_SESSION_STALE' };

/**
 * Resolves the active execution session identifier for Research Task dispatch fencing.
 *
 * - Explicit `NEXEDU_RESEARCH_EXECUTION_SESSION_ID`: shared across multi-process deployments
 *   and deterministic test runs.
 * - Non-development distributed roles (`api` / `dispatcher` / `worker`): scoped to
 *   `gen:<writerGeneration>` so stateless replicas share one valid session while retaining
 *   full horizontal scalability and generation-based invalidation.
 * - Development / `combined` runtime: fresh per-boot UUID so restarting `ai-service` immediately
 *   prevents prior-session Development tasks from automatically invoking models on startup.
 */
export function resolveCurrentResearchExecutionSessionId(
  writerGeneration = 1,
  env: NodeJS.ProcessEnv = process.env,
): string {
  if (testSessionIdOverride !== undefined) {
    return testSessionIdOverride;
  }
  const configured = env.NEXEDU_RESEARCH_EXECUTION_SESSION_ID?.trim();
  if (configured && SAFE_EXECUTION_SESSION_ID.test(configured)) {
    return configured;
  }
  const isDev = env.NODE_ENV === 'development';
  let role: ReturnType<typeof resolveAiProcessRole> = 'combined';
  try {
    role = resolveAiProcessRole(env);
  } catch {
    role = isDev ? 'combined' : 'api';
  }
  if (!isDev && role !== 'combined') {
    return `gen:${writerGeneration}`;
  }
  return bootSessionId;
}

export function getResearchProcessBootStartedAt(): number {
  return processBootStartedAt;
}

export function setResearchExecutionSessionIdForTest(id?: string): void {
  testSessionIdOverride = id;
}

export function resetResearchExecutionSessionForTest(options?: {
  bootStartedAtMs?: number;
  sessionId?: string;
}): void {
  testSessionIdOverride = undefined;
  processBootStartedAt = options?.bootStartedAtMs ?? Date.now();
  bootSessionId = options?.sessionId ?? `boot:${randomUUID()}`;
}

export function extractResearchExecutionSessionId(usageJournal: unknown): string | undefined {
  if (!usageJournal || typeof usageJournal !== 'object' || Array.isArray(usageJournal)) {
    return undefined;
  }
  const candidate = (usageJournal as { executionSessionId?: unknown }).executionSessionId;
  if (typeof candidate === 'string' && SAFE_EXECUTION_SESSION_ID.test(candidate)) {
    return candidate;
  }
  return undefined;
}

function isStructuredResearchJournal(usageJournal: unknown): boolean {
  if (!usageJournal || typeof usageJournal !== 'object' || Array.isArray(usageJournal)) {
    return false;
  }
  const version = (usageJournal as { version?: unknown }).version;
  return version === 1 || version === 2;
}

/**
 * Enforces the Agent 2 V1 model-dispatch authority rule:
 * a Research Task may only dispatch or retry model calls within the same valid
 * execution session and at most 30 minutes from admission (`acceptedAt`).
 */
export function evaluateResearchExecutionSessionAndWindow(args: {
  acceptedAt: Date | null | undefined;
  nowMs: number;
  usageJournal: unknown;
  currentExecutionSessionId: string;
  maxAgeMs?: number;
}): ResearchExecutionSessionCheck {
  const maxAgeMs = args.maxAgeMs ?? RESEARCH_MODEL_DISPATCH_MAX_AGE_MS;
  const acceptedMs = args.acceptedAt instanceof Date ? args.acceptedAt.getTime() : Number.NaN;
  if (!Number.isFinite(acceptedMs) || args.nowMs - acceptedMs > maxAgeMs) {
    return { allowed: false, reason: 'RESEARCH_DISPATCH_WINDOW_EXPIRED' };
  }

  const taskSessionId = extractResearchExecutionSessionId(args.usageJournal);
  if (taskSessionId !== undefined) {
    if (taskSessionId !== args.currentExecutionSessionId) {
      return { allowed: false, reason: 'RESEARCH_EXECUTION_SESSION_STALE' };
    }
    return { allowed: true };
  }

  if (isStructuredResearchJournal(args.usageJournal)) {
    return { allowed: false, reason: 'RESEARCH_EXECUTION_SESSION_STALE' };
  }

  if (acceptedMs < processBootStartedAt) {
    return { allowed: false, reason: 'RESEARCH_EXECUTION_SESSION_STALE' };
  }

  return { allowed: true };
}

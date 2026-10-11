import crypto from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import { GroundedEntailmentError, verifyGroundedClaims, type GroundedEntailmentDiagnostic } from './grounded-entailment-v4.js';
import { UnitAnswerValidationError, UNIT_ASSISTANCE_INTENTS, UNIT_ASSISTANCE_PROVIDER_SCHEMA, UNIT_ASSISTANCE_QUESTIONS, boundedUnitRejectedClaims, buildUnitAssistancePrompt, buildUnitQuoteSpans, publicUnitClaims, resolveUnitAnswerQuoteSpans, unitAnswerFromClaims, validateUnitAnswer, type UnitAnswerGroundingDiagnostic, type UnitAssistanceIntent, type UnitSupportedClaim } from './unit-explanation.domain.js';
import {
  DraftTextProviderAdapterV4,
  type ProviderCandidate,
} from './text-provider-v4.js';
import { ProviderAdapterError, type ProviderAttemptMetadata, type ProviderName } from './text-provider.js';
import { resolveApprovedSources, SourcePolicyError, type ApprovedSourceResolution } from './source-policy.js';
import { isDevelopmentOnlyGoalPack } from '../goal-pack/goal-pack-visibility.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { rejectedOutputDiagnostic } from './rejected-output-diagnostics.js';

const REQUEST_SCHEMA = z.object({ intent: z.enum(UNIT_ASSISTANCE_INTENTS as [UnitAssistanceIntent, ...UnitAssistanceIntent[]]) }).strict();
const CANDIDATE_SCHEMA = z.object({
  provider: z.enum(['gemini', 'groq']),
  model: z.string().regex(/^[A-Za-z0-9._/-]{1,128}$/),
}).strict();

const MAX_PROVIDER_ATTEMPTS_PER_DAY = 20;
const MAX_RESERVATION_ATTEMPTS = 5;
const TOTAL_DEADLINE_MS = 15_000;
const GENERATION_DEADLINE_MS = 9_000;
// Keep S5 closed at the owner boundary until exact claim-to-source relationship
// support passes a bounded acceptance. Runtime flags cannot override this gate.
const UNIT_EXPLANATION_SOURCE_SUPPORT_ACCEPTED = false;
let dailyBudgetDay = '';
let reservedProviderAttempts = 0;
let providerCallActive = false;

export class UnitExplanationError extends Error {
  constructor(readonly status: number, readonly code: string, message: string) {
    super(message);
    this.name = 'UnitExplanationError';
  }
}

type UnitActor = { userId: string; role: string };
type Intent = UnitAssistanceIntent;
type UnitRecord = {
  id: string;
  updatedAt: Date;
  sourceReferences: unknown;
  courseId: string | null;
  courseVersionId: string | null;
  lessonVersionId: string | null;
  packVersionId: string;
  packVersion: {
    id: string;
    status: string;
    version: number;
    publishedAt: Date | null;
    updatedAt: Date;
    ownerId: string;
    pack: { key: string };
  };
};

type UnitExplanationResult = {
  intent: Intent;
  question: string;
  answer: string;
  claims: ReturnType<typeof publicUnitClaims>;
  status: 'PROPOSED' | 'DISABLED' | 'FALLBACK';
  fallback: { kind: 'READ_UNIT'; unitId: string };
  label?: 'Generated answer with reviewed source support';
  provider?: ProviderName;
  model?: string;
  reason?: string;
  diagnostic?: UnitAnswerGroundingDiagnostic | GroundedEntailmentDiagnostic;
  developmentDiagnostic?: NonNullable<ReturnType<typeof rejectedOutputDiagnostic>>;
  attemptCount: number;
  attempts: readonly ProviderAttemptMetadata[];
};

function records(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value)
    ? value.filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object' && !Array.isArray(item))
    : [];
}

function sha256(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

function positiveLimit(value: string | undefined, fallback: number, maximum: number): number {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? Math.min(parsed, maximum) : fallback;
}

function reserveProviderAttempts(): { release: (attemptsUsed: number) => void } | undefined {
  if (providerCallActive) return undefined;
  const today = new Date().toISOString().slice(0, 10);
  if (today !== dailyBudgetDay) {
    dailyBudgetDay = today;
    reservedProviderAttempts = 0;
  }

  const budget = positiveLimit(process.env.UNIT_EXPLANATION_MAX_PROVIDER_ATTEMPTS_PER_DAY, MAX_PROVIDER_ATTEMPTS_PER_DAY, MAX_PROVIDER_ATTEMPTS_PER_DAY);
  if (reservedProviderAttempts + MAX_RESERVATION_ATTEMPTS > budget) return undefined;
  providerCallActive = true;
  reservedProviderAttempts += MAX_RESERVATION_ATTEMPTS;

  let released = false;
  return {
    release(attemptsUsed: number) {
      if (released) return;
      released = true;
      const used = Math.max(0, Math.min(MAX_RESERVATION_ATTEMPTS, Math.floor(attemptsUsed)));
      reservedProviderAttempts -= MAX_RESERVATION_ATTEMPTS - used;
      providerCallActive = false;
    },
  };
}

function serverBundleFrom(unit: UnitRecord): Array<Record<string, unknown>> {
  const references = records(unit.sourceReferences);
  if (references.length === 0 || references.length !== (Array.isArray(unit.sourceReferences) ? unit.sourceReferences.length : 0)) {
    throw new SourcePolicyError('SOURCE_BUNDLE_INVALID');
  }

  return references.map((reference) => {
    const grant = reference.aiProcessing && typeof reference.aiProcessing === 'object' && !Array.isArray(reference.aiProcessing)
      ? reference.aiProcessing as Record<string, unknown>
      : {};
    if (typeof grant.excerpt !== 'string') throw new SourcePolicyError('SOURCE_GRANT_REQUIRED');
    return {
      title: reference.title,
      uri: reference.uri,
      version: reference.version,
      ...(typeof reference.locator === 'string' ? { locator: reference.locator } : {}),
      excerpt: grant.excerpt,
    };
  });
}

function sourceSnapshot(unit: UnitRecord, approved: ApprovedSourceResolution): string {
  return sha256(JSON.stringify({
    unitId: unit.id,
    unitUpdatedAt: unit.updatedAt.toISOString(),
    packVersionId: unit.packVersion.id,
    packVersionStatus: unit.packVersion.status,
    packVersionUpdatedAt: unit.packVersion.updatedAt.toISOString(),
    publishedAt: unit.packVersion.publishedAt?.toISOString() ?? null,
    packOwnerId: unit.packVersion.ownerId,
    packKey: unit.packVersion.pack.key,
    sources: approved.sources.map((source) => ({
      sourceId: source.sourceId,
      uri: source.uri,
      version: source.version,
      locator: source.locator ?? null,
      excerptHash: source.excerptHash,
      dataClass: approved.dataClass,
      providers: approved.providers,
    })),
  }));
}

function buildCandidates(approved: ApprovedSourceResolution): ProviderCandidate[] {
  let configured: unknown;
  try {
    configured = JSON.parse(process.env.UNIT_EXPLANATION_PROVIDER_CANDIDATES || 'null') as unknown;
  } catch {
    return [];
  }
  const parsed = z.array(CANDIDATE_SCHEMA).min(1).max(3).safeParse(configured);
  if (!parsed.success || parsed.data.some((candidate) => !approved.providers.includes(candidate.provider))) return [];

  const candidates: ProviderCandidate[] = [];
  for (const candidate of parsed.data) {
    const key = candidate.provider === 'gemini' ? process.env.GEMINI_API_KEY : process.env.GROQ_API_KEY;
    if (!key?.trim() || /[\r\n]/.test(key)) return [];
    candidates.push({ provider: candidate.provider, model: candidate.model, apiKey: key.trim() });
  }
  return candidates;
}

function fallbackResult(input: {
  intent: Intent;
  unitId: string;
  reason?: string;
  status?: 'FALLBACK' | 'DISABLED';
  attemptCount?: number;
  attempts?: readonly ProviderAttemptMetadata[];
  diagnostic?: UnitAnswerGroundingDiagnostic | GroundedEntailmentDiagnostic;
  developmentDiagnostic?: NonNullable<ReturnType<typeof rejectedOutputDiagnostic>>;
}): UnitExplanationResult {
  const status = input.status ?? 'FALLBACK';
  return {
    intent: input.intent,
    question: UNIT_ASSISTANCE_QUESTIONS[input.intent],
    answer: '',
    claims: [],
    status,
    ...(input.reason ? { reason: input.reason } : {}),
    ...(input.diagnostic ? { diagnostic: input.diagnostic } : {}),
    ...(input.developmentDiagnostic ? { developmentDiagnostic: input.developmentDiagnostic } : {}),
    fallback: { kind: 'READ_UNIT', unitId: input.unitId },
    attemptCount: input.attemptCount ?? 0,
    attempts: input.attempts ?? [],
  };
}

function attemptsFromError(error: unknown): { attemptCount: number; attempts: readonly ProviderAttemptMetadata[] } {
  if (error instanceof ProviderAdapterError || error instanceof GroundedEntailmentError) {
    return { attemptCount: error.attemptCount, attempts: error.attempts };
  }
  return { attemptCount: 0, attempts: [] };
}

function developmentDiagnosticForRejectedOutput(input: {
  dataClass: ApprovedSourceResolution['dataClass'];
  output: string;
  diagnostic?: UnitAnswerGroundingDiagnostic | GroundedEntailmentDiagnostic;
}): NonNullable<ReturnType<typeof rejectedOutputDiagnostic>> | undefined {
  if (!input.diagnostic) return undefined;
  const boundedOutput = boundedUnitRejectedClaims(input.output)
    ?? (input.diagnostic.stage === 'OUTPUT_VALIDATION'
      && ['INVALID_JSON', 'INVALID_SCHEMA'].includes(input.diagnostic.reason)
      ? JSON.stringify({ unparsedOutput: input.output.slice(0, 8_000), truncated: input.output.length > 8_000 })
      : undefined);
  if (!boundedOutput) return undefined;
  return rejectedOutputDiagnostic({
    dataClass: input.dataClass,
    output: boundedOutput,
    stage: input.diagnostic.stage,
    reason: input.diagnostic.reason,
  });
}

@Injectable()
export class UnitExplanationService {
  constructor(private readonly prisma: PrismaService) {}

  async assist(unitId: string, rawInput: unknown, actor: UnitActor): Promise<UnitExplanationResult> {
    if (!actor.userId) throw new UnitExplanationError(401, 'AUTH_REQUIRED', 'Authentication required');
    if (!['LEARNER', 'STUDENT'].includes(actor.role.trim().toUpperCase())) {
      throw new UnitExplanationError(403, 'LEARNER_REQUIRED', 'Learner access is required');
    }
    const parsed = REQUEST_SCHEMA.safeParse(rawInput);
    if (!parsed.success) throw new UnitExplanationError(400, 'INVALID_REQUEST', 'Choose a supported Unit question without adding learner text');
    if (!/^[A-Za-z0-9:_-]{1,160}$/.test(unitId)) throw new UnitExplanationError(400, 'INVALID_UNIT_ID', 'Learning Unit identifier is invalid');

    const unit = await this.loadEligibleUnit(unitId);
    if (!unit) throw new UnitExplanationError(404, 'UNIT_NOT_FOUND', 'Published free learning Unit not found');
    const intent = parsed.data.intent;
    if (!UNIT_EXPLANATION_SOURCE_SUPPORT_ACCEPTED) {
      return fallbackResult({ intent, unitId, status: 'DISABLED', reason: 'SOURCE_SUPPORT_NOT_ACCEPTED' });
    }
    if (process.env.NODE_ENV === 'production') {
      return fallbackResult({ intent, unitId, status: 'DISABLED' });
    }
    if (process.env.UNIT_EXPLANATION_ENABLED?.trim().toLowerCase() !== 'true') {
      return fallbackResult({ intent, unitId, status: 'DISABLED' });
    }

    let approved: ApprovedSourceResolution;
    try {
      const developmentOnly = isDevelopmentOnlyGoalPack({ pack: unit.packVersion.pack });
      if (developmentOnly && (process.env.NODE_ENV === 'production' || process.env.UNIT_EXPLANATION_DEV_FIXTURE_ENABLED?.trim().toLowerCase() !== 'true')) {
        throw new SourcePolicyError('SOURCE_CLASS_FORBIDDEN');
      }
      approved = resolveApprovedSources(unit.sourceReferences, serverBundleFrom(unit), {
        ownerId: unit.packVersion.ownerId,
        developmentOnly: developmentOnly && process.env.UNIT_EXPLANATION_DEV_FIXTURE_ENABLED?.trim().toLowerCase() === 'true',
      });
    } catch (error) {
      const reason = error instanceof SourcePolicyError ? error.code : 'SOURCE_POLICY_FAILED';
      return fallbackResult({ intent, unitId, reason });
    }

    const candidates = buildCandidates(approved);
    if (candidates.length === 0) {
      return fallbackResult({ intent, unitId, reason: 'PROVIDER_NOT_CONFIGURED' });
    }

    const reservation = reserveProviderAttempts();
    if (!reservation) {
      const reason = providerCallActive ? 'CONCURRENCY_LIMIT' : 'DAILY_PROVIDER_BUDGET';
      return fallbackResult({ intent, unitId, reason });
    }

    const question = UNIT_ASSISTANCE_QUESTIONS[intent];
    const quoteSpans = buildUnitQuoteSpans(approved);
    const deadline = Date.now() + TOTAL_DEADLINE_MS;
    const attemptLedger: ProviderAttemptMetadata[] = [];
    let attemptsUsed = 0;
    let winningCandidate: ProviderCandidate | undefined;

    try {
      const generation = await new DraftTextProviderAdapterV4().generate({
        dataClassification: approved.dataClass,
        prompt: buildUnitAssistancePrompt({ intent, question, approved, quoteSpans }),
        schema: UNIT_ASSISTANCE_PROVIDER_SCHEMA,
        responseMode: 'JSON_OBJECT',
        candidates,
        maxOutputTokens: 900,
        timeoutMs: Math.min(GENERATION_DEADLINE_MS, deadline - Date.now()),
      });
      attemptsUsed += generation.attemptCount;
      attemptLedger.push(...generation.attempts);

      let claims: UnitSupportedClaim[];
      try {
        const resolvedGeneration = resolveUnitAnswerQuoteSpans(generation.text, approved, quoteSpans);
        claims = validateUnitAnswer(resolvedGeneration, approved);
      } catch (error) {
        const reason = error instanceof UnitAnswerValidationError ? error.code : 'MODEL_OUTPUT_INVALID';
        const diagnostic = error instanceof UnitAnswerValidationError ? error.diagnostic : undefined;
        const developmentDiagnostic = developmentDiagnosticForRejectedOutput({
          dataClass: approved.dataClass,
          output: generation.text,
          diagnostic,
        });
        return fallbackResult({ intent, unitId, reason, diagnostic, developmentDiagnostic, attemptCount: attemptsUsed, attempts: attemptLedger });
      }
      if (claims.length === 0 || deadline <= Date.now()) {
        return fallbackResult({ intent, unitId, reason: claims.length === 0 ? 'GROUNDING_FAIL' : 'PROVIDER_TIMEOUT', attemptCount: attemptsUsed, attempts: attemptLedger });
      }

      winningCandidate = candidates.find((candidate) => candidate.provider === generation.provider && candidate.model === generation.model);
      if (!winningCandidate) {
        return fallbackResult({ intent, unitId, reason: 'PROVIDER_CONFIGURATION_INVALID', attemptCount: attemptsUsed, attempts: attemptLedger });
      }

      let verification: Awaited<ReturnType<typeof verifyGroundedClaims>>;
      try {
        verification = await verifyGroundedClaims({
          claims,
          sources: approved.sources,
          dataClassification: approved.dataClass,
          candidate: winningCandidate,
          timeoutMs: deadline - Date.now(),
        });
        attemptsUsed += verification.attemptCount;
        attemptLedger.push(...verification.attempts);
      } catch (error) {
        const verifier = attemptsFromError(error);
        attemptsUsed += verifier.attemptCount;
        attemptLedger.push(...verifier.attempts);
        const reason = error instanceof GroundedEntailmentError ? error.code
          : error instanceof ProviderAdapterError ? error.code : 'GROUNDING_FAIL';
        const diagnostic = error instanceof GroundedEntailmentError ? error.diagnostic : undefined;
        const developmentDiagnostic = developmentDiagnosticForRejectedOutput({
          dataClass: approved.dataClass,
          output: generation.text,
          diagnostic,
        });
        return fallbackResult({ intent, unitId, reason, diagnostic, developmentDiagnostic, attemptCount: attemptsUsed, attempts: attemptLedger });
      }

      const current = await this.loadEligibleUnit(unitId);
      if (!current) return fallbackResult({ intent, unitId, reason: 'UNIT_LIFECYCLE_CHANGED', attemptCount: attemptsUsed, attempts: attemptLedger });
      let currentApproved: ApprovedSourceResolution;
      try {
        const developmentOnly = isDevelopmentOnlyGoalPack({ pack: current.packVersion.pack });
        currentApproved = resolveApprovedSources(current.sourceReferences, serverBundleFrom(current), {
          ownerId: current.packVersion.ownerId,
          developmentOnly: developmentOnly && process.env.UNIT_EXPLANATION_DEV_FIXTURE_ENABLED?.trim().toLowerCase() === 'true',
        });
      } catch {
        return fallbackResult({ intent, unitId, reason: 'SOURCE_POLICY_CHANGED', attemptCount: attemptsUsed, attempts: attemptLedger });
      }
      if (sourceSnapshot(current, currentApproved) !== sourceSnapshot(unit, approved)) {
        return fallbackResult({ intent, unitId, reason: 'SOURCE_POLICY_CHANGED', attemptCount: attemptsUsed, attempts: attemptLedger });
      }

      const safeClaims = publicUnitClaims(claims, approved.sources);
      return {
        intent,
        question,
        answer: unitAnswerFromClaims(safeClaims),
        claims: safeClaims,
        label: 'Generated answer with reviewed source support',
        status: 'PROPOSED',
        provider: generation.provider,
        model: generation.model,
        fallback: { kind: 'READ_UNIT', unitId },
        attemptCount: attemptsUsed,
        attempts: attemptLedger,
      };
    } catch (error) {
      const provider = attemptsFromError(error);
      attemptsUsed += provider.attemptCount;
      attemptLedger.push(...provider.attempts);
      const reason = error instanceof ProviderAdapterError ? error.code : 'PROVIDER_ERROR';
      return fallbackResult({ intent, unitId, reason, attemptCount: attemptsUsed, attempts: attemptLedger });
    } finally {
      reservation.release(attemptsUsed);
    }
  }

  private async loadEligibleUnit(unitId: string): Promise<UnitRecord | null> {
    const unit = await this.prisma.learningUnit.findFirst({
      where: {
        id: unitId,
        courseId: null,
        courseVersionId: null,
        lessonVersionId: null,
        packVersion: { status: 'PUBLISHED' },
      },
      select: {
        id: true,
        updatedAt: true,
        sourceReferences: true,
        courseId: true,
        courseVersionId: true,
        lessonVersionId: true,
        packVersionId: true,
        packVersion: {
          select: {
            id: true,
            status: true,
            version: true,
            publishedAt: true,
            updatedAt: true,
            ownerId: true,
            pack: { select: { key: true } },
          },
        },
      },
    });
    if (!unit || unit.courseId !== null || unit.courseVersionId !== null || unit.lessonVersionId !== null
      || unit.packVersion.status !== 'PUBLISHED' || !unit.packVersion.publishedAt) return null;

    const developmentOnly = isDevelopmentOnlyGoalPack({ pack: unit.packVersion.pack });
    if (developmentOnly && (process.env.NODE_ENV === 'production' || process.env.UNIT_EXPLANATION_DEV_FIXTURE_ENABLED?.trim().toLowerCase() !== 'true')) return null;
    return unit;
  }
}

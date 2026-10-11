import crypto from 'node:crypto';
import { z } from 'zod';
import {
  draftAssistanceFieldsSchema,
  DRAFT_ASSISTANCE_ALLOWED_FIELDS,
  sourceIdForReference,
  type DraftAssistanceFields,
} from './draft-assistance.schema.js';

const MAX_SOURCES = 8;
const MAX_SOURCE_CHARS = 8_000;
const MAX_TOTAL_SOURCE_CHARS = 24_000;

const sourceMetadataSchema = z.object({
  title: z.string().trim().min(2).max(240),
  uri: z.string().url().max(2_000),
  version: z.string().trim().min(1).max(120),
  locator: z.string().trim().min(3).max(800).optional(),
}).passthrough();

const requestedSourceSchema = z.object({
  title: z.string().trim().min(2).max(240),
  uri: z.string().url().max(2_000),
  version: z.string().trim().min(1).max(120),
  locator: z.string().trim().min(3).max(800).optional(),
  excerpt: z.string().trim().min(20),
}).strict();

const aiProcessingSchema = z.object({
  authority: z.literal('NEXEDU_EDITORIAL'),
  reviewerId: z.string().trim().min(1).max(160),
  reviewedAt: z.string().datetime(),
  dataClass: z.enum(['SYNTHETIC', 'PUBLIC_REVIEWED_RIGHTS_VERIFIED']),
  excerpt: z.string().min(20),
  excerptHash: z.string().regex(/^[a-f0-9]{64}$/),
  referenceId: z.string().regex(/^[a-f0-9]{64}$/),
  externalProcessingAllowed: z.literal(true),
  providers: z.array(z.enum(['gemini', 'groq'])).min(1).max(2)
    .refine((providers) => new Set(providers).size === providers.length),
  rightsConfirmed: z.literal(true),
  ownerId: z.string().trim().min(1).max(160),
  grantedBy: z.string().trim().min(1).max(160).nullable(),
  grantedAt: z.string().datetime().nullable(),
  baselineFields: draftAssistanceFieldsSchema.optional(),
  baselineFieldsHash: z.string().regex(/^[a-f0-9]{64}$/).optional(),
  reviewedBaselineFields: z.array(z.object({
    field: z.enum(DRAFT_ASSISTANCE_ALLOWED_FIELDS),
    value: z.union([z.string().trim().min(20).max(12_000), z.array(z.string().trim().min(2).max(4_000)).min(1).max(20)]),
    valueHash: z.string().regex(/^[a-f0-9]{64}$/),
  }).strict()).max(DRAFT_ASSISTANCE_ALLOWED_FIELDS.length).optional(),
}).strict().superRefine((grant, context) => {
  if (Boolean(grant.baselineFields) !== Boolean(grant.baselineFieldsHash)) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['baselineFieldsHash'], message: 'Baseline fields and hash must be stored together' });
  }
  if (grant.reviewedBaselineFields) {
    const seen = new Set<string>();
    for (const [index, baseline] of grant.reviewedBaselineFields.entries()) {
      if (seen.has(baseline.field)) context.addIssue({ code: z.ZodIssueCode.custom, path: ['reviewedBaselineFields', index, 'field'], message: 'A field can be reviewed only once per source' });
      seen.add(baseline.field);
      const parsed = draftAssistanceFieldsSchema.partial().safeParse({ [baseline.field]: baseline.value });
      if (!parsed.success || sha256(JSON.stringify([baseline.field, baseline.value])) !== baseline.valueHash) {
        context.addIssue({ code: z.ZodIssueCode.custom, path: ['reviewedBaselineFields', index, 'valueHash'], message: 'Reviewed field snapshot does not match its hash' });
      }
    }
  }
});

const REUSABLE_RIGHTS = new Set([
  'LICENSED_REUSE',
  'WRITTEN_PERMISSION',
  'ORIGINAL_CREATOR_CONTENT',
  'ORIGINAL_PLATFORM_CONTENT',
]);

export type SourceDataClass = 'SYNTHETIC' | 'PUBLIC_REVIEWED_RIGHTS_VERIFIED';
export type DraftAssistanceProvider = 'gemini' | 'groq';
export type ReviewedDraftField = {
  field: typeof DRAFT_ASSISTANCE_ALLOWED_FIELDS[number];
  value: string | string[];
  valueHash: string;
};

export type DraftAssistanceTrustedSource = {
  sourceId: string;
  title: string;
  uri: string;
  version: string;
  locator?: string;
  excerpt: string;
  excerptHash: string;
};

export type ApprovedSourceResolution = {
  sources: DraftAssistanceTrustedSource[];
  dataClass: SourceDataClass;
  providers: DraftAssistanceProvider[];
  baselineFields?: DraftAssistanceFields;
  reviewedBaselineFields?: Partial<Record<typeof DRAFT_ASSISTANCE_ALLOWED_FIELDS[number], string | string[]>>;
};

export class SourcePolicyError extends Error {
  constructor(readonly code: string) {
    super(code);
    this.name = 'SourcePolicyError';
  }
}

function fail(code: string): never {
  throw new SourcePolicyError(code);
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
}

function sha256(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

function sourceRightsAreReusable(value: unknown): boolean {
  const source = asRecord(value);
  if (!source || typeof source.useBasis !== 'string' || !REUSABLE_RIGHTS.has(source.useBasis)) return false;
  return typeof source.attribution === 'string' && source.attribution.trim().length > 0;
}

function isReviewedAt(value: unknown): boolean {
  return typeof value === 'string' && z.string().datetime().safeParse(value).success;
}

function parseGrant(value: unknown) {
  const parsed = aiProcessingSchema.safeParse(value);
  if (!parsed.success) fail('SOURCE_GRANT_INVALID');
  return parsed.data;
}

function assertOwnerGrant(grant: z.infer<typeof aiProcessingSchema>, ownerId: string): void {
  if (grant.ownerId !== ownerId) fail('SOURCE_GRANT_OWNER_MISMATCH');
  if (grant.grantedBy !== null && grant.grantedBy !== ownerId) fail('SOURCE_GRANT_OWNER_MISMATCH');
  if (grant.grantedBy !== ownerId || !grant.grantedAt) fail('SOURCE_GRANT_REQUIRED');
}

/** Resolve only reviewed, rights-checked source snapshots already stored on the Unit. */
export function resolveApprovedSources(
  unitSources: unknown,
  requestedBundle: unknown,
  options: { developmentOnly: boolean; ownerId: string },
): ApprovedSourceResolution {
  if (!options.ownerId.trim()) fail('SOURCE_GRANT_OWNER_MISMATCH');
  if (!Array.isArray(unitSources) || !Array.isArray(requestedBundle) || requestedBundle.length === 0) {
    fail('SOURCE_BUNDLE_INVALID');
  }
  if (requestedBundle.length > MAX_SOURCES) fail('SOURCE_BUNDLE_TOO_LARGE');

  const totalCharacters = requestedBundle.reduce((total, item) => {
    const source = asRecord(item);
    return total + (typeof source?.excerpt === 'string' ? source.excerpt.length : 0);
  }, 0);
  if (requestedBundle.some((item) => {
    const source = asRecord(item);
    return typeof source?.excerpt === 'string' && source.excerpt.length > MAX_SOURCE_CHARS;
  }) || totalCharacters > MAX_TOTAL_SOURCE_CHARS) {
    fail('SOURCE_BUNDLE_TOO_LARGE');
  }

  const parsedRequests = requestedBundle.map((item) => {
    const parsed = requestedSourceSchema.safeParse(item);
    if (!parsed.success) fail('SOURCE_BUNDLE_INVALID');
    return parsed.data;
  });

  const seen = new Set<string>();
  const resolved: Array<{ source: DraftAssistanceTrustedSource; dataClass: SourceDataClass; providers: DraftAssistanceProvider[]; baselineFields?: DraftAssistanceFields; reviewedBaselineFields?: ReviewedDraftField[] }> = [];

  for (const requested of parsedRequests) {
    const sourceId = sourceIdForReference(requested.uri, requested.version, requested.locator);
    if (seen.has(sourceId)) fail('SOURCE_BUNDLE_INVALID');
    seen.add(sourceId);

    const matchingReference = unitSources.find((candidate) => {
      const source = asRecord(candidate);
      const parsed = sourceMetadataSchema.safeParse(source);
      if (!parsed.success) return false;
      return sourceIdForReference(parsed.data.uri, parsed.data.version, parsed.data.locator) === sourceId;
    });
    const reference = asRecord(matchingReference);
    const parsedReference = sourceMetadataSchema.safeParse(reference);
    if (!reference || !parsedReference.success) fail('SOURCE_NOT_PINNED');
    const metadata = parsedReference.data;

    if (requested.title !== metadata.title) fail('SOURCE_NOT_PINNED');
    if (!isReviewedAt(reference.reviewedAt)) fail('SOURCE_REVIEW_REQUIRED');
    if (!sourceRightsAreReusable(reference)) fail('SOURCE_RIGHTS_REQUIRED');
    if (!reference.aiProcessing) fail('SOURCE_GRANT_REQUIRED');

    const grant = parseGrant(reference.aiProcessing);
    if (grant.referenceId !== sourceId || grant.excerptHash !== sha256(grant.excerpt)) fail('SOURCE_GRANT_INVALID');
    assertOwnerGrant(grant, options.ownerId);
    if (requested.excerpt !== grant.excerpt || sha256(requested.excerpt) !== grant.excerptHash) {
      fail('SOURCE_EXCERPT_MISMATCH');
    }

    let baselineFields: DraftAssistanceFields | undefined;
    if (grant.baselineFields) {
      const parsedBaseline = draftAssistanceFieldsSchema.safeParse(grant.baselineFields);
      if (!parsedBaseline.success || sha256(JSON.stringify(parsedBaseline.data)) !== grant.baselineFieldsHash) {
        fail('SOURCE_BASELINE_INVALID');
      }
      baselineFields = parsedBaseline.data;
    }
    const reviewedBaselineFields = grant.reviewedBaselineFields as ReviewedDraftField[] | undefined;

    resolved.push({
      source: {
        sourceId,
        title: metadata.title,
        uri: metadata.uri,
        version: metadata.version,
        ...(metadata.locator ? { locator: metadata.locator } : {}),
        excerpt: grant.excerpt,
        excerptHash: grant.excerptHash,
      },
      dataClass: grant.dataClass,
      providers: grant.providers,
      ...(baselineFields ? { baselineFields } : {}),
      ...(reviewedBaselineFields ? { reviewedBaselineFields } : {}),
    });
  }

  const dataClass = resolved[0]!.dataClass;
  if (resolved.some((item) => item.dataClass !== dataClass)) fail('SOURCE_CLASS_MIXED');
  if (dataClass === 'SYNTHETIC' && (!options.developmentOnly || process.env.NODE_ENV === 'production')) fail('SOURCE_CLASS_FORBIDDEN');

  const providers = (['gemini', 'groq'] as const).filter((provider) => resolved.every((item) => item.providers.includes(provider)));
  if (providers.length === 0) fail('SOURCE_PROVIDER_NOT_ALLOWED');

  const baselineCandidates = resolved.flatMap((item) => item.baselineFields ? [item.baselineFields] : []);
  let baselineFields: DraftAssistanceFields | undefined;
  if (baselineCandidates.length > 0) {
    const baselineHash = sha256(JSON.stringify(baselineCandidates[0]));
    if (baselineCandidates.length !== resolved.length || baselineCandidates.some((item) => sha256(JSON.stringify(item)) !== baselineHash)) {
      fail('SOURCE_BASELINE_INVALID');
    }
    baselineFields = baselineCandidates[0];
  }

  const reviewedFieldNames = new Set(resolved.flatMap((item) => item.reviewedBaselineFields?.map(({ field }) => field) ?? []));
  const reviewedBaselineFields: Partial<Record<typeof DRAFT_ASSISTANCE_ALLOWED_FIELDS[number], string | string[]>> = {};
  for (const field of reviewedFieldNames) {
    const snapshots = resolved.map((item) => item.reviewedBaselineFields?.find((candidate) => candidate.field === field));
    if (snapshots.some((snapshot) => !snapshot)) continue;
    const first = snapshots[0]!;
    if (snapshots.every((snapshot) => snapshot!.valueHash === first.valueHash)) reviewedBaselineFields[field] = first.value;
  }

  return {
    sources: resolved.map((item) => item.source),
    dataClass,
    providers,
    ...(baselineFields ? { baselineFields } : {}),
    ...(Object.keys(reviewedBaselineFields).length ? { reviewedBaselineFields } : {}),
  };
}

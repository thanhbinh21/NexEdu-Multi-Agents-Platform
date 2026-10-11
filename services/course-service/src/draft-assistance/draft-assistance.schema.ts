import crypto from 'node:crypto';
import { z } from 'zod';

export const DRAFT_ASSISTANCE_SCHEMA_VERSION = 'm5-extractive-draft-v1';
export const DRAFT_ASSISTANCE_PROMPT_VERSION = 'm5-public-extractive-v1';
export const DRAFT_ASSISTANCE_ALLOWED_FIELDS = [
  'summary',
  'mentalModel',
  'examples',
  'counterexamples',
  'misconceptions',
  'tradeoffs',
  'verificationCues',
] as const;

const textField = (min: number, max: number) => z.string().trim().min(min).max(max);
const listField = z.array(textField(2, 4000)).min(1).max(20);

export const draftAssistanceFieldsSchema = z.object({
  summary: textField(20, 4000),
  mentalModel: textField(20, 12000),
  examples: listField,
  counterexamples: listField,
  misconceptions: listField,
  tradeoffs: listField,
  verificationCues: listField,
}).strict();

export const draftAssistanceCitationSchema = z.object({
  sourceId: z.string().regex(/^[a-f0-9]{64}$/),
  locator: z.string().trim().min(3).max(800).optional(),
}).strict();

export const draftAssistanceProposalSchema = z.object({
  fields: draftAssistanceFieldsSchema,
  citations: z.array(draftAssistanceCitationSchema).min(1).max(20),
}).strict();

const sourceBundleInputSchema = z.object({
  title: textField(2, 240),
  uri: z.string().url().max(2000),
  version: textField(1, 120),
  locator: z.string().trim().min(3).max(800).optional(),
  excerpt: textField(20, 8000),
}).strict();

export const draftAssistanceRequestSchema = z.object({
  packVersionId: z.string().trim().min(1).max(160),
  unitId: z.string().trim().min(1).max(160),
  expectedUpdatedAt: z.string().datetime(),
  operation: z.enum(['draft', 'rewrite', 'summary', 'source_digest']).default('draft'),
  claim: textField(3, 4000),
  learnerLevel: z.enum(['BEGINNER', 'INTERMEDIATE', 'ADVANCED']),
  unitOutline: textField(3, 4000),
  sourceBundle: z.array(sourceBundleInputSchema).min(1).max(8),
  requestId: z.string().uuid().optional(),
}).strict();

export const draftAssistanceApplySchema = z.object({
  expectedUpdatedAt: z.string().datetime(),
  fields: draftAssistanceFieldsSchema.optional(),
}).strict();

export type DraftAssistanceFields = z.infer<typeof draftAssistanceFieldsSchema>;
export type DraftAssistanceCitation = z.infer<typeof draftAssistanceCitationSchema>;
export type DraftAssistanceRequest = z.infer<typeof draftAssistanceRequestSchema>;
export type DraftAssistanceSourceBundleItem = DraftAssistanceRequest['sourceBundle'][number];

export function sourceIdForReference(uri: string, version: string, locator?: string): string {
  return crypto.createHash('sha256').update(JSON.stringify({ uri: uri.trim(), version: version.trim(), locator: locator?.trim() || null })).digest('hex');
}

export function sourceBundleMetadata(items: DraftAssistanceSourceBundleItem[]) {
  return items.map(({ title, uri, version, locator }) => ({
    sourceId: sourceIdForReference(uri, version, locator),
    title,
    uri,
    version,
    ...(locator ? { locator } : {}),
  }));
}

export function sourceBundleHash(items: DraftAssistanceSourceBundleItem[]): string {
  return crypto.createHash('sha256').update(JSON.stringify(items.map((item) => ({
    ...item,
    excerpt: crypto.createHash('sha256').update(item.excerpt).digest('hex'),
  })))).digest('hex');
}

export function hasUnsafeModelText(value: unknown): boolean {
  if (typeof value === 'string') return /<\s*\/?\s*(script|iframe|object|embed|style|link)\b|javascript\s*:/i.test(value);
  if (Array.isArray(value)) return value.some(hasUnsafeModelText);
  if (value && typeof value === 'object') return Object.values(value).some(hasUnsafeModelText);
  return false;
}

export function normalizeAndValidateProposal(value: unknown) {
  if (hasUnsafeModelText(value)) throw new Error('MODEL_OUTPUT_UNSAFE_TEXT');
  const parsed = draftAssistanceProposalSchema.safeParse(value);
  if (!parsed.success) throw new Error('MODEL_OUTPUT_INVALID');
  return parsed.data;
}

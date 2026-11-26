import { z } from 'zod';
import { hashPayload } from '../../creator-path/application/creator-workflow-command.js';

export const CREATOR_METADATA_SCHEMA_VERSION = 'creator-metadata-v1';
export const CREATOR_METADATA_PROMPT_VERSION = 'creator-metadata-mock-v1';
export const CREATOR_METADATA_MOCK_MODEL = 'mock:creator-metadata-v1';

const sectionTitleTargetSchema = z.object({
  field: z.literal('sectionTitle'),
  sectionId: z.string().uuid(),
}).strict();

export const creatorMetadataTargetSchema = z.discriminatedUnion('field', [
  z.object({ field: z.literal('courseTitle') }).strict(),
  z.object({ field: z.literal('courseDescription') }).strict(),
  sectionTitleTargetSchema,
]);

export type CreatorMetadataTarget = z.infer<typeof creatorMetadataTargetSchema>;

function validateTargetSet(targets: CreatorMetadataTarget[], context: z.RefinementCtx): void {
  const seen = new Set<string>();
  for (const [index, target] of targets.entries()) {
    const key = metadataTargetKey(target);
    if (seen.has(key)) {
      context.addIssue({ code: z.ZodIssueCode.custom, path: [index], message: 'Metadata targets must be unique.' });
    }
    seen.add(key);
  }
  if (targets.filter((target) => target.field === 'sectionTitle').length > 50) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: [], message: 'Select at most 50 existing sections.' });
  }
}

export function metadataTargetKey(target: CreatorMetadataTarget): string {
  return target.field === 'sectionTitle' ? `sectionTitle:${target.sectionId}` : target.field;
}

export function canonicalMetadataTargets(targets: CreatorMetadataTarget[]): CreatorMetadataTarget[] {
  return [...targets].sort((a, b) => metadataTargetKey(a).localeCompare(metadataTargetKey(b)));
}

export const metadataTargetsSchema = z.array(creatorMetadataTargetSchema).min(1).max(52).superRefine(validateTargetSet);

export const creatorMetadataBriefSchema = z.object({
  topic: z.string().trim().min(3).max(200),
  audience: z.string().trim().min(5).max(600),
  outcomes: z.string().trim().min(10).max(2_000),
  language: z.enum(['vi', 'en']),
  instructions: z.string().trim().max(1_000).default(''),
}).strict();
export type CreatorMetadataBrief = z.infer<typeof creatorMetadataBriefSchema>;

export const createMetadataProposalSchema = z.object({
  commandId: z.string().uuid(),
  expectedRevision: z.number().int().min(0),
  context: z.string().trim().max(8_000),
  targets: metadataTargetsSchema,
  brief: creatorMetadataBriefSchema.optional(),
  providerConsent: z.object({
    accepted: z.literal(true),
    termsVersion: z.string().min(1).max(160),
    profileVersion: z.string().min(1).max(120),
  }).strict().optional(),
}).strict().refine((input) => input.brief || input.context.length >= 20, { path: ['context'], message: 'Provide a structured brief or at least 20 characters of context.' });

export const metadataTextPatchSchema = z.object({
  courseTitle: z.string().trim().min(3).max(120).optional(),
  courseDescription: z.string().trim().min(10).max(4_000).optional(),
  sectionTitles: z.array(z.object({ sectionId: z.string().uuid(), title: z.string().trim().min(2).max(120) }).strict()).max(50).optional(),
}).strict().superRefine((patch, context) => {
  if (!patch.courseTitle && !patch.courseDescription && !patch.sectionTitles?.length) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: [], message: 'Metadata proposal cannot be empty.' });
  }
  const sectionIds = patch.sectionTitles?.map(({ sectionId }) => sectionId) ?? [];
  if (new Set(sectionIds).size !== sectionIds.length) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['sectionTitles'], message: 'Section targets must be unique.' });
  }
});

export const applySelectionSchema = z.object({
  commandId: z.string().uuid(),
  expectedRevision: z.number().int().min(0),
  targets: metadataTargetsSchema,
  overrides: metadataTextPatchSchema.optional(),
}).strict();

export interface MetadataAssistanceConfig {
  enabled: boolean;
  mode: 'disabled' | 'mock' | 'gemini';
  available: boolean;
  invalid: boolean;
}

export function readMetadataAssistanceConfig(
  env: NodeJS.ProcessEnv = process.env,
): MetadataAssistanceConfig {
  const enabledValue = env.COURSE_METADATA_ASSISTANCE_ENABLED?.trim().toLowerCase() ?? 'false';
  const modeValue = env.COURSE_METADATA_ASSISTANCE_MODE?.trim().toLowerCase() ?? 'disabled';
  const invalid = !['true', 'false'].includes(enabledValue) || !['disabled', 'mock', 'gemini'].includes(modeValue);
  const enabled = enabledValue === 'true';
  const mode = modeValue === 'gemini' ? 'gemini' : modeValue === 'mock' ? 'mock' : 'disabled';
  const supportedEnvironment = env.NODE_ENV === 'development' || env.NODE_ENV === 'test';
  return {
    enabled,
    mode,
    invalid: invalid || (mode === 'mock' && !supportedEnvironment),
    available: !invalid && enabled && mode !== 'disabled' && supportedEnvironment,
  };
}

function boundedWords(value: string, maxWords: number, maxLength: number): string {
  let result = '';
  for (const rawWord of value.trim().split(/\s+/u).filter(Boolean).slice(0, maxWords)) {
    const word = Array.from(rawWord).slice(0, 32).join('');
    const next = result ? `${result} ${word}` : word;
    if (next.length > maxLength) break;
    result = next;
  }
  return result;
}

export function buildDeterministicMockPatch(input: {
  targets: CreatorMetadataTarget[];
  context: string;
  baseValues: Record<string, string>;
}): z.infer<typeof metadataTextPatchSchema> {
  const contextWords = boundedWords(input.context.replace(/[<>]/gu, ' '), 90, 3_900);
  const output: z.infer<typeof metadataTextPatchSchema> = {};
  for (const target of canonicalMetadataTargets(input.targets)) {
    if (target.field === 'courseTitle') {
      const candidate = boundedWords(input.context.replace(/[<>]/gu, ' '), 9, 120);
      output.courseTitle = candidate.length >= 3 ? candidate : 'Gợi ý khóa học';
    } else if (target.field === 'courseDescription') {
      output.courseDescription = contextWords.length >= 10
        ? contextWords
        : 'Bản gợi ý mô phỏng dựa trên nội dung Creator đã chọn.';
    } else {
      const currentTitle = input.baseValues[metadataTargetKey(target)] ?? 'Chủ đề hiện có';
      const contextLead = boundedWords(input.context.replace(/[<>]/gu, ' '), 4, 40);
      const sectionLead = boundedWords(currentTitle.replace(/[<>]/gu, ' '), 5, 65);
      output.sectionTitles ??= [];
      output.sectionTitles.push({
        sectionId: target.sectionId,
        title: `${contextLead || 'Chủ đề mới'}: ${sectionLead || 'Chủ đề hiện có'}`.trim(),
      });
    }
  }
  return metadataTextPatchSchema.parse(output);
}

export function metadataSourceHash(input: {
  actorId: string;
  courseId: string;
  revision: number;
  targets: CreatorMetadataTarget[];
  baseValues: Record<string, string>;
  context: string;
}): string {
  return hashPayload({
    schemaVersion: CREATOR_METADATA_SCHEMA_VERSION,
    actorId: input.actorId,
    courseId: input.courseId,
    revision: input.revision,
    targets: canonicalMetadataTargets(input.targets),
    baseValues: Object.fromEntries(Object.entries(input.baseValues).sort(([a], [b]) => a.localeCompare(b))),
    context: input.context.trim(),
  });
}

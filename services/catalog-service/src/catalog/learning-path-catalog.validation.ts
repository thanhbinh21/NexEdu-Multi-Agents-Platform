import { z } from 'zod';
import { validateCatalogGraph } from '@lms/types';

const slugKey = z.string().trim().regex(/^[a-z0-9][a-z0-9-]{1,79}$/);

const selectionSchema = z.object({
  mode: z.enum(['KNOWLEDGE', 'INTERVIEW']),
  topicKey: slugKey.optional(),
  roleKey: slugKey.optional(),
}).strict().superRefine((selection, context) => {
  if (selection.mode === 'KNOWLEDGE' && selection.roleKey) context.addIssue({ code: z.ZodIssueCode.custom, path: ['roleKey'], message: 'Knowledge paths cannot declare an interview role' });
  if (selection.mode === 'INTERVIEW' && selection.topicKey) context.addIssue({ code: z.ZodIssueCode.custom, path: ['topicKey'], message: 'Interview paths use a role selection' });
  if (selection.mode === 'INTERVIEW' && !selection.roleKey) context.addIssue({ code: z.ZodIssueCode.custom, path: ['roleKey'], message: 'Interview paths require a role selection' });
});

const unitKey = z.string().trim().regex(/^[A-Z0-9_:-]{2,120}$/);

const learnMoreSchema = z.object({
  title: z.string().trim().min(2).max(240),
  uri: z.string().url().max(2000).refine((value) => {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password;
  }, 'Source references require safe HTTP(S) URLs'),
  owner: z.string().trim().min(2).max(160),
  version: z.string().trim().min(1).max(120),
  accessedAt: z.string().datetime(),
  locator: z.string().trim().min(3).max(800).optional(),
  useBasis: z.enum(['REFERENCE_LINK_ONLY', 'LICENSED_REUSE', 'WRITTEN_PERMISSION', 'ORIGINAL_CREATOR_CONTENT', 'ORIGINAL_PLATFORM_CONTENT', 'UNKNOWN']).optional(),
  attribution: z.string().trim().max(1000).optional(),
}).strict();

const referenceSchema = z.object({
  packVersionId: z.string().trim().min(1).max(160),
  unitKey,
}).strict();

const optionalCourseSchema = z.object({
  courseId: z.string().trim().min(1).max(160),
  courseVersionId: z.string().trim().min(1).max(160),
  reason: z.string().trim().min(8).max(1000),
  outcomeKeys: z.array(slugKey).max(30).default([]),
}).strict();

const moduleSchema = z.object({
  key: slugKey,
  title: z.string().trim().min(3).max(200),
  summary: z.string().trim().min(10).max(2000),
  order: z.number().int().min(0).max(1000),
  estimatedMinutes: z.number().int().min(1).max(1440),
  prerequisites: z.array(slugKey).max(50).default([]),
  references: z.array(referenceSchema).max(30).default([]),
  learnMore: z.array(learnMoreSchema).max(20).default([]),
  optionalCourses: z.array(optionalCourseSchema).max(20).default([]),
}).strict();

const sectionSchema = z.object({
  key: slugKey,
  title: z.string().trim().min(3).max(200),
  summary: z.string().trim().min(10).max(2000),
  order: z.number().int().min(0).max(1000),
  prerequisites: z.array(slugKey).max(50).default([]),
  modules: z.array(moduleSchema).min(1).max(50),
}).strict();

export const learningPathCatalogInputSchema = z.object({
  key: slugKey,
  title: z.string().trim().min(3).max(200),
  titleVi: z.string().trim().min(3).max(200).nullable().optional(),
  description: z.string().trim().min(10).max(4000),
  aliases: z.array(z.string().trim().min(2).max(120)).max(50).default([]),
  audience: z.array(z.string().trim().min(3).max(500)).min(1).max(30),
  prerequisites: z.array(z.string().trim().min(3).max(500)).max(50).default([]),
  outcomes: z.array(z.string().trim().min(3).max(500)).min(1).max(50),
  technologyKeys: z.array(slugKey).max(50).default([]),
  selection: selectionSchema.optional(),
  sections: z.array(sectionSchema).min(1).max(50),
}).strict();

export type LearningPathCatalogInput = z.infer<typeof learningPathCatalogInputSchema>;

export interface ResolvedCatalogUnitReference {
  packKey: string;
  packTitle: string;
  packVersion: number;
  packVersionId: string;
  unitId: string;
  unitKey: string;
  unitTitle: string;
}

export interface ResolvedCatalogModule extends Omit<LearningPathCatalogInput['sections'][number]['modules'][number], 'references'> {
  references: ResolvedCatalogUnitReference[];
}

export interface ResolvedCatalogSection extends Omit<LearningPathCatalogInput['sections'][number], 'modules'> {
  modules: ResolvedCatalogModule[];
}

export interface ResolvedCatalogComposition {
  selection?: LearningPathCatalogInput['selection'];
  sections: ResolvedCatalogSection[];
}

export function validateCatalogInput(input: LearningPathCatalogInput): string[] {
  const errors = validateCatalogGraph(input.sections.map((section) => ({
    key: section.key,
    prerequisites: section.prerequisites,
    modules: section.modules.map(({ key, prerequisites }) => ({ key, prerequisites })),
  })));
  const duplicateOrders = (orders: number[], label: string) => {
    if (new Set(orders).size !== orders.length) errors.push(`Duplicate ${label} order`);
  };
  duplicateOrders(input.sections.map((section) => section.order), 'section');
  for (const section of input.sections) duplicateOrders(section.modules.map((module) => module.order), `module in ${section.key}`);
  const references = input.sections.flatMap((section) => section.modules.flatMap((module) => module.references));
  const referenceKeys = references.map((reference) => `${reference.packVersionId}\u0000${reference.unitKey}`);
  if (new Set(referenceKeys).size !== referenceKeys.length) errors.push('Duplicate exact pack version and Unit reference');
  for (const module of input.sections.flatMap((section) => section.modules)) {
    if (module.references.length > 0 && module.learnMore.length === 0) errors.push(`Module ${module.key} requires at least one learn-more source`);
  }
  return errors;
}

export interface CatalogUnitKnowledgeInput {
  key: string;
  summary: unknown;
  mentalModel: unknown;
  examples: unknown;
  misconceptions: unknown;
  practiceItems: unknown;
  sourceReferences: unknown;
}

/** Require a usable, source-backed quiz across each catalog module's exact Units. */
export function validateCatalogUnitKnowledge(units: CatalogUnitKnowledgeInput[], moduleKey = 'module'): string[] {
  const errors: string[] = [];
  const practiceItems = units.flatMap((unit) => jsonRecords(unit.practiceItems));
  if (practiceItems.length < 4 || practiceItems.length > 20) errors.push(`Module ${moduleKey} quiz must contain between 4 and 20 questions`);
  const itemKeys = practiceItems.map((item) => item.key).filter((key): key is string => typeof key === 'string');
  if (new Set(itemKeys).size !== itemKeys.length) errors.push(`Module ${moduleKey} quiz item keys must be unique`);

  for (const unit of units) {
    if (typeof unit.summary !== 'string' || unit.summary.trim().length < 20
      || typeof unit.mentalModel !== 'string' || unit.mentalModel.trim().length < 20
      || !hasNonEmptyStrings(unit.examples) || !hasNonEmptyStrings(unit.misconceptions)) {
      errors.push(`Unit ${unit.key} needs concise knowledge, examples, and a misconception`);
    }
    const items = jsonRecords(unit.practiceItems);
    for (const item of items) {
      const key = typeof item.key === 'string' ? item.key : 'unknown';
      if (typeof item.prompt !== 'string' || item.prompt.trim().length < 5
        || typeof item.expectedAnswer !== 'string' || !item.expectedAnswer.trim()
        || typeof item.explanation !== 'string' || item.explanation.trim().length < 20) {
        errors.push(`Unit ${unit.key} practice item ${key} needs a useful answer explanation`);
        continue;
      }
      if (item.type === 'MULTIPLE_CHOICE') {
        const choices = jsonRecords(item.choices);
        const choiceKeys = choices.map((choice) => choice.key).filter((value): value is string => typeof value === 'string');
        if (new Set(choiceKeys).size !== choiceKeys.length) errors.push(`Unit ${unit.key} practice item ${key} choice keys must be unique`);
        if (choices.length < 2 || typeof item.expectedAnswer !== 'string' || !choiceKeys.includes(item.expectedAnswer)) {
          errors.push(`Unit ${unit.key} practice item ${key} needs valid multiple-choice options and answer`);
        }
      } else if (item.type === 'TRUE_FALSE' && !['true', 'false'].includes(item.expectedAnswer.toLowerCase())) {
        errors.push(`Unit ${unit.key} practice item ${key} needs a true/false answer`);
      }
    }
    const references = jsonRecords(unit.sourceReferences);
    if (references.length === 0 || references.length > 20 || references.some((reference) => {
      if (typeof reference.uri !== 'string' || typeof reference.title !== 'string' || reference.title.trim().length < 2
        || typeof reference.version !== 'string' || !reference.version.trim()
        || typeof reference.reviewedAt !== 'string' || !Number.isFinite(Date.parse(reference.reviewedAt))) return true;
      try {
        const url = new URL(reference.uri);
        return (url.protocol !== 'http:' && url.protocol !== 'https:') || Boolean(url.username || url.password);
      } catch {
        return true;
      }
    })) errors.push(`Unit ${unit.key} source references must use HTTP or HTTPS URLs and include review metadata`);
  }
  return errors;
}

function jsonRecords(value: unknown): Array<Record<string, unknown>> {
  return Array.isArray(value) ? value.filter((item): item is Record<string, unknown> => typeof item === 'object' && item !== null && !Array.isArray(item)) : [];
}

function hasNonEmptyStrings(value: unknown): boolean {
  return Array.isArray(value) && value.length > 0 && value.every((item) => typeof item === 'string' && item.trim().length > 0);
}

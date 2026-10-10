import { z } from 'zod';
import type {
  ContributionAuthorKind,
  CreatorContributionDraftMetadata,
  CreatorContributionMetadata,
} from '@lms/types';

const authorKindSchema = z.enum(['CREATOR', 'PLATFORM']);

const rightsBasisSchema = z.enum([
  'ORIGINAL_CREATOR_CONTENT',
  'ORIGINAL_PLATFORM_CONTENT',
  'LICENSED_REUSE',
  'WRITTEN_PERMISSION',
  'UNKNOWN',
]);

const relationSchema = z.object({
  kind: z.enum([
    'ALTERNATIVE_EXPLANATION',
    'ADDITIONAL_PRACTICE',
    'DEEPER_SCOPE',
    'OUTSIDE_SUPPORTED_SCOPE',
    'CORRECTION_PROPOSAL',
  ]),
  foundationPackVersionId: z.string().trim().min(1).max(160).optional(),
  foundationUnitId: z.string().trim().min(1).max(160).optional(),
  knowledgeTarget: z.object({
    nodeId: z.string().trim().min(3).max(120).regex(/^[a-z0-9][a-z0-9._-]{2,119}$/),
    nodeKind: z.enum(['MODULE', 'UNIT']),
    graphRevision: z.number().int().positive(),
  }).strict().optional(),
  rationale: z.string().trim().max(2000),
}).strict().superRefine((relation, context) => {
  if (relation.kind !== 'OUTSIDE_SUPPORTED_SCOPE' && !relation.foundationPackVersionId && !relation.knowledgeTarget) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['foundationPackVersionId'],
      message: 'A non-outside relation requires an exact Foundation version or canonical Knowledge target',
    });
  }
  if (relation.foundationPackVersionId && relation.knowledgeTarget) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['knowledgeTarget'],
      message: 'A relation must select either its exact Foundation version or canonical Knowledge target',
    });
  }
  if (relation.foundationUnitId && !relation.foundationPackVersionId) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['foundationUnitId'],
      message: 'Foundation unit requires an exact pack version',
    });
  }
});

const rightsSchema = z.object({
  basis: rightsBasisSchema,
  evidenceReference: z.string().trim().max(2000),
  hostingGranted: z.boolean(),
  retainPublishedVersions: z.boolean(),
  maintenanceAllowed: z.boolean(),
  terms: z.string().trim().max(4000),
}).strict();

export const creatorContributionDraftMetadataSchema = z.object({
  schemaVersion: z.literal(1),
  author: z.object({ kind: authorKindSchema }).strict(),
  scopeSummary: z.string().trim().max(4000),
  rights: rightsSchema,
  relations: z.array(relationSchema).max(100),
}).strict().superRefine((metadata, context) => {
  if (metadata.author.kind === 'CREATOR' && metadata.rights.basis === 'ORIGINAL_PLATFORM_CONTENT') {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['rights', 'basis'],
      message: 'Creator contributions cannot claim original platform content',
    });
  }
  if (metadata.author.kind === 'PLATFORM' && metadata.rights.basis === 'ORIGINAL_CREATOR_CONTENT') {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['rights', 'basis'],
      message: 'Platform contributions cannot claim original Creator content',
    });
  }
});

const persistedAuthorSchema = z.object({
  kind: authorKindSchema,
  id: z.string().trim().min(1).max(160),
  displayName: z.string().trim().min(1).max(160),
}).strict();

const persistedContributionMetadataSchema = z.object({
  schemaVersion: z.literal(1),
  author: persistedAuthorSchema,
  scopeSummary: z.string().trim().max(4000),
  rights: rightsSchema,
  relations: z.array(relationSchema).max(100),
}).strict().superRefine((metadata, context) => {
  if (metadata.author.kind === 'CREATOR' && metadata.rights.basis === 'ORIGINAL_PLATFORM_CONTENT') {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['rights', 'basis'], message: 'Creator cannot claim original platform content' });
  }
  if (metadata.author.kind === 'PLATFORM' && metadata.rights.basis === 'ORIGINAL_CREATOR_CONTENT') {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['rights', 'basis'], message: 'Platform cannot claim original Creator content' });
  }
});

export type ContributionAuthorSnapshot = {
  kind: ContributionAuthorKind;
  id: string;
  displayName: string;
};

export function parseCreatorContributionMetadata(value: unknown): CreatorContributionMetadata | null {
  if (value === null || value === undefined) return null;
  const parsed = persistedContributionMetadataSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

export function bindCreatorContributionMetadata(
  draft: CreatorContributionDraftMetadata,
  currentAuthor: ContributionAuthorSnapshot,
  existingValue?: unknown,
): CreatorContributionMetadata {
  const existing = parseCreatorContributionMetadata(existingValue);
  if (existingValue !== null && existingValue !== undefined && !existing) {
    throw new Error('CONTRIBUTION_METADATA_INVALID');
  }

  let author = currentAuthor;
  if (existing) {
    if (existing.author.kind !== draft.author.kind) throw new Error('CONTRIBUTION_AUTHOR_IMMUTABLE');
    author = existing.author;
  } else if (draft.author.kind !== currentAuthor.kind) {
    throw new Error('CONTRIBUTION_AUTHOR_KIND_FORBIDDEN');
  }

  return {
    schemaVersion: 1,
    author,
    scopeSummary: draft.scopeSummary,
    rights: draft.rights,
    relations: draft.relations,
  };
}

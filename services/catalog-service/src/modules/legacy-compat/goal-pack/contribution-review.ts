import crypto from 'node:crypto';
import { z } from 'zod';
import type { ContributionEditorialReview, PublicContributionEditorialReview } from '@lms/types';
import { parseCreatorContributionMetadata } from './contribution-metadata.js';

const contributionEditorialReviewSchema = z.object({
  authority: z.literal('NEXEDU_EDITORIAL'),
  reviewerId: z.string().trim().min(1).max(160),
  reviewedAt: z.string().datetime(),
  contentHash: z.string().regex(/^[a-f0-9]{64}$/),
  note: z.string().trim().min(1).max(2000),
  relationDecisions: z.array(z.object({
    relationIndex: z.number().int().min(0),
    status: z.enum(['ACCEPTED', 'PENDING', 'DISPUTED', 'REJECTED']),
    note: z.string().trim().min(1).max(2000),
  }).strict()).max(100),
}).strict();

type ContributionContentVersion = {
  id: string;
  version: number;
  pack?: { key?: string };
  key?: string;
  title: string;
  description: string | null;
  goalId: string;
  targetClaims: unknown;
  requirements: unknown;
  prerequisites: unknown;
  sourceReferences: unknown;
  contributionMetadata: unknown;
  units: Array<Record<string, unknown>>;
};

type ContributionVersionWithEditorialReview = ContributionContentVersion & {
  internalReview?: unknown;
};

export function parseContributionEditorialReview(value: unknown): ContributionEditorialReview | null {
  const parsed = contributionEditorialReviewSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

export function projectPublicContributionEditorialReview(value: unknown): PublicContributionEditorialReview | null {
  const review = parseContributionEditorialReview(value);
  if (!review) return null;

  return {
    authority: review.authority,
    reviewedAt: review.reviewedAt,
    contentHash: review.contentHash,
    relationDecisions: review.relationDecisions.map(({ relationIndex, status }) => ({ relationIndex, status })),
  };
}

/** Expose review proof only when it matches the current revision and covers each declared relation once. */
export function validatedPublicContributionEditorialReview(
  version: ContributionVersionWithEditorialReview,
): PublicContributionEditorialReview | null {
  const metadata = parseCreatorContributionMetadata(version.contributionMetadata);
  if (!metadata) return null;

  const review = parseContributionEditorialReview(version.internalReview);
  if (!review || review.contentHash !== creatorContributionContentHash(version)) return null;
  if (review.relationDecisions.length !== metadata.relations.length) return null;

  const seen = new Set<number>();
  for (const decision of review.relationDecisions) {
    if (decision.relationIndex >= metadata.relations.length || seen.has(decision.relationIndex)) return null;
    seen.add(decision.relationIndex);
  }

  return projectPublicContributionEditorialReview(review);
}

/** Hash only the exact contribution snapshot; review and lifecycle envelopes are intentionally excluded. */
export function creatorContributionContentHash(version: ContributionContentVersion): string {
  const contributionMetadata = parseCreatorContributionMetadata(version.contributionMetadata);
  if (!contributionMetadata) throw new Error('CONTRIBUTION_METADATA_INVALID');

  const content = {
    id: version.id,
    version: version.version,
    key: version.pack?.key ?? version.key,
    title: version.title,
    description: version.description,
    goalId: version.goalId,
    targetClaims: version.targetClaims,
    requirements: version.requirements,
    prerequisites: version.prerequisites,
    sourceReferences: version.sourceReferences,
    contributionMetadata,
    units: [...version.units].sort((a, b) => Number(a.order) - Number(b.order)).map((unit) => ({
      id: unit.id,
      key: unit.key,
      title: unit.title,
      order: unit.order,
      conceptKey: unit.conceptKey,
      summary: unit.summary,
      mentalModel: unit.mentalModel,
      examples: unit.examples,
      counterexamples: unit.counterexamples,
      misconceptions: unit.misconceptions,
      tradeoffs: unit.tradeoffs,
      verificationCues: unit.verificationCues,
      prerequisiteKeys: unit.prerequisiteKeys,
      assessmentBlueprint: unit.assessmentBlueprint,
      workedExample: unit.workedExample,
      practiceItems: unit.practiceItems,
      ...(unit.studyGuide ? { studyGuide: unit.studyGuide } : {}),
      sourceReferences: unit.sourceReferences,
      freshnessAt: unit.freshnessAt,
      estimatedMinutes: unit.estimatedMinutes,
      courseId: unit.courseId,
      courseVersionId: unit.courseVersionId,
      lessonVersionId: unit.lessonVersionId,
    })),
  };

  return crypto.createHash('sha256').update(JSON.stringify(content)).digest('hex');
}

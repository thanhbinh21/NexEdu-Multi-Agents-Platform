import type { CreatorContributionMetadata } from '@lms/types';
import type { Prisma } from '../../../generated/prisma/index.js';
import { parseCreatorContributionMetadata } from './contribution-metadata.js';
import { creatorContributionContentHash, parseContributionEditorialReview } from './contribution-review.js';

type ContentVersion = Parameters<typeof creatorContributionContentHash>[0];
function records(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value) ? value.filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object' && !Array.isArray(item)) : [];
}
function nonempty(value: unknown): boolean { return typeof value === 'string' && value.trim().length > 0; }

/** New contributions explain or supplement knowledge; they never declare formal producers. */
export function contributionContentIssue(version: ContentVersion): string | null {
  const metadata = parseCreatorContributionMetadata(version.contributionMetadata);
  if (!metadata) return 'Contribution publication requires valid authorship and rights metadata';
  if (!nonempty(metadata.scopeSummary) || metadata.rights.basis === 'UNKNOWN' || !metadata.rights.hostingGranted
    || !metadata.rights.retainPublishedVersions || !nonempty(metadata.rights.evidenceReference) || !nonempty(metadata.rights.terms)) {
    return 'Contribution rights, hosting and retention terms must be explicit before publication';
  }
  if (!Array.isArray(version.targetClaims) || version.targetClaims.length || !Array.isArray(version.requirements) || version.requirements.length) {
    return 'Contribution publication must be claimless and cannot create evidence requirements';
  }
  for (const unit of version.units) {
    if (unit.courseId || unit.courseVersionId || unit.lessonVersionId) return 'Pilot contributions must be Course-free';
    const blueprint = unit.assessmentBlueprint as Record<string, unknown> | null;
    if (!blueprint || !Array.isArray(blueprint.claims) || blueprint.claims.length || !Array.isArray(blueprint.rubric) || blueprint.rubric.length) {
      return 'Contribution Units cannot declare assessment claims or producer rubrics';
    }
  }
  const groups = [version.sourceReferences, ...version.units.map((unit) => unit.sourceReferences)];
  const bases = new Set(['REFERENCE_LINK_ONLY', 'LICENSED_REUSE', 'WRITTEN_PERMISSION', 'ORIGINAL_CREATOR_CONTENT', 'ORIGINAL_PLATFORM_CONTENT']);
  if (groups.some((group) => !Array.isArray(group) || group.length === 0 || records(group).length !== group.length
    || records(group).some((source) => !bases.has(String(source.useBasis)) || !nonempty(source.attribution)))) {
    return 'Every contribution source requires an explicit use basis and attribution';
  }
  if (metadata.relations.some((relation) => !nonempty(relation.rationale))) return 'Every exact relation requires a rationale';
  return null;
}

/** Every relation has one decision; pending/disputed remain public exploration, never grounding. */
export function contributionReviewIssue(version: ContentVersion, value: unknown): string | null {
  const metadata = parseCreatorContributionMetadata(version.contributionMetadata);
  const review = parseContributionEditorialReview(value);
  if (!metadata || !review || review.contentHash !== creatorContributionContentHash(version)) return 'Contribution needs editorial review matching this exact revision';
  const indices = review.relationDecisions.map((decision) => decision.relationIndex);
  if (indices.length !== metadata.relations.length || new Set(indices).size !== indices.length
    || indices.some((index) => index >= metadata.relations.length)) return 'Editorial decisions must cover every exact relation once';
  return null;
}

export async function contributionRelationIssue(
  tx: Pick<Prisma.TransactionClient, 'goalLearningPackVersion' | 'knowledgeGraphState' | 'knowledgeNode' | 'knowledgeNodePublication'>,
  metadata: CreatorContributionMetadata,
): Promise<string | null> {
  const knowledgeTargetIssue = await contributionKnowledgeTargetIssue(tx, metadata);
  if (knowledgeTargetIssue) return knowledgeTargetIssue;
  const ids = [...new Set(metadata.relations.flatMap((relation) => relation.foundationPackVersionId ? [relation.foundationPackVersionId] : []))];
  if (!ids.length) return null;
  const targets = await tx.goalLearningPackVersion.findMany({
    where: { id: { in: ids }, status: { in: ['PUBLISHED', 'RETIRED'] }, pack: { isFoundation: true } },
    include: { pack: { select: { isFoundation: true } }, units: { select: { id: true } } },
  });
  for (const relation of metadata.relations) {
    if (!relation.foundationPackVersionId) continue;
    const target = targets.find((candidate) => candidate.id === relation.foundationPackVersionId);
    if (!target || !target.pack.isFoundation || !['PUBLISHED', 'RETIRED'].includes(target.status)
      || (relation.foundationUnitId && !target.units.some((unit) => unit.id === relation.foundationUnitId))) {
      return 'Relation must reference an available exact Foundation revision and its own Unit';
    }
  }
  return null;
}

/** A canonical target must remain public and match both the current graph and its pinned snapshot. */
export async function contributionKnowledgeTargetIssue(
  tx: Pick<Prisma.TransactionClient, 'knowledgeGraphState' | 'knowledgeNode' | 'knowledgeNodePublication'>,
  metadata: CreatorContributionMetadata,
): Promise<string | null> {
  const targets = metadata.relations.flatMap((relation) => relation.knowledgeTarget ? [relation.knowledgeTarget] : []);
  if (!targets.length) return null;

  for (const target of targets) {
    const graph = await tx.knowledgeGraphState.findUnique({
      where: { id: 'canonical' },
      select: { publishedRevision: true },
    });
    const currentNode = await tx.knowledgeNode.findUnique({
      where: { id: target.nodeId },
      select: { status: true, kind: true },
    });
    const currentRevision = graph?.publishedRevision;
    if (!currentRevision || !currentNode || currentNode.status === 'ARCHIVED' || currentNode.kind !== target.nodeKind) {
      return 'Knowledge target is not currently published or its kind no longer matches';
    }

    const currentPublication = await tx.knowledgeNodePublication.findFirst({
      where: { nodeId: target.nodeId, graphRevision: currentRevision },
      select: { snapshot: true },
    });
    if (!matchesKnowledgeTargetSnapshot(currentPublication?.snapshot, target.nodeId, target.nodeKind, currentRevision)) {
      return 'Knowledge target does not match its current published snapshot';
    }

    const pinnedPublication = await tx.knowledgeNodePublication.findFirst({
      where: { nodeId: target.nodeId, graphRevision: target.graphRevision },
      select: { snapshot: true },
    });
    if (!matchesKnowledgeTargetSnapshot(pinnedPublication?.snapshot, target.nodeId, target.nodeKind, target.graphRevision)) {
      return 'Knowledge target pinned snapshot is unavailable or does not match';
    }
  }
  return null;
}

function matchesKnowledgeTargetSnapshot(value: unknown, nodeId: string, nodeKind: string, graphRevision: number): boolean {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const snapshot = value as Record<string, unknown>;
  return snapshot.id === nodeId && snapshot.kind === nodeKind && snapshot.status === 'PUBLISHED'
    && snapshot.graphRevision === graphRevision;
}

import type { GoalLearningPackDto } from '@/app/actions/learning';
import type { ContributionFoundationRelation, ContributionKnowledgeTarget } from '@lms/types';
import { withNestedReturnIntent } from '@/lib/return-intent';

export interface CanonicalCreatorSupplement {
  versionId: string;
  key: string;
  title: string;
  version: number;
  relation: ContributionFoundationRelation & { knowledgeTarget: ContributionKnowledgeTarget };
  href: string;
}

/** Public discovery requires an exact valid editorial decision for this relation. */
export function canonicalCreatorSupplements(nodeId: string, packs: GoalLearningPackDto[]): CanonicalCreatorSupplement[] {
  return packs.flatMap((pack) => {
    if (pack.isFoundation || !pack.contributionMetadata || !pack.contributionReview) return [];
    const review = pack.contributionReview;
    return pack.contributionMetadata.relations.flatMap((relation, relationIndex) => {
      const target = relation.knowledgeTarget;
      const decision = review.relationDecisions.find((item) => item.relationIndex === relationIndex);
      if (!target || target.nodeId !== nodeId || target.nodeKind !== 'UNIT' && target.nodeKind !== 'MODULE'
        || target.graphRevision < 1 || decision?.status !== 'ACCEPTED'
        || relation.kind === 'CORRECTION_PROPOSAL' || relation.kind === 'OUTSIDE_SUPPORTED_SCOPE') return [];
      return [{
        versionId: pack.versionId,
        key: pack.key,
        title: pack.title,
        version: pack.version,
        relation: { ...relation, knowledgeTarget: target },
        href: withNestedReturnIntent(
          `/learning-packs/${encodeURIComponent(pack.key)}?versionId=${encodeURIComponent(pack.versionId)}`,
          `/knowledge/${encodeURIComponent(nodeId)}`,
        ),
      }];
    });
  });
}

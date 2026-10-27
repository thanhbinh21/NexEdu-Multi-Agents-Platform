import type { PublicKnowledgeResourceMapping, KnowledgeResourceCoverageValue } from '@lms/types';
import { withNestedReturnIntent } from '@/lib/return-intent';

export function knowledgeResourceCoverageLabel(coverage: KnowledgeResourceCoverageValue): string {
	if (coverage === 'CONTEXT') return 'Bổ sung ngữ cảnh';
	if (coverage === 'PARTIAL') return 'Bao phủ một phần';
	return 'Bao phủ toàn diện';
}

export function mappedKnowledgeResourceHref(resource: PublicKnowledgeResourceMapping, nodeId: string): string {
  const query = new URLSearchParams({ resourceVersionId: resource.source.courseVersionId });
  if (resource.source.kind === 'RESOURCE') query.set('resourceKey', resource.source.resourceKey);
  const coursePath = `/courses/${encodeURIComponent(resource.courseSlug)}?${query.toString()}`;
  return withNestedReturnIntent(coursePath, `/knowledge/${encodeURIComponent(nodeId)}`);
}

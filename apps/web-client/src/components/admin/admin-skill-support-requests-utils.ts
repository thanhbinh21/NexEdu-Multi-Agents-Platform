import type {
  AdminSkillSupportRequestView,
  SkillSupportRequestStatus,
  SkillSupportRequestTriageInput,
} from '@lms/types';

export function buildAdminSupportRequestQuery(input: {
  status: SkillSupportRequestStatus | '';
  search: string;
  page: number;
  pageSize?: number;
}): string {
  const query = new URLSearchParams();
  if (input.status) query.set('status', input.status);
  if (input.search.trim()) query.set('search', input.search.trim());
  query.set('page', String(input.page));
  query.set('pageSize', String(input.pageSize ?? 50));
  return `?${query.toString()}`;
}

export function buildSkillSupportTriageInput(
  request: AdminSkillSupportRequestView,
  status: SkillSupportRequestStatus,
  note: string,
  resolvedCanonicalItemIds: string[],
): SkillSupportRequestTriageInput {
  return {
    status,
    expectedUpdatedAt: request.updatedAt,
    note,
    ...(status === 'RESOLVED' ? { resolvedCanonicalItemIds } : {}),
  };
}

export function hasValidResolvedItemSelection(ids: string[], items: { id: string }[]): boolean {
  const available = new Set(items.map(item => item.id));
  return ids.length > 0 && ids.every(id => available.has(id));
}

import type {
  AdminSkillSupportRequestStatus,
  AdminSkillSupportRequestView,
  SkillSupportRequestFilterStatus,
  SkillSupportRequestSource,
  SkillSupportRequestTriageInput,
} from '@lms/types';

export type SkillSupportAgePreset = 'ALL' | '24H' | '7D' | '30D' | 'CUSTOM';

export function resolveSkillSupportDateWindow(
  preset: SkillSupportAgePreset,
  now = new Date(),
  customFrom?: string,
  customTo?: string,
): { from?: string; to?: string } {
  if (preset === 'ALL') return {};
  if (preset === 'CUSTOM') {
    const fromDate = customFrom && /^\d{4}-\d{2}-\d{2}$/.test(customFrom)
      ? new Date(`${customFrom}T00:00:00+07:00`)
      : null;
    const toDate = customTo && /^\d{4}-\d{2}-\d{2}$/.test(customTo)
      ? new Date(new Date(`${customTo}T00:00:00+07:00`).getTime() + 86_400_000)
      : null;
    if (fromDate && toDate && fromDate.getTime() >= toDate.getTime()) return {};
    return {
      ...(fromDate && !Number.isNaN(fromDate.getTime()) ? { from: fromDate.toISOString() } : {}),
      ...(toDate && !Number.isNaN(toDate.getTime()) ? { to: toDate.toISOString() } : {}),
    };
  }
  const hours = preset === '24H' ? 24 : preset === '7D' ? 7 * 24 : 30 * 24;
  return {
    from: new Date(now.getTime() - hours * 3_600_000).toISOString(),
    to: now.toISOString(),
  };
}

export function buildAdminSupportRequestQuery(input: {
  status: SkillSupportRequestFilterStatus | '';
  source?: SkillSupportRequestSource | 'ALL' | '';
  from?: string;
  to?: string;
  search: string;
  page: number;
  pageSize?: number;
}): string {
  const query = new URLSearchParams();
  if (input.status) query.set('status', input.status);
  if (input.source && input.source !== 'ALL') query.set('source', input.source);
  if (input.from) query.set('from', input.from);
  if (input.to) query.set('to', input.to);
  if (input.search.trim()) query.set('search', input.search.trim());
  query.set('page', String(input.page));
  query.set('pageSize', String(input.pageSize ?? 20));
  return `?${query.toString()}`;
}

export function buildSkillSupportTriageInput(
  request: AdminSkillSupportRequestView,
  status: AdminSkillSupportRequestStatus,
  note: string,
  resolvedCanonicalItemIds: string[],
  commandId?: string,
): SkillSupportRequestTriageInput {
  return {
    status,
    expectedUpdatedAt: request.updatedAt,
    note,
    ...(status === 'RESOLVED' ? { resolvedCanonicalItemIds } : {}),
    ...(commandId ? { commandId } : {}),
  };
}

export function hasValidResolvedItemSelection(ids: string[], items: { id: string }[]): boolean {
  const available = new Set(items.map((item) => item.id));
  return ids.length > 0 && ids.every((id) => available.has(id));
}

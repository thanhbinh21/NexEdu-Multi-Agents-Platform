import type { ApiResponse, PersonalRoadmapListResult } from '@lms/types';
import { normalizePersonalRoadmapTitle, suggestPersonalRoadmapTitle } from '@lms/types';
import { personalApi } from './personal-client';

export async function suggestOwnerPersonalRoadmapTitle(baseTitle: string, actorId: string): Promise<string> {
  const titles: string[] = [];
  const search = baseTitle.trim().slice(0, 100).replace(/[\uD800-\uDBFF]$/, '');
  let total = 0;
  let page = 1;
  try {
    do {
      const query = new URLSearchParams({ status: 'ACTIVE', search, page: String(page), pageSize: '50' });
      const result = await personalApi<PersonalRoadmapListResult>(`/api/my-roadmaps?${query}`, undefined, actorId);
      if (!result.success || !result.data) return baseTitle;
      total = result.data.total;
      titles.push(...result.data.entries.filter(entry => entry.status === 'ACTIVE').map(entry => entry.title));
      if (!result.data.entries.length || titles.length >= total) break;
      page += 1;
    } while (page <= Math.ceil(total / 50));
  } catch {
    return baseTitle;
  }

  if (!titles.some(title => normalizePersonalRoadmapTitle(title) === normalizePersonalRoadmapTitle(baseTitle))) return baseTitle;
  return suggestPersonalRoadmapTitle(baseTitle, titles);
}

export function personalRoadmapConflictSuggestion(response: ApiResponse<unknown>): string | null {
  if (response.success || response.code !== 409 || !response.message.startsWith('TITLE_CONFLICT:')
    || typeof response.data !== 'object' || response.data === null || !('suggestedTitle' in response.data)
    || typeof response.data.suggestedTitle !== 'string') return null;
  const title = response.data.suggestedTitle.trim();
  return title && title.length <= 200 ? title : null;
}

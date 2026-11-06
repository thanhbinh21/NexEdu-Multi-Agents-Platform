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

export function classifyPersonalRoadmapFailure(response: ApiResponse<unknown>) {
  const suggestedTitle = personalRoadmapConflictSuggestion(response);
  if (suggestedTitle) return { kind: 'TITLE_CONFLICT' as const, suggestedTitle };
  const code = /^([A-Z_]+):/.exec(response.message)?.[1] ?? '';
  if (code === 'PROPOSAL_STALE') return { kind: 'PROPOSAL_STALE' as const };
  if (code === 'SOURCE_CHANGED' || code === 'CHOICE_UNAVAILABLE') return { kind: 'SOURCE_CHANGED' as const };
  if (code === 'COMMAND_MISMATCH') return { kind: 'COMMAND_MISMATCH' as const };
  if (!response.success && response.code >= 400 && response.code < 500) return { kind: 'REJECTED' as const };
  return { kind: 'UNKNOWN' as const };
}

export function personalRoadmapCreateErrorMessage(response: ApiResponse<unknown>): string {
  const failure = classifyPersonalRoadmapFailure(response);
  if (failure.kind === 'PROPOSAL_STALE') return 'Bản xem trước đã hết hiệu lực. Hãy nhấn “Xem nội dung” để chuẩn bị bản mới rồi xác nhận lại.';
  if (failure.kind === 'TITLE_CONFLICT') return 'Tên My Roadmap đã được dùng. Hãy chọn tên gợi ý rồi xác nhận lại.';
  if (failure.kind === 'SOURCE_CHANGED') return 'Lộ trình nguồn đã thay đổi. Hãy xem nội dung lại trước khi xác nhận.';
  if (failure.kind === 'COMMAND_MISMATCH') return 'Mã yêu cầu đã được dùng cho nội dung khác. Hãy tải lại My Roadmap để kiểm tra trước khi tiếp tục.';
  if (failure.kind === 'REJECTED') return 'Không thể xác nhận bản xem trước. Hãy kiểm tra thông tin rồi thử lại.';
  return 'Chưa xác minh được kết quả tạo My Roadmap. Hãy kiểm tra My Roadmap trước khi thử lại cùng yêu cầu.';
}

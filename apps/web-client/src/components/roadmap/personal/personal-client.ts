import type { ApiResponse } from '@lms/types';

export type PersonalRoadmapRefreshKind = 'structure' | 'progress' | 'lifecycle';
export interface PersonalRoadmapRefreshNotice { kind: PersonalRoadmapRefreshKind; planId: string }

function broadcastSuccessfulPersonalMutation(actorId: string | null | undefined, path: string, method: string, data: unknown) {
  if (!actorId || typeof BroadcastChannel === 'undefined') return;
  const segments = new URL(path, 'http://localhost').pathname.split('/').filter(Boolean);
  if (segments[0] !== 'api' || segments[1] !== 'my-roadmaps') return;

  let kind: PersonalRoadmapRefreshKind;
  let planId: string | undefined;
  if (segments.length === 2 && method === 'POST') {
    kind = 'lifecycle';
    planId = typeof data === 'object' && data !== null && 'planId' in data && typeof data.planId === 'string' ? data.planId : undefined;
  } else if (segments.length === 4 && segments[3] === 'progress') {
    kind = 'progress';
    planId = decodeURIComponent(segments[2]);
  } else if (segments.length === 4 && ['archive', 'restore'].includes(segments[3])) {
    kind = 'lifecycle';
    planId = decodeURIComponent(segments[2]);
  } else if (segments.length === 3 && !['preview', 'legacy-preview', 'intelligence'].includes(segments[2])) {
    kind = 'structure';
    planId = decodeURIComponent(segments[2]);
  } else return;

  if (!planId) return;
  notifyPersonalRoadmapMutation(actorId, { kind, planId });
}

export function notifyPersonalRoadmapMutation(actorId: string | null | undefined, notice: PersonalRoadmapRefreshNotice) {
  if (!actorId || typeof BroadcastChannel === 'undefined') return;
  let channel: BroadcastChannel | null = null;
  try {
    channel = new BroadcastChannel(`nexedu-personal-roadmaps:${actorId}`);
    channel.postMessage(notice);
  } catch {
    // Refresh hints are best-effort; the mutation result remains authoritative.
  } finally {
    channel?.close();
  }
}

export async function personalApi<T>(path: string, init?: RequestInit, expectedUserId?: string | null): Promise<ApiResponse<T>> {
  let response: Response;
  try {
    response = await fetch(path, {
      ...init,
      headers: { ...(init?.headers ?? {}), ...(init?.body === undefined ? {} : { 'Content-Type': 'application/json' }), ...(expectedUserId ? { 'x-expected-user-id': expectedUserId } : {}) },
      cache: 'no-store',
    });
  } catch {
    return { success: false, code: 503, message: 'Kết nối bị gián đoạn. Bản nháp vẫn được giữ để thử lại.', data: null, trace_id: '' };
  }
  try {
    const result = await response.json() as ApiResponse<T>;
    if (typeof result?.success === 'boolean' && typeof result.code === 'number' && typeof result.message === 'string' && 'data' in result) {
      const method = (init?.method ?? 'GET').toUpperCase();
      if (result.success && method !== 'GET' && method !== 'HEAD') broadcastSuccessfulPersonalMutation(expectedUserId, path, method, result.data);
      return result;
    }
  } catch { /* normalized below */ }
  return { success: false, code: response.ok ? 503 : response.status || 503, message: 'Phản hồi từ dịch vụ không hợp lệ.', data: null, trace_id: '' };
}

export function newPersonalCommandId(): string {
  return crypto.randomUUID();
}

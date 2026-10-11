import type { ApiResponse } from '@lms/types';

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
    if (typeof result?.success === 'boolean' && typeof result.code === 'number' && typeof result.message === 'string' && 'data' in result) return result;
  } catch { /* normalized below */ }
  return { success: false, code: response.ok ? 503 : response.status || 503, message: 'Phản hồi từ dịch vụ không hợp lệ.', data: null, trace_id: '' };
}

export function newPersonalCommandId(): string {
  return crypto.randomUUID();
}

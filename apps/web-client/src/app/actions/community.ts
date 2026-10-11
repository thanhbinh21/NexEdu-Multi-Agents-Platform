'use server';

import { callApi, type ApiResponse } from '@/lib/api-client';

export type CommunityAuthor = {
  id: string;
  name: string;
  role: string;
  avatar?: string | null;
  profilePath: string;
};

export type CommunityReply = {
  id: string;
  content: string;
  author: CommunityAuthor;
  createdAt: string;
  updatedAt: string;
  deleted: boolean;
};

export type CommunityThread = {
  id: string;
  title: string;
  content: string;
  kind: 'QUESTION' | 'DISCUSSION';
  topicKey: string | null;
  tags: string[];
  courseId: string | null;
  contextType: string | null;
  contextId: string | null;
  isLocked: boolean;
  replyCount: number;
  createdAt: string;
  updatedAt: string;
  author: CommunityAuthor;
  replies: CommunityReply[];
};

export type CommunityQuery = {
  search?: string;
  topic?: string;
  contextType?: 'COURSE' | 'NEWS';
  contextId?: string;
  type?: 'QUESTION' | 'DISCUSSION';
  sort?: 'latest' | 'active' | 'unanswered';
  page?: number;
  limit?: number;
};

export async function listCommunityThreadsAction(query: CommunityQuery = {}) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== '') params.set(key, String(value));
  }
  return callApi<{ items: CommunityThread[]; pagination: { page: number; limit: number; total: number; totalPages: number }; query: CommunityQuery }>(
    `/learning/api/community?${params.toString()}`,
    { method: 'GET' },
  );
}

export async function getCommunityTopicsAction() {
  return callApi<{ topics: string[]; tags: string[] }>('/learning/api/community/topics', { method: 'GET' });
}

export async function getCommunityThreadAction(threadId: string) {
  return callApi<CommunityThread>(`/learning/api/community/threads/${encodeURIComponent(threadId)}`, { method: 'GET' });
}

export async function getPublicCommunityUserAction(userId: string) {
  return callApi<{ profile: CommunityAuthor; threads: CommunityThread[] }>(`/learning/api/community/users/${encodeURIComponent(userId)}`, { method: 'GET' });
}

export async function createCommunityThreadAction(input: { title: string; content: string; kind: 'QUESTION' | 'DISCUSSION'; topicKey?: string; tags?: string[]; contextType?: 'COURSE' | 'NEWS'; contextId?: string }): Promise<ApiResponse<CommunityThread>> {
  return callApi<CommunityThread>('/learning/api/community/threads', { method: 'POST', body: JSON.stringify(input) }, true);
}

export async function updateCommunityThreadAction(threadId: string, input: Partial<Parameters<typeof createCommunityThreadAction>[0]>) {
  return callApi<CommunityThread>(`/learning/api/community/threads/${encodeURIComponent(threadId)}`, { method: 'PATCH', body: JSON.stringify(input) }, true);
}

export async function removeCommunityThreadAction(threadId: string) {
  return callApi<{ removed: boolean }>(`/learning/api/community/threads/${encodeURIComponent(threadId)}`, { method: 'DELETE' }, true);
}

export async function createCommunityReplyAction(threadId: string, content: string) {
  return callApi<CommunityReply>(`/learning/api/community/threads/${encodeURIComponent(threadId)}/replies`, { method: 'POST', body: JSON.stringify({ content }) }, true);
}

export async function updateCommunityReplyAction(threadId: string, replyId: string, content: string) {
  return callApi<CommunityReply>(`/learning/api/community/threads/${encodeURIComponent(threadId)}/replies/${encodeURIComponent(replyId)}`, { method: 'PATCH', body: JSON.stringify({ content }) }, true);
}

export async function removeCommunityReplyAction(threadId: string, replyId: string) {
  return callApi<{ removed: boolean }>(`/learning/api/community/threads/${encodeURIComponent(threadId)}/replies/${encodeURIComponent(replyId)}`, { method: 'DELETE' }, true);
}

export async function reportCommunityContentAction(threadId: string, reason: string, replyId?: string) {
  return callApi<{ id: string; status: string }>(`/learning/api/community/threads/${encodeURIComponent(threadId)}/reports`, { method: 'POST', body: JSON.stringify({ reason, replyId }) }, true);
}

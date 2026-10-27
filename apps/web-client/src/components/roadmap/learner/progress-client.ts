import type { ApiResponse, RoadmapProgressHistory, RoadmapProgressUpdate, RoadmapProgressView } from '@lms/types';

const expectedActor = (actorId?: string | null): Record<string, string> => actorId === undefined ? {} : { 'X-Expected-User-Id': actorId || '__guest__' };

export async function loadRoadmapProgress(roadmapId: string, actorId?: string | null): Promise<ApiResponse<RoadmapProgressView>> {
  const response = await fetch(`/api/roadmap-progress/${encodeURIComponent(roadmapId)}`, { headers: expectedActor(actorId), cache: 'no-store' });
  return response.json();
}

export async function saveRoadmapProgress(roadmapId: string, update: RoadmapProgressUpdate, actorId?: string | null): Promise<ApiResponse<RoadmapProgressView>> {
  const response = await fetch(`/api/roadmap-progress/${encodeURIComponent(roadmapId)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', ...expectedActor(actorId) },
    body: JSON.stringify(update),
    cache: 'no-store',
  });
  return response.json();
}

export async function loadRoadmapHistory(actorId?: string | null): Promise<ApiResponse<RoadmapProgressHistory>> {
  const response = await fetch('/api/roadmap-progress', { headers: expectedActor(actorId), cache: 'no-store' });
  return response.json();
}

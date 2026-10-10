import type { ApiResponse, RoadmapProgressView } from '@lms/types';

export async function loadRoadmapProgress(roadmapId: string, catalogRevision: number): Promise<ApiResponse<RoadmapProgressView>> {
  // Let cookie refresh finish; callers discard obsolete reads after navigation.
  const response = await fetch(`/api/roadmap-progress/${encodeURIComponent(roadmapId)}?catalogRevision=${catalogRevision}`, { cache: 'no-store' });
  return response.json();
}

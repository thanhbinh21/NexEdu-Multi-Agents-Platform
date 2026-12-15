export function buildPersonalFollowHref(roadmapId: string): string {
  const params = new URLSearchParams({ source: roadmapId });
  return `/my-roadmaps/new?${params.toString()}`;
}

export function buildPersonalFollowLoginHref(sourceId: string | undefined): string {
  const params = new URLSearchParams();
  if (sourceId) params.set('source', sourceId);
  const returnTo = `/my-roadmaps/new${params.size ? `?${params.toString()}` : ''}`;
  return `/login?returnTo=${encodeURIComponent(returnTo)}`;
}

export function sameSourcePersonalRoadmaps<T extends { sourceRoadmapId: string | null }>(sourceRoadmapId: string, entries: readonly T[]): T[] {
  return entries.filter((entry) => entry.sourceRoadmapId === sourceRoadmapId);
}

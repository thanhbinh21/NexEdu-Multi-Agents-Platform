'use server';
import { callApi } from '@/lib/api-client';
import type { RoadmapCatalogSnapshot, RoadmapDetailView, RoadmapItemView, RoadmapProgressView, RoadmapProgressStatus, RoadmapAdminState, RoadmapDataset } from '@lms/types';
const revisionQuery = (revision?: number) => revision ? `?catalogRevision=${revision}` : '';
export async function getRoadmapCatalog() { return callApi<RoadmapCatalogSnapshot>('/course/api/public/roadmaps'); }
export async function getRoadmap(slug: string, revision?: number) { return callApi<RoadmapDetailView>(`/course/api/public/roadmaps/${encodeURIComponent(slug)}${revisionQuery(revision)}`); }
export async function getRoadmapItem(id: string, revision: number) { return callApi<RoadmapItemView>(`/course/api/public/roadmap-items/${encodeURIComponent(id)}${revisionQuery(revision)}`); }
export async function saveRoadmapProgress(id: string, input: { catalogRevision: number; expectedRevision: number; itemId?: string; status?: RoadmapProgressStatus; cursorItemId?: string | null; choices?: Record<string, string> }) {
  return callApi<RoadmapProgressView>(`/learning/api/roadmap-progress/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(input) }, true);
}
export async function getRoadmapAdminState() { return callApi<RoadmapAdminState>('/course/api/admin/roadmaps/state', {}, true); }
export async function saveRoadmapDraft(dataset: RoadmapDataset, expectedRevision: number) { return callApi<RoadmapAdminState>('/course/api/admin/roadmaps/draft', { method: 'PUT', body: JSON.stringify({ dataset, expectedRevision }) }, true); }
export async function reviewRoadmapDraft(expectedRevision: number, note: string) { return callApi<{ revision: number; reviewedRevision: number; reviewedBy: string; reviewNote: string }>('/course/api/admin/roadmaps/review', { method: 'POST', body: JSON.stringify({ expectedRevision, note }) }, true); }
export async function publishRoadmapDraft(expectedRevision: number) { return callApi<{ catalogRevision: number; contentHash: string }>('/course/api/admin/roadmaps/publish', { method: 'POST', body: JSON.stringify({ expectedRevision }) }, true); }

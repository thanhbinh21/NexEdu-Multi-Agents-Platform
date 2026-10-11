import { ServiceUnavailableException } from '@nestjs/common';
import { internalHeaders } from '@lms/nestjs-common';
import { publicRoadmapDataset, validateRoadmapDataset } from '@lms/types';
import type { RoadmapCatalogSnapshot, RoadmapItemView } from '@lms/types';

const COURSE_SERVICE_URL = (process.env.COURSE_SERVICE_URL || 'http://localhost:3002').replace(/\/$/, '');

function record(value: unknown): value is Record<string, unknown> { return typeof value === 'object' && value !== null && !Array.isArray(value); }

let snapshotLoad: Promise<RoadmapCatalogSnapshot> | null = null;

export function invalidateRoadmapCatalogSnapshotCache(): void {
  snapshotLoad = null;
}

export async function getRoadmapCatalogSnapshot(): Promise<RoadmapCatalogSnapshot> {
  if (snapshotLoad) {
    return structuredClone(await snapshotLoad);
  }

  const url = new URL(`${COURSE_SERVICE_URL}/internal/roadmaps/snapshot`);
  let load!: Promise<RoadmapCatalogSnapshot>;
  load = (async () => {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(8_000), headers: internalHeaders('learning-service') });
      const envelope: unknown = await response.json();
      if (!response.ok || !record(envelope) || envelope.success !== true || envelope.code !== response.status || !record(envelope.data)
        || !record(envelope.data.dataset)
        || validateRoadmapDataset(envelope.data.dataset).length > 0) throw new Error('Invalid Course roadmap response');
      return envelope.data as unknown as RoadmapCatalogSnapshot;
    } catch {
      throw new ServiceUnavailableException('Danh mục lộ trình hiện chưa khả dụng; hãy thử lại mà không thay đổi tiến độ');
    } finally {
      if (snapshotLoad === load) snapshotLoad = null;
    }
  })();
  snapshotLoad = load;

  return structuredClone(await load);
}

export async function getPublicRoadmapCatalog(): Promise<RoadmapCatalogSnapshot> {
  const snapshot = await getRoadmapCatalogSnapshot();
  return { dataset: publicRoadmapDataset(snapshot.dataset) };
}

export async function getPublicRoadmapItem(itemId: string): Promise<RoadmapItemView | null> {
  const url = new URL(`${COURSE_SERVICE_URL}/api/public/roadmap-items/${encodeURIComponent(itemId)}`);
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(8_000) });
    if (response.status === 404) return null;
    const envelope: unknown = await response.json();
    if (!response.ok || !record(envelope) || envelope.success !== true || envelope.code !== response.status || !record(envelope.data)) throw new Error('Invalid Course Item response');
    return structuredClone(envelope.data as unknown as RoadmapItemView);
  } catch (error) {
    if (error instanceof Error && error.message === 'not-found') return null;
    throw new ServiceUnavailableException('Roadmap content is unavailable; retry without changing progress');
  }
}

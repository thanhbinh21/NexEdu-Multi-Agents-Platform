import { ServiceUnavailableException } from '@nestjs/common';
import { internalHeaders } from '@lms/nestjs-common';
import { validateRoadmapDataset } from '@lms/types';
import type { RoadmapCatalogSnapshot } from '@lms/types';

const COURSE_SERVICE_URL = (process.env.COURSE_SERVICE_URL || 'http://localhost:3002').replace(/\/$/, '');

function record(value: unknown): value is Record<string, unknown> { return typeof value === 'object' && value !== null && !Array.isArray(value); }

export async function getRoadmapCatalogSnapshot(revision?: number): Promise<RoadmapCatalogSnapshot> {
  const url = new URL(`${COURSE_SERVICE_URL}/internal/roadmaps/snapshot`);
  if (revision !== undefined) url.searchParams.set('catalogRevision', String(revision));
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(8_000), headers: internalHeaders('learning-service') });
    const envelope: unknown = await response.json();
    if (!response.ok || !record(envelope) || envelope.success !== true || envelope.code !== response.status || !record(envelope.data)
      || !Number.isSafeInteger(envelope.data.catalogRevision) || !record(envelope.data.dataset)
      || validateRoadmapDataset(envelope.data.dataset).length > 0) throw new Error('Invalid Course roadmap response');
    if (revision !== undefined && envelope.data.catalogRevision !== revision) throw new Error('Roadmap catalog revision mismatch');
    return envelope.data as unknown as RoadmapCatalogSnapshot;
  } catch {
    throw new ServiceUnavailableException('Danh mục lộ trình hiện chưa khả dụng; hãy thử lại mà không thay đổi tiến độ');
  }
}

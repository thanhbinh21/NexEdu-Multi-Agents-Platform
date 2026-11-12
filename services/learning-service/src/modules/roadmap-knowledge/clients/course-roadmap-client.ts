import { fetchWithTimeout } from '../../../infrastructure/clients/http.js';
import { ServiceUnavailableException } from '@nestjs/common';
import { callDependency, fetchBounded, internalHeaders, normalizeDependencyName } from '@lms/nestjs-common';
import { publicRoadmapDataset, validateRoadmapDataset } from '@lms/types';
import type { RoadmapCatalogSnapshot, RoadmapItemView } from '@lms/types';

const COURSE_SERVICE_URL = (process.env.COURSE_SERVICE_URL || 'http://localhost:3002').replace(/\/$/, '');

function record(value: unknown): value is Record<string, unknown> { return typeof value === 'object' && value !== null && !Array.isArray(value); }

type SnapshotRequest = { controller: AbortController; promise: Promise<RoadmapCatalogSnapshot>; subscribers: number };
let snapshotRequest: SnapshotRequest | null = null;

function fetchSignal(signal: AbortSignal | undefined, timeoutMs: number): AbortSignal {
  const timeout = AbortSignal.timeout(timeoutMs);
  return signal ? AbortSignal.any([signal, timeout]) : timeout;
}

function joinSnapshotRequest(request: SnapshotRequest, signal?: AbortSignal): Promise<RoadmapCatalogSnapshot> {
  if (signal?.aborted) return Promise.reject(signal.reason ?? new Error('Aborted'));
  request.subscribers += 1;
  return new Promise((resolve, reject) => {
    let joined = true;
    const leave = () => {
      if (!joined) return;
      joined = false;
      signal?.removeEventListener('abort', abort);
      request.subscribers -= 1;
      if (request.subscribers === 0 && snapshotRequest === request) request.controller.abort();
    };
    const abort = () => { leave(); reject(signal?.reason ?? new Error('Aborted')); };
    signal?.addEventListener('abort', abort, { once: true });
    request.promise.then((value) => {
      if (!joined) return;
      leave();
      resolve(structuredClone(value));
    }, (error) => {
      if (!joined) return;
      leave();
      reject(error);
    });
  });
}

export function invalidateRoadmapCatalogSnapshotCache(): void {
  snapshotRequest?.controller.abort();
  snapshotRequest = null;
}

export async function getRoadmapCatalogSnapshot(signal?: AbortSignal): Promise<RoadmapCatalogSnapshot> {
  let request = snapshotRequest;
  if (!request) {
    const controller = new AbortController();
    request = { controller, subscribers: 0, promise: Promise.resolve({} as RoadmapCatalogSnapshot) };
    const current = request;
    current.promise = (async () => {
      try {
        const url = new URL(`${COURSE_SERVICE_URL}/internal/roadmaps/snapshot`);
        const dependency = normalizeDependencyName(url);
        // Shared subscribers own cancellation together; one HTTP caller cannot abort another's snapshot.
        const deadlineAt = Date.now() + 5_000;
        const response = await callDependency({
          dependency, capability: 'roadmap-snapshot', operation: 'READ', deadlineAt, signal: controller.signal,
          execute: (_remainingMs, signal) => fetchBounded(url, { signal, headers: internalHeaders('learning-service') }, {
            deadlineAt, maxResponseBytes: 8 * 1024 * 1024, dependency, capability: 'roadmap-snapshot',
          }),
        });
        const envelope: unknown = await response.json();
        if (!response.ok || !record(envelope) || envelope.success !== true || envelope.code !== response.status || !record(envelope.data)
          || !record(envelope.data.dataset)
          || validateRoadmapDataset(envelope.data.dataset).length > 0) throw new Error('Invalid Course roadmap response');
        return envelope.data as unknown as RoadmapCatalogSnapshot;
      } catch (error) {
        if (controller.signal.aborted) throw controller.signal.reason ?? error;
        throw new ServiceUnavailableException('Danh mục lộ trình hiện chưa khả dụng; hãy thử lại mà không thay đổi tiến độ');
      } finally {
        if (snapshotRequest === current) snapshotRequest = null;
      }
    })();
    snapshotRequest = current;
  }
  return joinSnapshotRequest(request, signal);
}

export async function getPublicRoadmapCatalog(signal?: AbortSignal): Promise<RoadmapCatalogSnapshot> {
  const snapshot = await getRoadmapCatalogSnapshot(signal);
  return { dataset: publicRoadmapDataset(snapshot.dataset) };
}

export async function getPublicRoadmapItem(itemId: string, signal?: AbortSignal): Promise<RoadmapItemView | null> {
  const url = new URL(`${COURSE_SERVICE_URL}/api/public/roadmap-items/${encodeURIComponent(itemId)}`);
  try {
    const response = await fetchWithTimeout(url, { signal: fetchSignal(signal, 8_000) });
    if (response.status === 404) return null;
    const envelope: unknown = await response.json();
    if (!response.ok || !record(envelope) || envelope.success !== true || envelope.code !== response.status || !record(envelope.data)) throw new Error('Invalid Course Item response');
    return structuredClone(envelope.data as unknown as RoadmapItemView);
  } catch (error) {
    if (signal?.aborted) throw signal.reason ?? error;
    if (error instanceof Error && error.message === 'not-found') return null;
    throw new ServiceUnavailableException('Roadmap content is unavailable; retry without changing progress');
  }
}

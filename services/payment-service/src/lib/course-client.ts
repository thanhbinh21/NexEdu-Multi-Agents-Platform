import { internalHeaders } from '@lms/nestjs-common';
import type { CreatorLearningPathPurchaseCatalog } from '@lms/types';
import { fetchCourseWithCircuitBreaker } from './http.js';

/**
 * Goi Course Service (noi bo, KHONG qua Kong Gateway) de verify price.
 * Nguyen tac: Payment Service KHONG tin gia do client gui len — luon fetch tu source.
 */

const COURSE_SERVICE_URL = process.env.COURSE_SERVICE_URL || 'http://localhost:3002';

export interface CourseLite {
  id: string;
  title: string;
  slug: string;
  creatorResourceKind: 'COURSE' | 'SKILL' | 'CONTENT';
  price: number;
  status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
  saleStatus: 'OPEN' | 'STOPPED';
  servingStatus: 'AVAILABLE' | 'UNAVAILABLE';
  instructorId: string;
  activeVersionId: string | null;
  activeVersionNumber: number | null;
}

export type CourseLookupResult =
  | { kind: 'FOUND'; course: CourseLite }
  | { kind: 'NOT_FOUND' }
  | { kind: 'UNAVAILABLE' };

export async function fetchCourseByIdWithStatus(courseId: string, traceId?: string): Promise<CourseLookupResult> {
  try {
    const response = await fetchCourseWithCircuitBreaker(`${COURSE_SERVICE_URL.replace(/\/$/, '')}/internal/courses/${encodeURIComponent(courseId)}`, {
      method: 'GET',
      headers: {
        ...internalHeaders('payment-service', traceId),
        'Content-Type': 'application/json',
      },
    });
    if (response.status === 404) return { kind: 'NOT_FOUND' };
    if (!response.ok) return { kind: 'UNAVAILABLE' };

    const body: unknown = await response.json();
    if (!body || typeof body !== 'object' || Array.isArray(body)) return { kind: 'UNAVAILABLE' };
    const envelope = body as { success?: unknown; code?: unknown; data?: unknown };
    if (envelope.success !== true || envelope.code !== response.status
      || !envelope.data || typeof envelope.data !== 'object' || Array.isArray(envelope.data)) {
      return { kind: 'UNAVAILABLE' };
    }
    const course = envelope.data as Record<string, unknown>;
    const status = course.status;
    const saleStatus = course.saleStatus;
    const servingStatus = course.servingStatus;
    const creatorResourceKind = course.creatorResourceKind;
    const rawPrice = course.price;
    const hasPrice = typeof rawPrice === 'number' || (typeof rawPrice === 'string' && rawPrice.trim().length > 0);
    const price = hasPrice ? Number(rawPrice) : Number.NaN;
    if (course.id !== courseId
      || typeof course.instructorId !== 'string' || !course.instructorId
      || typeof course.title !== 'string' || typeof course.slug !== 'string'
      || !['COURSE', 'SKILL', 'CONTENT'].includes(String(creatorResourceKind))
      || !['DRAFT', 'PUBLISHED', 'ARCHIVED'].includes(String(status))
      || !['OPEN', 'STOPPED'].includes(String(saleStatus))
      || !['AVAILABLE', 'UNAVAILABLE'].includes(String(servingStatus))
      || !hasPrice || !Number.isSafeInteger(price) || price < 0) {
      return { kind: 'UNAVAILABLE' };
    }
    return {
      kind: 'FOUND',
      course: {
        id: course.id,
        instructorId: course.instructorId,
        title: course.title,
        slug: course.slug,
        creatorResourceKind: creatorResourceKind as CourseLite['creatorResourceKind'],
        price,
        status: status as CourseLite['status'],
        saleStatus: saleStatus as CourseLite['saleStatus'],
        servingStatus: servingStatus as CourseLite['servingStatus'],
        activeVersionId: typeof course.activeVersionId === 'string' ? course.activeVersionId : null,
        activeVersionNumber: typeof course.activeVersionNumber === 'number' ? course.activeVersionNumber : null,
      },
    };
  } catch {
    return { kind: 'UNAVAILABLE' };
  }
}

export type CreatorPathCatalogLookup =
  | { kind: 'FOUND'; catalog: CreatorLearningPathPurchaseCatalog }
  | { kind: 'NOT_FOUND' }
  | { kind: 'UNAVAILABLE' };

export async function fetchCreatorPathPurchaseCatalog(pathId: string, traceId?: string): Promise<CreatorPathCatalogLookup> {
  try {
    const response = await fetchCourseWithCircuitBreaker(
      `${COURSE_SERVICE_URL.replace(/\/$/, '')}/internal/creator-learning-paths/${encodeURIComponent(pathId)}/purchase-manifest`,
      {
        method: 'GET',
        headers: {
          ...internalHeaders('payment-service', traceId),
          Accept: 'application/json',
        },
      },
    );
    if (response.status === 404) return { kind: 'NOT_FOUND' };
    if (!response.ok) return { kind: 'UNAVAILABLE' };
    const body: unknown = await response.json();
    if (!body || typeof body !== 'object' || Array.isArray(body)) return { kind: 'UNAVAILABLE' };
    const envelope = body as { success?: unknown; code?: unknown; data?: unknown };
    if (envelope.success !== true || envelope.code !== response.status || !envelope.data || typeof envelope.data !== 'object' || Array.isArray(envelope.data)) {
      return { kind: 'UNAVAILABLE' };
    }
    const value = envelope.data as Record<string, unknown>;
    if (value.pathId !== pathId || typeof value.pathSlug !== 'string' || !value.pathSlug || !Number.isSafeInteger(value.pathRevision)
      || typeof value.pathFingerprint !== 'string' || !value.pathFingerprint
      || typeof value.creatorId !== 'string' || !value.creatorId
      || typeof value.title !== 'string' || !value.title
      || (value.learningMode !== undefined && value.learningMode !== 'FREE' && value.learningMode !== 'SEQUENTIAL')
      || !Array.isArray(value.contents) || value.contents.length < 1 || value.contents.length > 200) {
      return { kind: 'UNAVAILABLE' };
    }
    const contents: CreatorLearningPathPurchaseCatalog['contents'] = [];
    const contentIds = new Set<string>();
    for (const raw of value.contents) {
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { kind: 'UNAVAILABLE' };
      const content = raw as Record<string, unknown>;
      if (typeof content.contentId !== 'string' || !content.contentId
        || contentIds.has(content.contentId)
        || (content.courseVersionId !== null && typeof content.courseVersionId !== 'string')
        || typeof content.title !== 'string' || !content.title
        || (content.slug !== null && typeof content.slug !== 'string')
        || typeof content.available !== 'boolean') return { kind: 'UNAVAILABLE' };
      contentIds.add(content.contentId);
      contents.push({
        contentId: content.contentId,
        courseVersionId: typeof content.courseVersionId === 'string' ? content.courseVersionId : null,
        title: content.title,
        slug: typeof content.slug === 'string' ? content.slug : null,
        available: content.available,
      });
    }
    return {
      kind: 'FOUND',
      catalog: {
        pathId,
        pathSlug: value.pathSlug,
        pathRevision: Number(value.pathRevision),
        pathFingerprint: value.pathFingerprint,
        creatorId: value.creatorId,
        title: value.title,
        pricingModel: 'PATH_FIXED',
        priceVnd: typeof value.priceVnd === 'number' && Number.isSafeInteger(value.priceVnd) && value.priceVnd >= 0 ? value.priceVnd : null,
        trialContentId: typeof value.trialContentId === 'string' ? value.trialContentId : '',
        learningMode: value.learningMode === 'SEQUENTIAL' ? 'SEQUENTIAL' : 'FREE',
        contentOrder: Array.isArray(value.contentOrder) && value.contentOrder.every((id) => typeof id === 'string')
          ? value.contentOrder as string[]
          : contents.map((content) => content.contentId),
        contents,
      },
    };
  } catch {
    return { kind: 'UNAVAILABLE' };
  }
}

export async function fetchCourseById(
  courseId: string,
  traceId?: string,
): Promise<CourseLite | null> {
  const result = await fetchCourseByIdWithStatus(courseId, traceId);
  return result.kind === 'FOUND' ? result.course : null;
}

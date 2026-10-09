import { internalHeaders } from '@lms/nestjs-common';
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
    const rawPrice = course.price;
    const hasPrice = typeof rawPrice === 'number' || (typeof rawPrice === 'string' && rawPrice.trim().length > 0);
    const price = hasPrice ? Number(rawPrice) : Number.NaN;
    if (course.id !== courseId
      || typeof course.instructorId !== 'string' || !course.instructorId
      || typeof course.title !== 'string' || typeof course.slug !== 'string'
      || !['DRAFT', 'PUBLISHED', 'ARCHIVED'].includes(String(status))
      || !['OPEN', 'STOPPED'].includes(String(saleStatus))
      || !['AVAILABLE', 'UNAVAILABLE'].includes(String(servingStatus))
      || !hasPrice || !Number.isFinite(price) || price < 0) {
      return { kind: 'UNAVAILABLE' };
    }
    return {
      kind: 'FOUND',
      course: {
        id: course.id,
        instructorId: course.instructorId,
        title: course.title,
        slug: course.slug,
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

export async function fetchCourseById(
  courseId: string,
  traceId?: string,
): Promise<CourseLite | null> {
  const result = await fetchCourseByIdWithStatus(courseId, traceId);
  return result.kind === 'FOUND' ? result.course : null;
}

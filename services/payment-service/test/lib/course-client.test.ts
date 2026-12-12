import { beforeEach, describe, expect, it, vi } from 'vitest';

const httpMock = vi.hoisted(() => ({ fetchCourseWithCircuitBreaker: vi.fn() }));
vi.mock('../../src/lib/http.js', () => httpMock);

const { fetchCourseById, fetchCourseByIdWithStatus } = await import('../../src/lib/course-client.js');
const { fetchCourseWithCircuitBreaker } = await import('../../src/lib/http.js');

describe('Payment Course client', () => {
  beforeEach(() => vi.clearAllMocks());

  it('keeps the legacy nullable lookup on the typed lookup validation contract', async () => {
    vi.mocked(fetchCourseWithCircuitBreaker).mockResolvedValue(new Response(JSON.stringify({
      success: true,
      code: 200,
      data: { id: 'course-1' },
    }), { status: 200 }));

    const course = await fetchCourseById('course-1', 'trace-course-client');

    expect(course).toBeNull();
    expect(fetchCourseWithCircuitBreaker).toHaveBeenCalledOnce();
  });

  it('returns a typed ownership record only when the owner Course projection is complete', async () => {
    vi.mocked(fetchCourseWithCircuitBreaker).mockResolvedValue(new Response(JSON.stringify({
      success: true,
      code: 200,
      data: {
        id: 'course-1', title: 'Course', slug: 'course', creatorResourceKind: 'COURSE', price: 10, status: 'PUBLISHED', instructorId: 'creator-1',
        saleStatus: 'OPEN', servingStatus: 'AVAILABLE',
        activeVersionId: 'version-1', activeVersionNumber: 1,
      },
    }), { status: 200 }));

    await expect(fetchCourseByIdWithStatus('course-1', 'trace-course-client')).resolves.toMatchObject({
      kind: 'FOUND', course: { id: 'course-1', instructorId: 'creator-1', creatorResourceKind: 'COURSE', status: 'PUBLISHED' },
    });
  });

  it('preserves Content kind from the Course owner projection', async () => {
    vi.mocked(fetchCourseWithCircuitBreaker).mockResolvedValue(new Response(JSON.stringify({
      success: true,
      code: 200,
      data: {
        id: 'content-1', title: 'Content', slug: 'content', creatorResourceKind: 'CONTENT', price: 10,
        status: 'PUBLISHED', instructorId: 'creator-1', saleStatus: 'OPEN', servingStatus: 'AVAILABLE',
        activeVersionId: 'version-1', activeVersionNumber: 1,
      },
    }), { status: 200 }));

    await expect(fetchCourseByIdWithStatus('content-1')).resolves.toMatchObject({
      kind: 'FOUND', course: { id: 'content-1', creatorResourceKind: 'CONTENT' },
    });
  });

  it('treats missing or unknown sale status as an unavailable owner projection', async () => {
    vi.mocked(fetchCourseWithCircuitBreaker).mockResolvedValue(new Response(JSON.stringify({
      success: true,
      code: 200,
      data: {
        id: 'course-1', title: 'Course', slug: 'course', creatorResourceKind: 'COURSE', price: 10, status: 'PUBLISHED', instructorId: 'creator-1',
        activeVersionId: 'version-1', activeVersionNumber: 1,
      },
    }), { status: 200 }));

    await expect(fetchCourseByIdWithStatus('course-1', 'trace-missing-sale'))
      .resolves.toMatchObject({ kind: 'UNAVAILABLE' });

    vi.mocked(fetchCourseWithCircuitBreaker).mockResolvedValue(new Response(JSON.stringify({
      success: true,
      code: 200,
      data: {
        id: 'course-1', title: 'Course', slug: 'course', creatorResourceKind: 'COURSE', price: 10, status: 'PUBLISHED', instructorId: 'creator-1',
        saleStatus: 'PAUSED', servingStatus: 'AVAILABLE', activeVersionId: 'version-1', activeVersionNumber: 1,
      },
    }), { status: 200 }));
    await expect(fetchCourseByIdWithStatus('course-1', 'trace-unknown-sale'))
      .resolves.toMatchObject({ kind: 'UNAVAILABLE' });
  });

  it('fails closed when Course serving status is missing or unknown', async () => {
    vi.mocked(fetchCourseWithCircuitBreaker).mockResolvedValue(new Response(JSON.stringify({
      success: true, code: 200,
      data: {
        id: 'course-1', title: 'Course', slug: 'course', creatorResourceKind: 'COURSE', price: 10, status: 'PUBLISHED', instructorId: 'creator-1',
        saleStatus: 'OPEN', servingStatus: 'PAUSED', activeVersionId: 'version-1', activeVersionNumber: 1,
      },
    }), { status: 200 }));
    await expect(fetchCourseByIdWithStatus('course-1')).resolves.toMatchObject({ kind: 'UNAVAILABLE' });

    vi.mocked(fetchCourseWithCircuitBreaker).mockResolvedValue(new Response(JSON.stringify({
      success: true, code: 200,
      data: {
        id: 'course-1', title: 'Course', slug: 'course', creatorResourceKind: 'COURSE', price: 10, status: 'PUBLISHED', instructorId: 'creator-1',
        saleStatus: 'OPEN', servingStatus: 'PAUSED', activeVersionId: 'version-1', activeVersionNumber: 1,
      },
    }), { status: 200 }));
    await expect(fetchCourseByIdWithStatus('course-1')).resolves.toMatchObject({ kind: 'UNAVAILABLE' });
  });

  it('preserves a known unavailable serving status for command-level fail-closed decisions', async () => {
    vi.mocked(fetchCourseWithCircuitBreaker).mockResolvedValue(new Response(JSON.stringify({
      success: true, code: 200,
      data: {
        id: 'course-1', title: 'Course', slug: 'course', creatorResourceKind: 'COURSE', price: 10, status: 'PUBLISHED', instructorId: 'creator-1',
        saleStatus: 'OPEN', servingStatus: 'UNAVAILABLE', activeVersionId: 'version-1', activeVersionNumber: 1,
      },
    }), { status: 200 }));

    await expect(fetchCourseByIdWithStatus('course-1')).resolves.toMatchObject({
      kind: 'FOUND', course: { saleStatus: 'OPEN', servingStatus: 'UNAVAILABLE' },
    });
  });

  it.each([
    ['missing', undefined],
    ['null', null],
    ['empty', ''],
    ['boolean', false],
    ['fractional VND', 10.5],
    ['unsafe integer', Number.MAX_SAFE_INTEGER + 1],
  ])('fails closed on a %s Course price', async (_label, price) => {
    const course: Record<string, unknown> = {
      id: 'course-1', title: 'Course', slug: 'course', creatorResourceKind: 'COURSE', status: 'PUBLISHED', instructorId: 'creator-1', saleStatus: 'OPEN', servingStatus: 'AVAILABLE',
      activeVersionId: 'version-1', activeVersionNumber: 1,
    };
    if (price !== undefined) course.price = price;
    vi.mocked(fetchCourseWithCircuitBreaker).mockResolvedValue(new Response(JSON.stringify({ success: true, code: 200, data: course }), { status: 200 }));

    await expect(fetchCourseByIdWithStatus('course-1')).resolves.toMatchObject({ kind: 'UNAVAILABLE' });
  });

  it('continues to accept numeric string prices from the owner wire contract', async () => {
    vi.mocked(fetchCourseWithCircuitBreaker).mockResolvedValue(new Response(JSON.stringify({
      success: true, code: 200,
      data: {
        id: 'course-1', title: 'Course', slug: 'course', creatorResourceKind: 'COURSE', price: '10', status: 'PUBLISHED', instructorId: 'creator-1',
        saleStatus: 'OPEN', servingStatus: 'AVAILABLE', activeVersionId: 'version-1', activeVersionNumber: 1,
      },
    }), { status: 200 }));

    await expect(fetchCourseByIdWithStatus('course-1')).resolves.toMatchObject({ kind: 'FOUND', course: { price: 10 } });
  });
});

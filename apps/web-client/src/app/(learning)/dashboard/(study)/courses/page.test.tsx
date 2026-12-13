import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  getMyCoursesAction: vi.fn(),
  getMyLearnerCreatorPathManifestsAction: vi.fn(),
  redirect: vi.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  }),
}));

vi.mock('next/navigation', () => ({
  redirect: mocks.redirect,
}));

vi.mock('@/app/actions/learning', () => ({
  getMyCoursesAction: mocks.getMyCoursesAction,
  getMyLearnerCreatorPathManifestsAction: mocks.getMyLearnerCreatorPathManifestsAction,
}));

import MyCoursesLoading from './loading';
import MyCoursesPage from './page';

function sampleManifest(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    id: 'reg-1',
    pathId: '11111111-1111-4111-8111-111111111111',
    pathRevision: 2,
    pathFingerprint: 'fp-1',
    sourceOrderId: 'ord-1',
    pathTitle: 'Python nền tảng 12 tuần',
    pathSlug: 'python-nen-tang',
    thumbnailUrl: 'https://cdn.example.com/python-path.jpg',
    description: 'Lộ trình học Python từ cơ bản đến thực hành.',
    estimatedHours: 14,
    lastAccessedAt: '2026-12-08T10:00:00.000Z',
    nextContentId: 'c2',
    manifest: {
      entries: [
        { contentId: 'c1', learnedCourseVersionId: 'v1', contentTitle: 'Bài 1: Cú pháp Python' },
        { contentId: 'c2', learnedCourseVersionId: 'v2', contentTitle: 'Bài 2: Cấu trúc dữ liệu' },
        { contentId: 'c3', learnedCourseVersionId: 'v3', contentTitle: 'Bài 3: Hàm & Module' },
      ],
    },
    learningMode: 'SEQUENTIAL',
    contentOrder: ['c1', 'c2', 'c3'],
    completedContentIds: ['c1'],
    unlockedContentIds: ['c1', 'c2'],
    entitledContentIds: ['c1', 'c2', 'c3'],
    createdAt: '2026-12-01T10:00:00.000Z',
    ...overrides,
  };
}

describe('owned courses / learning paths', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders a dedicated skeleton loading state', () => {
    const markup = renderToStaticMarkup(<MyCoursesLoading />);
    expect(markup).toContain('Khóa học của tôi');
    expect(markup).toContain('Đang tải danh sách lộ trình học tập bạn sở hữu...');
    expect(markup).toContain('role="status"');
  });

  it('renders owned Learning Paths as primary cards with cover image, description, progress, and continue action without grouping flat contents', async () => {
    mocks.getMyLearnerCreatorPathManifestsAction.mockResolvedValue({
      success: true,
      code: 200,
      message: 'OK',
      trace_id: 'trace-paths',
      data: [sampleManifest()],
    });
    mocks.getMyCoursesAction.mockResolvedValue({
      success: true,
      code: 200,
      message: 'OK',
      trace_id: 'trace-courses',
      data: [
        { id: 'c1', title: 'Bài 1: Cú pháp Python', progressPercent: 100, accessStatus: 'ACTIVE', creatorResourceKind: 'CONTENT' },
        { id: 'c2', title: 'Bài 2: Cấu trúc dữ liệu', progressPercent: 40, accessStatus: 'ACTIVE', creatorResourceKind: 'CONTENT' },
        { id: 'standalone-1', title: 'Khóa học lẻ HTTP', progressPercent: 25, accessStatus: 'ACTIVE', creatorResourceKind: 'COURSE' },
        { id: 'legacy-1', title: 'Previous lesson', accessStatus: 'REVOKED', creatorResourceKind: 'CONTENT' },
      ],
    });

    const markup = renderToStaticMarkup(await MyCoursesPage());

    expect(markup).toContain('href="/dashboard/certificates"');
    expect(markup).toContain('aria-current="page"');
    expect(markup).toContain('Chứng chỉ');
    expect(markup).toContain('Python nền tảng 12 tuần');
    expect(markup).toContain('https://cdn.example.com/python-path.jpg');
    expect(markup).toContain('Lộ trình học Python từ cơ bản đến thực hành.');
    expect(markup).toContain('3 nội dung');
    expect(markup).toContain('~14 giờ');
    expect(markup).toContain('1/3 nội dung');
    expect(markup).toContain('33%');
    expect(markup).toContain('Tiếp tục học');
    expect(markup).toContain('/learn/c2?creatorVersionId=v2&amp;creatorPathId=11111111-1111-4111-8111-111111111111&amp;creatorPathRevision=2&amp;returnTo=%2Fdashboard%2Fcourses');
    expect(markup).toContain('Xem nội dung');
    // Contents inside the owned path must NOT duplicate into standalone cards
    expect(markup).not.toContain('Bài 1: Cú pháp Python');
    // Standalone / legacy enrollments outside paths remain visible
    expect(markup).toContain('Khóa học lẻ HTTP');
    expect(markup).toContain('Tiến độ 25%');
    expect(markup).toContain('/learn/standalone-1?returnTo=%2Fdashboard%2Fcourses');
    expect(markup).toContain('Previous lesson');
    expect(markup).toContain('Hiện không thể truy cập');
  });

  it('renders ordered contents inside a selected Learning Path when pathId query param is provided', async () => {
    mocks.getMyLearnerCreatorPathManifestsAction.mockResolvedValue({
      success: true,
      code: 200,
      message: 'OK',
      trace_id: 'trace-detail',
      data: [sampleManifest()],
    });
    mocks.getMyCoursesAction.mockResolvedValue({
      success: true,
      code: 200,
      message: 'OK',
      trace_id: 'trace-courses',
      data: [
        { id: 'c1', title: 'Bài 1: Cú pháp Python', totalLessons: 4, totalDuration: 900, progressPercent: 100, accessStatus: 'ACTIVE', creatorResourceKind: 'CONTENT' },
        { id: 'c2', title: 'Bài 2: Cấu trúc dữ liệu', totalLessons: 5, totalDuration: 1200, progressPercent: 40, accessStatus: 'ACTIVE', creatorResourceKind: 'CONTENT' },
        { id: 'c3', title: 'Bài 3: Hàm &amp; Module', totalLessons: 3, totalDuration: 600, progressPercent: 0, accessStatus: 'ACTIVE', creatorResourceKind: 'CONTENT' },
      ],
    });

    const markup = renderToStaticMarkup(
      await MyCoursesPage({ searchParams: Promise.resolve({ pathId: '11111111-1111-4111-8111-111111111111' }) }),
    );

    expect(markup).toContain('Quay lại danh sách lộ trình');
    expect(markup).toContain('Nội dung trong lộ trình');
    expect(markup).toContain('Bài 1: Cú pháp Python');
    expect(markup).toContain('Đã hoàn thành');
    expect(markup).toContain('Xem lại');
    expect(markup).toContain('Bài 2: Cấu trúc dữ liệu');
    expect(markup).toContain('Vào học');
    expect(markup).toContain('Hoàn thành nội dung trước để mở');
    expect(markup).toContain('Đang khóa');
  });

  it('renders explicit empty state only when both Learning Paths and standalone courses are empty', async () => {
    mocks.getMyLearnerCreatorPathManifestsAction.mockResolvedValue({
      success: true,
      code: 200,
      message: 'OK',
      trace_id: 'trace-empty-paths',
      data: [],
    });
    mocks.getMyCoursesAction.mockResolvedValue({
      success: true,
      code: 200,
      message: 'OK',
      trace_id: 'trace-empty-courses',
      data: [],
    });

    const markup = renderToStaticMarkup(await MyCoursesPage());
    expect(markup).toContain('Bạn chưa sở hữu lộ trình học tập nào.');
    expect(markup).toContain('/creator-paths');
    expect(markup).not.toContain('role="alert"');
  });

  it('renders safe error state with retry instead of empty state when backend fails', async () => {
    mocks.getMyLearnerCreatorPathManifestsAction.mockResolvedValue({
      success: false,
      code: 503,
      message: 'Creator Path dependency unavailable; retry the library',
      trace_id: 'trace-err',
      data: null,
    });
    mocks.getMyCoursesAction.mockResolvedValue({
      success: true,
      code: 200,
      message: 'OK',
      trace_id: 'trace-ok',
      data: [],
    });

    const markup = renderToStaticMarkup(await MyCoursesPage());
    expect(markup).toContain('role="alert"');
    expect(markup).toContain('Chưa tải được danh sách khóa học');
    expect(markup).toContain('Thử lại');
    expect(markup).not.toContain('Bạn chưa sở hữu lộ trình học tập nào.');
    expect(markup).not.toContain('Creator Path dependency unavailable');
  });

  it('redirects to login on 401 responses', async () => {
    mocks.getMyLearnerCreatorPathManifestsAction.mockResolvedValue({
      success: false,
      code: 401,
      message: 'Unauthorized',
      trace_id: 'trace-401',
      data: null,
    });
    mocks.getMyCoursesAction.mockResolvedValue({
      success: true,
      code: 200,
      message: 'OK',
      trace_id: 'trace-ok',
      data: [],
    });

    await expect(MyCoursesPage()).rejects.toThrow('NEXT_REDIRECT:/login?returnTo=%2Fdashboard%2Fcourses');
  });
});

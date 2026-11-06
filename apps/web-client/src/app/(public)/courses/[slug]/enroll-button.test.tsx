import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { EnrollButton } from './enroll-button';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock('@/lib/redux/hooks', () => ({
  useAppSelector: (selector: (state: { auth: { isAuthenticated: boolean } }) => unknown) =>
    selector({ auth: { isAuthenticated: true } }),
}));
vi.mock('@/app/actions/student', () => ({
  enrollCourseAction: vi.fn(),
  getCourseReviewsAction: vi.fn(),
  getMyCourseReviewAction: vi.fn(),
  upsertCourseReviewAction: vi.fn(),
}));
vi.mock('@/app/actions/learning', () => ({ getEnrollmentStatusAction: vi.fn() }));
vi.mock('@/app/actions/payment', () => ({ createOrderAction: vi.fn() }));

function renderEnrollButton(isFree: boolean, resourceLabel: 'Skill' | 'khóa học') {
  return renderToStaticMarkup(
    <EnrollButton
      courseId="creator-resource-1"
      courseSlug="creator-resource"
      courseTitle="Nội dung Creator thử nghiệm"
      isEnrolled={false}
      isFree={isFree}
      isOrderHistoryAvailable={false}
      resourceLabel={resourceLabel}
      price={isFree ? 0 : 99000}
    />,
  );
}

describe('Creator resource enrollment action', () => {
  it('keeps free Skill enrollment available when payment order history is unavailable', () => {
    const html = renderEnrollButton(true, 'Skill');

    expect(html).toContain('Đăng ký Skill miễn phí');
    expect(html).not.toContain('Chưa kiểm tra được đơn hàng');
  });

  it('keeps free Course enrollment available when payment order history is unavailable', () => {
    const html = renderEnrollButton(true, 'khóa học');

    expect(html).toContain('Đăng ký khóa học miễn phí');
    expect(html).not.toContain('Chưa kiểm tra được đơn hàng');
  });

  it('continues to block paid orders when order history is unavailable', () => {
    const html = renderEnrollButton(false, 'khóa học');

    expect(html).toContain('Chưa kiểm tra được đơn hàng và quyền học hiện có');
    expect(html).not.toContain('Mua khóa học');
  });
});

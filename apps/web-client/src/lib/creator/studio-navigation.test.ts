import { describe, expect, it } from 'vitest';
import { isCreatorStudioNavItemActive, resolveCreatorBreadcrumb } from './studio-navigation';

describe('Creator Studio navigation', () => {
  it('places the Path FAQ editor in Q&A navigation and breadcrumbs', () => {
    const path = '/creator/studio/learning-paths/abc/faqs/?from=inbox';
    expect(isCreatorStudioNavItemActive(path, '/creator/studio/qa')).toBe(true);
    expect(isCreatorStudioNavItemActive(path, '/creator/studio/learning-paths')).toBe(false);
    expect(isCreatorStudioNavItemActive(path, '/creator/studio')).toBe(false);
    expect(resolveCreatorBreadcrumb(path)).toEqual([
      { label: 'Creator Studio', href: '/creator/studio' },
      { label: 'Hỏi & Đáp (Q&A)', href: '/creator/studio/qa' },
      { label: 'Kho FAQ', href: '/creator/studio/qa/faqs' },
      { label: 'Biên tập FAQ' },
    ]);
    expect(resolveCreatorBreadcrumb('/creator/studio/qa/faqs').at(-1)?.label).toBe('Kho FAQ');
  });
  it('resolves the dashboard and normalizes a trailing slash', () => {
    expect(resolveCreatorBreadcrumb('/creator/studio/')).toEqual([
      { label: 'Creator Studio', href: '/creator/studio' },
      { label: 'Tổng quan' },
      { label: 'Bảng điều khiển' },
    ]);
  });

  it('uses a friendly detail label and never exposes a resource ID or query', () => {
    const breadcrumb = resolveCreatorBreadcrumb('/creator/studio/courses/9c3f0a12/curriculum/?step=2');

    expect(breadcrumb.map(({ label }) => label)).toEqual([
      'Creator Studio',
      'Nội dung Creator',
      'Chương trình học',
    ]);
    expect(JSON.stringify(breadcrumb)).not.toContain('9c3f0a12');
  });

  it('keeps private course and library routes in separate navigation items', () => {
    expect(isCreatorStudioNavItemActive('/creator/studio/courses/abc/curriculum', '/creator/studio/courses')).toBe(true);
    expect(isCreatorStudioNavItemActive('/creator/studio/courses/abc/curriculum', '/creator/studio/contents')).toBe(false);
    expect(isCreatorStudioNavItemActive('/creator/studio/contents/abc', '/creator/studio/contents')).toBe(true);
    expect(isCreatorStudioNavItemActive('/creator/studio/contents/abc', '/creator/studio/courses')).toBe(false);
  });

  it('marks Creator Path routes active and resolves normal breadcrumbs', () => {
    expect(isCreatorStudioNavItemActive('/creator/studio/learning-paths/abc', '/creator/studio/learning-paths')).toBe(true);
    expect(isCreatorStudioNavItemActive('/creator/studio/learning-paths/abc', '/creator/studio/contents')).toBe(false);
    expect(resolveCreatorBreadcrumb('/creator/studio/learning-paths')).toEqual([
      { label: 'Creator Studio', href: '/creator/studio' },
      { label: 'Nội dung Creator', href: '/creator/studio/learning-paths' },
      { label: 'Lộ trình Creator' },
    ]);
    const detailBreadcrumb = resolveCreatorBreadcrumb('/creator/studio/learning-paths/abc');
    expect(detailBreadcrumb.map(({ label }) => label)).toEqual(['Creator Studio', 'Nội dung Creator', 'Chi tiết lộ trình']);
    expect(JSON.stringify(detailBreadcrumb)).not.toContain('abc');
  });

  it('keeps retired Skill history out of active content navigation', () => {
    expect(isCreatorStudioNavItemActive('/creator/studio/skills/abc/detail', '/creator/studio/contents')).toBe(false);
    expect(resolveCreatorBreadcrumb('/creator/studio/skills/abc/detail').at(-1)?.label).toBe('Chi tiết kỹ năng lịch sử');
  });

  it('routes learners and orders to the current workspace items while retaining legacy analytics access', () => {
    expect(isCreatorStudioNavItemActive('/creator/studio/learners/abc', '/creator/studio/learners')).toBe(true);
    expect(isCreatorStudioNavItemActive('/creator/studio/learning-analytics', '/creator/studio/learners')).toBe(true);
    expect(isCreatorStudioNavItemActive('/creator/studio/orders', '/creator/studio/orders')).toBe(true);
    expect(resolveCreatorBreadcrumb('/creator/studio/orders').at(-1)?.label).toBe('Đơn hàng');
  });

  it.each([
    ['/creator/studio/skills/create', 'Tạo kỹ năng'],
    ['/creator/studio/courses/create', 'Tạo khóa học'],
  ])('uses the legacy resource name for %s', (path, label) => {
    expect(resolveCreatorBreadcrumb(path).at(-1)?.label).toBe(label);
  });

  it('marks nested visible routes active and keeps dashboard exact-match behavior', () => {
    expect(isCreatorStudioNavItemActive('/creator/studio/contents/abc?step=2', '/creator/studio/contents')).toBe(true);
    expect(isCreatorStudioNavItemActive('/creator/studio/contents', '/creator/studio')).toBe(false);
    expect(isCreatorStudioNavItemActive('/creator/studio', '/creator/studio')).toBe(true);
  });
});

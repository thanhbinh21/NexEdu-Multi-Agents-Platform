import { describe, expect, it } from 'vitest';
import { isCreatorStudioNavItemActive, resolveCreatorBreadcrumb } from './studio-navigation';

describe('Creator Studio navigation', () => {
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

  it('keeps hidden course and skill aliases under the visible Content navigation item', () => {
    expect(isCreatorStudioNavItemActive('/creator/studio/skills/abc/detail', '/creator/studio/contents')).toBe(true);
    expect(resolveCreatorBreadcrumb('/creator/studio/skills/abc/detail').at(-1)?.label).toBe('Chi tiết kỹ năng');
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

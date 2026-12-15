import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { CreatorDirectorySearch, InstructorDirectoryToolbar } from './instructor-filters';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams('q=react&sortBy=courses'),
}));

describe('CreatorDirectory Hero and Toolbar', () => {
  it('renders synced 3-column blue-glass hero with search form and highlight features', () => {
    const html = renderToStaticMarkup(<CreatorDirectorySearch initialQ="react" />);

    expect(html).toContain('Chọn người dẫn dắt.');
    expect(html).toContain('Học cùng Creator.');
    expect(html).toContain('Chuyên môn rõ ràng');
    expect(html).toContain('Nội dung biên soạn');
    expect(html).toContain('Đánh giá minh bạch');
    expect(html).toContain('name="q"');
    expect(html).toContain('value="react"');
    expect(html).toContain('Xóa từ khóa');
  });

  it('renders toolbar with catalog heading, count, sort, and view toggle', () => {
    const html = renderToStaticMarkup(
      <InstructorDirectoryToolbar first={1} last={12} total={15} sortBy="courses" view="grid" />,
    );

    expect(html).toContain('Danh sách Creator trên NexEdu');
    expect(html).toContain('1–12');
    expect(html).toContain('15');
    expect(html).toContain('Nhiều khóa học nhất');
    expect(html).toContain('Hiển thị dạng lưới');
    expect(html).toContain('Hiển thị dạng danh sách');
  });
});

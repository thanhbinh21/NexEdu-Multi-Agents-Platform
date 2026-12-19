import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { CreatorLearningPathPublicDto } from '@lms/types';
import type { PathAccessSnapshot } from './creator-learning-path-public-detail';

const auth = vi.hoisted(() => ({ user: null as { id: string } | null, isLoading: false }));
beforeEach(() => { auth.user = null; auth.isLoading = false; });

vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: vi.fn() }),
  usePathname: () => '/creator-paths/example',
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock('@/lib/redux/hooks', () => ({
  useAppSelector: (selector: (state: unknown) => unknown) => selector({ auth }),
}));
vi.mock('@/components/shared/public-page', () => ({
  PublicPageShell: ({ children }: { children: unknown }) => children,
  PublicPageHeader: ({ title, description }: { title: string; description: string }) => createElement('header', null, title, description),
}));
import {
  CreatorLearningPathPublicDetail,
  scheduleTransferExpiry,
  shouldCloseCreatorPathCheckout,
  shouldIgnoreCreatorPathOrderPoll,
} from './creator-learning-path-public-detail';

describe('Creator Path fixed-price presentation', () => {
  const path: CreatorLearningPathPublicDto = {
    id: 'path', slug: 'example', revision: 1, creatorId: 'creator', creatorName: 'Creator',
    schemaVersion: 2, pricingModel: 'PATH_FIXED', priceVnd: 200_000, learningMode: 'FREE',
    title: 'Lộ trình', description: 'Mô tả', goal: '', targetAudience: '', prerequisites: [],
    estimatedHours: null, stages: [], publishedAt: '2026-12-01T00:00:00Z', fingerprint: 'snapshot',
  };

  function markup(priceVnd: number, pathOverrides: Partial<CreatorLearningPathPublicDto> = {}, initialAccess: PathAccessSnapshot = { learnerId: null, status: 'ready', manifest: null }) {
    return renderToStaticMarkup(createElement(CreatorLearningPathPublicDetail, {
      slug: path.slug, path: { ...path, ...pathOverrides, priceVnd }, pathError: null,
      initialAccess,
    }));
  }

  it('keeps purchase and trial actions hidden while restoring the learner session', () => {
    auth.isLoading = true;
    const html = markup(200_000, {}, { learnerId: null, status: 'waiting', manifest: null });
    expect(html).toContain('Đang kiểm tra quyền học…');
    expect(html).not.toContain('>Mua lộ trình<');
    expect(html).not.toContain('>Học thử miễn phí');
  });

  it('renders the same pending server snapshot when client authentication has already finished restoring', () => {
    const pending: PathAccessSnapshot = { learnerId: null, status: 'waiting', manifest: null };
    auth.isLoading = true;
    const serverHtml = markup(200_000, {}, pending);
    auth.isLoading = false;
    expect(markup(200_000, {}, pending)).toBe(serverHtml);
    expect(serverHtml).toContain('Đang kiểm tra quyền học…');
  });

  it.each([false, true])('shows the appropriate learning action for a buyer (started=%s), without a trial button', started => {
    auth.user = { id: 'learner' };
    const html = markup(200_000, {
      trialContentId: 'content',
      stages: [{ id: 'stage', title: 'First stage', entries: [{ id: 'entry', kind: 'CONTENT', contentId: 'content', title: 'Read APIs', context: '', availability: 'AVAILABLE', access: 'FREE', href: '/learn/content/lesson/first', courseVersionId: 'version', lessonKey: 'lesson:first', price: 0, reason: null }] }],
    }, { learnerId: 'learner', status: 'ready', manifest: {
      entries: [{ contentId: 'content', learnedCourseVersionId: 'version' }], entitledContentIds: ['content'],
      pathRevision: 1, learningMode: 'FREE', contentOrder: ['content'], unlockedContentIds: ['content'], completedContentIds: started ? ['content'] : [],
    } });
    expect(html).toContain(started ? 'Tiếp tục học</a>' : 'Vào học</a>');
    expect(html).not.toContain('>Học thử miễn phí');
    expect(html).not.toContain('>Mua lộ trình<');
  });

  it('shows learning commitments alongside the Path price without the obsolete payment explanation', () => {
    const html = markup(200_000);
    expect(html).toContain('Giá trọn lộ trình');
    expect(html).toContain('Cam kết học tập');
    expect(html).toContain('Lưu tiến độ để tiếp tục học khi quay lại.');
    expect(html).not.toContain('không làm giảm giá trọn lộ trình');
    expect(html).not.toContain('trừ khỏi báo giá');
    expect(html).not.toContain('phần còn lại');
  });

  it('offers free registration without describing a purchase', () => {
    const html = markup(0);
    expect(html).toContain('Ghi danh miễn phí');
    expect(html).not.toContain('Thanh toán một lần');
  });

  it('keeps the cover and both enrollment actions in the first section and full details in the second', () => {
    const html = markup(200_000, {
      thumbnailUrl: 'https://res.cloudinary.com/demo/image/upload/path-cover.png',
      trialContentId: 'content', goal: 'Tự xây dựng một API hoàn chỉnh.',
      learningOutcomes: ['Thiết kế và kiểm thử API'],
      stages: [{ id: 'stage', title: 'Bắt đầu', entries: [{ id: 'entry', kind: 'CONTENT', contentId: 'content', title: 'HTTP', context: '', availability: 'AVAILABLE', access: 'FREE', href: '/learn/content/lesson/first', courseVersionId: 'version', lessonKey: 'lesson:first', price: 0, reason: null }] }],
    });
    const intro = html.match(/<section aria-label="Giới thiệu và đăng ký lộ trình"[\s\S]*?<\/section>/)?.[0] || '';
    const details = html.match(/<section aria-labelledby="path-details-title"[\s\S]*?<\/section>/)?.[0] || '';
    expect(intro).toContain('path-cover.png');
    expect(intro).toContain('Mua lộ trình');
    expect(intro).toContain('Học thử miễn phí');
    expect(intro).not.toContain('Thiết kế và kiểm thử API');
    expect(details).toContain('Thiết kế và kiểm thử API');
    expect(details).toContain('Tự xây dựng một API hoàn chỉnh.');
    expect(details).toContain('Tác giả: Creator');
    expect((html.slice(0, html.indexOf('<section aria-labelledby="path-stages"')).match(/<section /g) || [])).toHaveLength(2);
  });

  it('distinguishes new free lessons from paid trials without changing the pinned registration', () => {
    auth.user = { id: 'learner' };
    const entry = { id: 'entry', kind: 'CONTENT' as const, contentId: 'content', title: 'HTTP', context: '', availability: 'AVAILABLE' as const, access: 'FREE' as const, href: '/learn/content/lesson/first', courseVersionId: 'version', lessonKey: 'lesson:first', price: 0, reason: null };
    const html = markup(0, {
      revision: 2,
      stages: [{ id: 'stage', title: 'Bắt đầu', entries: [entry, { ...entry, id: 'second', contentId: 'second' }] }],
    }, { learnerId: 'learner', status: 'ready', manifest: {
      entries: [{ contentId: 'content', learnedCourseVersionId: 'version' }],
      entitledContentIds: ['content'], pathRevision: 1, learningMode: 'FREE',
      contentOrder: ['content'], unlockedContentIds: ['content'], completedContentIds: [],
    } });
    expect(html).not.toContain('Học thử miễn phí');
    expect(html).toContain('Có bài mới');
    expect(html).toContain('Học miễn phí');
    expect(html).toContain('Vào học</a>');
  });

  it('hides the free trial for an existing path registration even when some contents are not yet in its manifest', () => {
    auth.user = { id: 'learner' };
    const entry = { id: 'entry', kind: 'CONTENT' as const, contentId: 'content', title: 'HTTP', context: '', availability: 'AVAILABLE' as const, access: 'FREE' as const, href: '/learn/content/lesson/first', courseVersionId: 'version', lessonKey: 'lesson:first', price: 0, reason: null };
    const html = markup(200_000, {
      trialContentId: 'content',
      stages: [{ id: 'stage', title: 'Bắt đầu', entries: [entry, { ...entry, id: 'second', contentId: 'second' }] }],
    }, { learnerId: 'learner', status: 'ready', manifest: {
      entries: [{ contentId: 'content', learnedCourseVersionId: 'version' }],
      entitledContentIds: ['content'], pathRevision: 1, learningMode: 'FREE',
      contentOrder: ['content', 'second'], unlockedContentIds: ['content'], completedContentIds: [],
    } });
    expect(html).toContain('Vào học</a>');
    const intro = html.match(/<section aria-label="Giới thiệu và đăng ký lộ trình"[\s\S]*?<\/section>/)?.[0] || '';
    expect(intro).not.toContain('>Học thử miễn phí');
  });

  it('derives overview bullets from published description while retaining the complete original', () => {
    const description = 'Hiểu giao thức HTTP. Thiết kế API an toàn.\n- Kiểm thử quyền truy cập.';
    const html = markup(0, { description });
    expect(html).toContain('Tổng quan lộ trình');
    expect(html).toContain('<li class="break-words">Hiểu giao thức HTTP.</li>');
    expect(html).toContain('Mô tả đầy đủ');
    expect(html).not.toContain('<details');
    expect(html).toContain(description);
    const updated = markup(0, { description: 'Mô tả xuất bản mới. Kiểm tra yêu cầu lặp.' });
    expect(updated).toContain('Mô tả xuất bản mới.');
    expect(updated).not.toContain('Hiểu giao thức HTTP.');
  });

  it('shows published learning benefits without displaying legacy prerequisites', () => {
    const html = markup(200_000, {
      learningOutcomes: ['Thiết kế API có xác thực', 'Kiểm thử luồng lỗi'],
      prerequisites: ['Đã biết cú pháp JavaScript cơ bản'],
    });

    expect(html).toContain('Bạn sẽ nhận được gì từ lộ trình này?');
    expect(html).toContain('Thiết kế API có xác thực');
    expect(html).toContain('Kiểm thử luồng lỗi');
    expect(html).not.toContain('Kiến thức đầu vào');
    expect(html).not.toContain('Đã biết cú pháp JavaScript cơ bản');
  });

  it('does not reinterpret legacy prerequisites as benefits when outcomes are absent', () => {
    const html = markup(200_000, { prerequisites: ['Đã biết cú pháp JavaScript cơ bản'] });

    expect(html).not.toContain('Bạn sẽ nhận được gì từ lộ trình này?');
    expect(html).not.toContain('Thiết kế API có xác thực');
    expect(html).not.toContain('Kiến thức đầu vào');
    expect(html).not.toContain('Đã biết cú pháp JavaScript cơ bản');
    expect(html).not.toContain('Không yêu cầu kiến thức đầu vào cụ thể.');
  });
});

describe('Creator Path transfer expiry', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('runs the expiry callback at the payment deadline', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-04T10:00:00.000Z'));
    const onExpire = vi.fn();
    const cancel = scheduleTransferExpiry('2026-12-04T10:00:02.000Z', onExpire);

    vi.advanceTimersByTime(1_999);
    expect(onExpire).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    expect(onExpire).toHaveBeenCalledTimes(1);

    cancel();
  });

  it('cancels the expiry callback when the transfer countdown is removed', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-04T10:00:00.000Z'));
    const onExpire = vi.fn();
    const cancel = scheduleTransferExpiry('2026-12-04T10:00:02.000Z', onExpire);

    cancel();
    vi.advanceTimersByTime(2_000);

    expect(onExpire).not.toHaveBeenCalled();
  });

  it('treats a passed deadline as expired immediately', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-04T10:00:02.000Z'));
    const onExpire = vi.fn();

    scheduleTransferExpiry('2026-12-04T10:00:01.000Z', onExpire);
    vi.runOnlyPendingTimers();

    expect(onExpire).toHaveBeenCalledTimes(1);
  });

  it('does not schedule a timeout for an invalid payment deadline', () => {
    vi.useFakeTimers();
    const onExpire = vi.fn();

    const cancel = scheduleTransferExpiry('invalid-date', onExpire);
    vi.runAllTimers();

    expect(onExpire).not.toHaveBeenCalled();
    cancel();
  });

  it('closes checkout for confirmed payment or expiry, but not pending payment', () => {
    expect(shouldCloseCreatorPathCheckout('EXPIRED')).toBe(true);
    expect(shouldCloseCreatorPathCheckout('PENDING')).toBe(false);
    expect(shouldCloseCreatorPathCheckout('COMPLETED')).toBe(true);
  });

  it('ignores a stale pending poll after local expiry but preserves completion', () => {
    expect(shouldIgnoreCreatorPathOrderPoll('PENDING', true)).toBe(true);
    expect(shouldIgnoreCreatorPathOrderPoll('EXPIRED', true)).toBe(false);
    expect(shouldIgnoreCreatorPathOrderPoll('COMPLETED', true)).toBe(false);
    expect(shouldIgnoreCreatorPathOrderPoll('PENDING', false)).toBe(false);
  });
});

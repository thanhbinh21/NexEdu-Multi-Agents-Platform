import { afterEach, describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { CreatorLearningPathPublicDto } from '@lms/types';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: vi.fn() }),
  usePathname: () => '/creator-paths/example',
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock('@/lib/redux/hooks', () => ({
  useAppSelector: (selector: (state: unknown) => unknown) => selector({ auth: { user: null, isLoading: false } }),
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

  function markup(priceVnd: number) {
    return renderToStaticMarkup(createElement(CreatorLearningPathPublicDetail, {
      slug: path.slug, path: { ...path, priceVnd }, pathError: null,
      initialAccess: { learnerId: null, status: 'ready', manifest: null },
    }));
  }

  it('describes one fixed Path price without prorating owned Content', () => {
    const html = markup(200_000);
    expect(html).toContain('Giá trọn lộ trình');
    expect(html).toContain('không làm giảm giá trọn lộ trình');
    expect(html).not.toContain('trừ khỏi báo giá');
    expect(html).not.toContain('phần còn lại');
  });

  it('offers free registration without describing a purchase', () => {
    const html = markup(0);
    expect(html).toContain('Ghi danh lộ trình miễn phí');
    expect(html).not.toContain('Thanh toán một lần');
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

  it('closes checkout for a server EXPIRED status', () => {
    expect(shouldCloseCreatorPathCheckout('EXPIRED')).toBe(true);
    expect(shouldCloseCreatorPathCheckout('PENDING')).toBe(false);
    expect(shouldCloseCreatorPathCheckout('COMPLETED')).toBe(false);
  });

  it('ignores a stale pending poll after local expiry but preserves completion', () => {
    expect(shouldIgnoreCreatorPathOrderPoll('PENDING', true)).toBe(true);
    expect(shouldIgnoreCreatorPathOrderPoll('EXPIRED', true)).toBe(false);
    expect(shouldIgnoreCreatorPathOrderPoll('COMPLETED', true)).toBe(false);
    expect(shouldIgnoreCreatorPathOrderPoll('PENDING', false)).toBe(false);
  });
});

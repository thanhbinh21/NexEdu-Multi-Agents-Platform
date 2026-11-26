'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { SoftSelect } from '@/components/ui/soft-select';
import {
  enrollCourseAction,
  getCourseReviewsAction,
  getMyCourseReviewAction,
  upsertCourseReviewAction,
  type CourseReviewDto,
  type CourseReviewStatsDto,
  type MyCourseReviewDto,
} from '@/app/actions/student';
import { getEnrollmentStatusAction } from '@/app/actions/learning';
import { createOrderAction, type OrderDto, type PaymentInfo } from '@/app/actions/payment';
import { Loader2, ShoppingCart, Star, MessageSquare, Filter } from 'lucide-react';
import { useAppSelector } from '@/lib/redux/hooks';
import { safeCreatorActionError } from '@/lib/creator/safe-action-error';
import { scheduleTask } from '@/lib/schedule-task';
import { normalizeReturnIntent, withNestedReturnIntent, withReturnIntent } from '@/lib/return-intent';
import { PaymentStatusPanel } from '@/components/payment/PaymentStatusPanel';

interface EnrollButtonProps {
  courseId: string;
  courseSlug: string;
  courseTitle: string;
  isEnrolled: boolean;
  isAccessRevoked?: boolean;
  pendingOrder?: OrderDto | null;
  isOrderHistoryAvailable?: boolean;
  isAccessStatusAvailable?: boolean;
  isFree?: boolean;
  price?: number;
  resourceLabel?: 'Content' | 'Skill' | 'khóa học';
  returnToAfterLogin?: string;
  resourceVersionReviewRequired?: boolean;
  resourceVersionUnverified?: boolean;
  currentResourceVersionId?: string;
  enrolledResourceVersionId?: string;
  currentVersionNumber?: number;
  primaryLessonId?: string;
}

export function EnrollButton({ courseId, courseSlug, courseTitle, isEnrolled, isAccessRevoked = false, pendingOrder = null, isOrderHistoryAvailable = true, isAccessStatusAvailable = true, isFree = true, price = 0, resourceLabel = 'khóa học', returnToAfterLogin, resourceVersionReviewRequired = false, resourceVersionUnverified = false, currentResourceVersionId, enrolledResourceVersionId, currentVersionNumber, primaryLessonId }: EnrollButtonProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { isAuthenticated } = useAppSelector((state) => state.auth);
  const [isLoading, setIsLoading] = useState(false);
  const [errorStr, setErrorStr] = useState<string>('');
  const [payment, setPayment] = useState<{ orderId: string; paymentInfo: PaymentInfo } | null>(null);
  const [reviewedResourceVersionId, setReviewedResourceVersionId] = useState<string | null>(null);
  let parsedOrigin: string | null = null;
  try {
    parsedOrigin = returnToAfterLogin ? new URL(returnToAfterLogin, 'https://nexedu.invalid').searchParams.get('returnTo') : null;
  } catch {
    parsedOrigin = null;
  }
  const origin = normalizeReturnIntent(parsedOrigin);
  const readerVersionId = isEnrolled ? (enrolledResourceVersionId ?? currentResourceVersionId) : currentResourceVersionId;
  const creatorVersionQuery = resourceLabel === 'Content' && readerVersionId
    ? `?creatorVersionId=${encodeURIComponent(readerVersionId)}`
    : '';
  const learnPath = resourceLabel === 'Content'
    && primaryLessonId
    && readerVersionId
    && readerVersionId === currentResourceVersionId
    ? `/learn/${courseId}/lesson/${encodeURIComponent(primaryLessonId)}${creatorVersionQuery}`
    : `/learn/${courseId}${creatorVersionQuery}`;
  const learnHref = withNestedReturnIntent(learnPath, origin);
  const loginReturnTo = normalizeReturnIntent(returnToAfterLogin) || `/courses/${courseSlug}`;
  useEffect(() => {
    if (!isEnrolled || resourceLabel !== 'Content' || searchParams.get('readerReturnFocus') !== '1') return;
    const frame = window.requestAnimationFrame(() => {
      document.getElementById(`creator-content-learn-${courseId}`)?.focus({ preventScroll: true });
      const url = new URL(window.location.href);
      url.searchParams.delete('readerReturnFocus');
      window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
    });
    return () => window.cancelAnimationFrame(frame);
  }, [courseId, isEnrolled, resourceLabel, searchParams]);

  function openLearningContent(target?: Window | null) {
    if (resourceLabel === 'Content') {
      const learningTab = target ?? window.open(learnHref, '_blank');
      if (!learningTab) {
        setErrorStr('Không mở được trang học. Hãy cho phép mở tab mới rồi thử lại.');
        return;
      }
      learningTab.opener = null;
      learningTab.location.replace(learnHref);
      return;
    }
    router.push(learnHref);
  }

  const handleClick = async () => {
    if (isEnrolled) {
      openLearningContent();
      return;
    }

    if (!isAuthenticated) {
      router.push(withReturnIntent('/login', loginReturnTo));
      return;
    }

    setIsLoading(true);
    setErrorStr('');

    if (isFree) {
      const learningTab = resourceLabel === 'Content' ? window.open('about:blank', '_blank') : null;
      if (resourceLabel === 'Content' && !learningTab) {
        setIsLoading(false);
        setErrorStr('Không mở được trang học. Hãy cho phép mở tab mới rồi thử lại.');
        return;
      }
      if (learningTab) learningTab.opener = null;
      // Khoa hoc free: goi thang learning-service enroll.
      let result: Awaited<ReturnType<typeof enrollCourseAction>>;
      try {
        result = await enrollCourseAction(courseId);
      } catch {
        learningTab?.close();
        setIsLoading(false);
        setErrorStr('Chưa thể ghi danh lúc này. Vui lòng thử lại.');
        return;
      }
      setIsLoading(false);

      if (result.success) {
        openLearningContent(learningTab);
      } else if (result.code === 401) {
        learningTab?.close();
        setErrorStr('Vui lòng đăng nhập để ghi danh!');
        setTimeout(() => router.push(withReturnIntent('/login', loginReturnTo)), 1500);
      } else if (result.code === 409) {
        const currentAccess = await getEnrollmentStatusAction(courseId).catch(() => null);
        if (!currentAccess?.success || !currentAccess.data) {
          learningTab?.close();
          setErrorStr('Không thể xác minh quyền học. Hãy kiểm tra lại trước khi ghi danh.');
        } else if (currentAccess.data.status === 'ACTIVE') {
          openLearningContent(learningTab);
        } else if (currentAccess.data.status === 'REVOKED') {
          learningTab?.close();
          setErrorStr('Quyền học đã bị thu hồi. Ghi danh hoặc thanh toán lại không tự khôi phục quyền truy cập.');
        } else {
          learningTab?.close();
          setErrorStr(safeCreatorActionError(result.code, `Không thể ghi danh ${resourceLabel} lúc này.`));
        }
      } else {
        learningTab?.close();
        setErrorStr(safeCreatorActionError(result.code, 'Không thể ghi danh lúc này. Hãy thử lại sau.'));
      }
      return;
    }

    // Khoa hoc tra phi: tao order -> hien QR SePay. Client return khong the
    // xac nhan thanh cong; webhook moi phat enrollment.
    const orderRes = await createOrderAction(courseId);
    setIsLoading(false);

    if (!orderRes.success || !orderRes.data?.paymentInfo) {
      if (orderRes.code === 401) {
        setErrorStr(`Vui lòng đăng nhập để mua ${resourceLabel}`);
        setTimeout(() => router.push(withReturnIntent('/login', loginReturnTo)), 1500);
      } else if (orderRes.code === 409) {
        const currentAccess = await getEnrollmentStatusAction(courseId).catch(() => null);
        if (!currentAccess?.success || !currentAccess.data) {
          setErrorStr('Không thể xác minh quyền học. Hãy kiểm tra lại trước khi tiếp tục thanh toán.');
          return;
        }
        if (currentAccess.data.status === 'ACTIVE') {
          openLearningContent();
          return;
        }
        if (currentAccess.data.status === 'REVOKED') {
          setErrorStr('Quyền học đã bị thu hồi. Ghi danh hoặc thanh toán lại không tự khôi phục quyền truy cập.');
          return;
        }
        setErrorStr(safeCreatorActionError(orderRes.code, `Không thể tạo đơn cho ${resourceLabel} này.`));
      } else {
        setErrorStr(safeCreatorActionError(orderRes.code, 'Không thể tạo đơn hàng. Hãy thử lại sau.'));
      }
      return;
    }

    setPayment({ orderId: orderRes.data.orderId, paymentInfo: orderRes.data.paymentInfo });
  };

  if (isEnrolled) {
    return resourceLabel === 'Content'
      ? <Button asChild id={`creator-content-learn-${courseId}`} className="w-full"><a href={learnHref} target="_blank" rel="noreferrer">Vào học ngay</a></Button>
      : <Button className="w-full" onClick={() => openLearningContent()}>Vào học ngay</Button>;
  }

  if (isAccessRevoked) {
    return <div className="space-y-2 text-left">
      <p role="status" className="text-sm font-semibold text-rose-700">Quyền học đã bị thu hồi. Ghi danh hoặc thanh toán lại không tự khôi phục quyền truy cập.</p>
      <Button asChild variant="outline" className="w-full"><Link href={withNestedReturnIntent('/support', loginReturnTo)}>Liên hệ hỗ trợ</Link></Button>
    </div>;
  }

  if (!isEnrolled && resourceVersionUnverified) {
    return <div className="space-y-2 text-left">
      <p role="status" className="text-sm font-semibold text-amber-800">Chưa xác minh được phiên bản đang công bố. Tải lại thông tin {resourceLabel === 'Content' ? 'Content' : 'khóa học'} trước khi ghi danh.</p>
      <Button type="button" variant="outline" className="w-full" onClick={() => router.refresh()}>Tải lại khóa học</Button>
    </div>;
  }

  if (!isEnrolled && resourceVersionReviewRequired && reviewedResourceVersionId !== currentResourceVersionId) {
    return <div className="space-y-2 text-left">
      <p role="status" className="text-sm font-semibold text-amber-800">Gợi ý nối tới phiên bản nội dung khác. Xem lại phiên bản và giá hiện đang công bố trước khi ghi danh.</p>
      <Button type="button" variant="outline" className="w-full" onClick={() => setReviewedResourceVersionId(currentResourceVersionId ?? null)}>
        Tiếp tục với {resourceLabel === 'Content' ? 'Content' : 'Course'}Version {currentVersionNumber ? `v${currentVersionNumber}` : 'hiện hành'}
      </Button>
    </div>;
  }

  if (!isAccessStatusAvailable) {
    return <div className="space-y-2 text-left">
      <p role="status" className="text-sm font-semibold text-amber-800">Chưa xác minh được quyền học hiện có. Tải lại trạng thái trước khi ghi danh hoặc thanh toán.</p>
      <Button type="button" variant="outline" className="w-full" onClick={() => router.refresh()}>Kiểm tra lại</Button>
    </div>;
  }

  if (isAuthenticated && !isFree && !isOrderHistoryAvailable && !pendingOrder) {
    return <div className="space-y-2 text-left">
      <p role="status" className="text-sm font-semibold text-amber-800">Chưa kiểm tra được đơn hàng và quyền học hiện có. Tải lại trạng thái trước khi tạo đơn mới.</p>
      <Button type="button" variant="outline" className="w-full" onClick={() => router.refresh()}>Kiểm tra lại</Button>
    </div>;
  }

  return (
    <div className="flex w-full flex-col items-stretch gap-2">
      {pendingOrder ? (
        <PaymentStatusPanel
          orderId={pendingOrder.id}
          courseId={courseId}
          courseTitle={courseTitle}
          amount={pendingOrder.amount}
          currency={pendingOrder.currency}
          orderStatus={pendingOrder.status}
          expiresAt={pendingOrder.expiresAt}
          learnHref={learnHref}
          learnTarget={resourceLabel === 'Content' ? '_blank' : undefined}
          triggerLabel={pendingOrder.status === 'COMPLETED' ? 'Kiểm tra quyền học đã thanh toán' : 'Mua'}
        />
      ) : (
        <Button onClick={handleClick} disabled={isLoading} className="w-full whitespace-normal px-3 text-center font-bold shadow-md">
          {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          {!isLoading && !isFree && <ShoppingCart className="mr-2 h-4 w-4" />}
          {isFree
            ? `Đăng ký ${resourceLabel} miễn phí`
            : `Mua ${resourceLabel} — ${Number(price).toLocaleString('vi-VN')}đ`}
        </Button>
      )}
      {payment && (
        <PaymentStatusPanel
          orderId={payment.orderId}
          courseId={courseId}
          courseTitle={courseTitle}
          amount={payment.paymentInfo.amount}
          currency={payment.paymentInfo.currency}
          initialPaymentInfo={payment.paymentInfo}
          learnHref={learnHref}
          learnTarget={resourceLabel === 'Content' ? '_blank' : undefined}
        />
      )}
      {errorStr && <p className="text-xs text-red-500 font-semibold">{errorStr}</p>}
    </div>
  );
}

interface CourseReviewPanelProps {
  courseId: string;
  isEnrolled: boolean;
  isCourseCompleted: boolean;
  resourceLabel?: 'Content' | 'khóa học';
  heading?: string;
}

type SortByType = 'newest' | 'highest' | 'lowest';

const SORT_OPTIONS: Array<{ value: SortByType; label: string }> = [
  { value: 'newest', label: 'Mới nhất' },
  { value: 'highest', label: 'Sao cao nhất' },
  { value: 'lowest', label: 'Sao thấp nhất' },
];

function formatDateTime(value: string) {
  return new Date(value).toLocaleDateString('vi-VN');
}

export function CourseReviewPanel({
  courseId,
  isEnrolled,
  isCourseCompleted,
  resourceLabel = 'khóa học',
  heading = 'Đánh giá từ học viên',
}: CourseReviewPanelProps) {
  const router = useRouter();
  const { isAuthenticated } = useAppSelector((state) => state.auth);
  const [sortBy, setSortBy] = useState<SortByType>('newest');
  const [search, setSearch] = useState('');
  const [ratingFilter, setRatingFilter] = useState<number>(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorStr, setErrorStr] = useState('');
  const [successStr, setSuccessStr] = useState('');
  const [reviews, setReviews] = useState<CourseReviewDto[]>([]);
  const [stats, setStats] = useState<CourseReviewStatsDto>({
    averageRating: 0,
    ratingCount: 0,
    distribution: [
      { rating: 5, count: 0 },
      { rating: 4, count: 0 },
      { rating: 3, count: 0 },
      { rating: 2, count: 0 },
      { rating: 1, count: 0 },
    ],
  });
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [myReview, setMyReview] = useState<MyCourseReviewDto | null>(null);

  const loadReviews = async (nextSortBy: SortByType) => {
    setLoading(true);
    const reviewRes = await getCourseReviewsAction(courseId, {
      page,
      limit: 10,
      sortBy: nextSortBy,
      search,
      rating: ratingFilter || undefined,
    });

    if (!reviewRes.success || !reviewRes.data) {
      setReviews([]);
      setErrorStr(reviewRes.message || 'Không thể tải đánh giá.');
      setLoading(false);
      return;
    }

    setReviews(reviewRes.data.reviews || []);
    setTotalPages(reviewRes.data.pagination.totalPages || 1);
    setPage(reviewRes.data.pagination.page || 1);
    setStats(reviewRes.data.stats);
    setErrorStr('');
    setMyReview(null);

    if (isAuthenticated && isEnrolled) {
      const myReviewRes = await getMyCourseReviewAction(courseId);
      if (myReviewRes.success) {
        const current = myReviewRes.data ?? null;
        setMyReview(current);
        if (current) {
          setRating(current.rating);
          setComment(current.comment || '');
        }
      }
    }

    setLoading(false);
  };

  useEffect(() => {
    return scheduleTask(() => void loadReviews(sortBy));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [courseId, sortBy, isAuthenticated, isEnrolled, search, ratingFilter, page]);

  const handleSubmit = async () => {
    if (!isAuthenticated) {
      router.push('/login');
      return;
    }

    if (!isEnrolled) {
      setErrorStr('Bạn cần ghi danh khóa học trước khi đánh giá');
      return;
    }

    if (!isCourseCompleted) {
      setErrorStr('Chỉ được đánh giá sau khi hoàn thành 100% khóa học');
      return;
    }

    if (myReview) {
      setErrorStr(`Bạn đã gửi đánh giá cho ${resourceLabel} này`);
      return;
    }

    setSubmitting(true);
    setErrorStr('');
    setSuccessStr('');

    const response = await upsertCourseReviewAction(courseId, {
      rating,
      comment,
    });

    setSubmitting(false);

    if (!response.success) {
      if (response.code === 401) {
        setErrorStr('Vui lòng đăng nhập để đánh giá');
        setTimeout(() => router.push('/login'), 1200);
        return;
      }
      if (response.code === 409) {
      setErrorStr(`Bạn đã gửi đánh giá cho ${resourceLabel} này`);
        await loadReviews(sortBy);
        return;
      }
      setErrorStr(response.message || 'Không thể lưu đánh giá');
      return;
    }

    setSuccessStr('Đã lưu đánh giá của bạn');
    await loadReviews(sortBy);
  };

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-bold">{heading}</h2>
        <div className="inline-flex items-center gap-2 rounded-xl border border-white/70 bg-white/70 px-3 py-2 text-sm">
          <Filter className="size-4 text-muted-foreground" />
          <SoftSelect
            aria-label="Sắp xếp đánh giá"
            value={sortBy}
            onValueChange={(value) => setSortBy(value as SortByType)}
            options={SORT_OPTIONS}
            size="sm"
            className="w-auto min-w-32 bg-transparent px-2.5 shadow-none"
          />
          <SoftSelect
            aria-label="Lọc đánh giá theo số sao"
            value={String(ratingFilter)}
            onValueChange={(value) => setRatingFilter(Number(value))}
            options={[
              { value: '0', label: 'Tất cả sao' },
              { value: '5', label: '5 sao' },
              { value: '4', label: '4 sao' },
              { value: '3', label: '3 sao' },
              { value: '2', label: '2 sao' },
              { value: '1', label: '1 sao' },
            ]}
            size="sm"
            className="w-auto min-w-24 bg-transparent px-2.5 shadow-none"
          />
        </div>
      </div>
      <input
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
        placeholder="Tìm trong đánh giá..."
      />

      <div className="grid gap-4 md:grid-cols-[280px,1fr]">
        <div className="rounded-2xl border border-white/70 bg-white/75 p-4 space-y-3">
          <p className="text-sm font-semibold text-muted-foreground">Tổng quan đánh giá</p>
          <div className="flex items-end gap-2">
            <span className="text-4xl font-black text-amber-500">
              {stats.averageRating > 0 ? stats.averageRating.toFixed(1) : '0.0'}
            </span>
            <span className="pb-1 text-sm text-muted-foreground">/5</span>
          </div>
          <p className="text-xs font-medium text-muted-foreground">
            {stats.ratingCount} đánh giá
          </p>

          <div className="space-y-1.5">
            {stats.distribution.map((item) => {
              const percent = stats.ratingCount > 0
                ? Math.round((item.count / stats.ratingCount) * 100)
                : 0;
              return (
                <div key={item.rating} className="flex items-center gap-2 text-xs">
                  <span className="w-8 font-semibold">{item.rating} sao</span>
                  <div className="h-2 flex-1 rounded-full bg-slate-200 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-amber-400"
                      style={{ width: `${percent}%` }}
                    />
                  </div>
                  <span className="w-8 text-right text-muted-foreground">{item.count}</span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="space-y-4">
          {!isEnrolled && (
            <div className="rounded-2xl border border-white/70 bg-white/75 p-4 text-sm text-muted-foreground">
              Đăng ký {resourceLabel} để mở tính năng đánh giá.
            </div>
          )}

          {isEnrolled && !isCourseCompleted && (
            <div className="rounded-2xl border border-white/70 bg-white/75 p-4 text-sm text-muted-foreground">
              Hoàn thành 100% bài học để gửi đánh giá cho {resourceLabel} này.
            </div>
          )}

          {isEnrolled && isCourseCompleted && myReview && (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 space-y-2">
              <p className="text-sm font-bold text-emerald-700">Bạn đã gửi đánh giá</p>
              <div className="flex items-center gap-0.5">
                {[1, 2, 3, 4, 5].map((value) => (
                  <Star
                    key={value}
                    className={`size-4 ${
                      value <= myReview.rating
                        ? 'fill-amber-500 text-amber-500'
                        : 'text-slate-300'
                    }`}
                  />
                ))}
              </div>
              <p className="text-sm text-foreground/90 whitespace-pre-wrap">
                {myReview.comment || 'Bạn không để lại bình luận.'}
              </p>
            </div>
          )}

          {isEnrolled && isCourseCompleted && !myReview && (
            <div className="rounded-2xl border border-white/70 bg-white/75 p-4 space-y-3">
              <div className="flex items-center gap-2">
                <MessageSquare className="size-4 text-primary" />
                <p className="text-sm font-bold">Viết đánh giá của bạn</p>
              </div>

              <div className="flex items-center gap-1">
                {[1, 2, 3, 4, 5].map((value) => (
                  <button
                    key={value}
                    type="button"
                    aria-label={`Đánh giá ${value} sao`}
                    onClick={() => setRating(value)}
                    className="p-1"
                  >
                    <Star
                      className={`size-5 ${
                        value <= rating
                          ? 'fill-amber-500 text-amber-500'
                          : 'text-slate-300'
                      }`}
                    />
                  </button>
                ))}
              </div>

              <textarea
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                maxLength={1000}
                rows={4}
                placeholder="Chia sẻ trải nghiệm học tập của bạn..."
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary/20"
              />

              <div className="flex items-center justify-between gap-3">
                <span className="text-xs text-muted-foreground">{comment.length}/1000</span>
                <Button onClick={handleSubmit} disabled={submitting}>
                  {submitting && <Loader2 className="mr-2 size-4 animate-spin" />}
                  Lưu đánh giá
                </Button>
              </div>
              {errorStr && <p className="text-xs text-red-500 font-semibold">{errorStr}</p>}
              {successStr && <p className="text-xs text-emerald-600 font-semibold">{successStr}</p>}
            </div>
          )}

          <div className="space-y-3">
            {loading ? (
              <div className="rounded-2xl border border-white/70 bg-white/75 p-5 text-sm text-muted-foreground">
                Đang tải đánh giá...
              </div>
            ) : reviews.length === 0 ? (
              <div className="rounded-2xl border border-white/70 bg-white/75 p-5 text-sm text-muted-foreground">
                Chưa có đánh giá nào cho {resourceLabel} này.
              </div>
            ) : (
              reviews.map((review) => (
                <article key={review.id} className="rounded-2xl border border-white/70 bg-white/75 p-4 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-bold">{review.author}</p>
                    <p className="text-xs text-muted-foreground">{formatDateTime(review.updatedAt)}</p>
                  </div>

                  <div className="flex items-center gap-0.5">
                    {[1, 2, 3, 4, 5].map((value) => (
                      <Star
                        key={value}
                        className={`size-4 ${
                          value <= review.rating
                            ? 'fill-amber-500 text-amber-500'
                            : 'text-slate-300'
                        }`}
                      />
                    ))}
                  </div>

                  <p className="text-sm text-foreground/90 whitespace-pre-wrap">
                    {review.comment || 'Người học viên này không để lại bình luận.'}
                  </p>
                </article>
              ))
            )}
          </div>
          <div className="flex items-center justify-end gap-2">
            <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
              Trước
            </Button>
            <span className="text-xs text-muted-foreground">Trang {page}/{totalPages}</span>
            <Button size="sm" variant="outline" disabled={page >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))}>
              Sau
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}

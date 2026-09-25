'use client';

import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import {
  enrollCourseAction,
  getCourseProgressAction,
  getCourseReviewsAction,
  getMyCourseReviewAction,
  upsertCourseReviewAction,
  type CourseReviewDto,
  type CourseReviewStatsDto,
  type MyCourseReviewDto,
} from '@/app/actions/student';
import { createOrderAction, type PaymentInfo } from '@/app/actions/payment';
import { CheckCircle2, Loader2, ShoppingCart, Star, MessageSquare, Filter } from 'lucide-react';
import { useAppSelector } from '@/lib/redux/hooks';
import { scheduleTask } from '@/lib/schedule-task';
import { withReturnIntent } from '@/lib/return-intent';

const PAYMENT_POLL_INTERVAL_MS = 5_000;
const PAYMENT_POLL_TIMEOUT_MS = 2 * 60 * 1_000; // 2 phút

interface EnrollButtonProps {
  courseId: string;
  isEnrolled: boolean;
  isFree?: boolean;
  price?: number;
}

export function EnrollButton({ courseId, isEnrolled, isFree = true, price = 0 }: EnrollButtonProps) {
  const router = useRouter();
  const { isAuthenticated } = useAppSelector((state) => state.auth);
  const [isLoading, setIsLoading] = useState(false);
  const [errorStr, setErrorStr] = useState<string>('');
  const [paymentInfo, setPaymentInfo] = useState<PaymentInfo | null>(null);
  const [enrollmentConfirmed, setEnrollmentConfirmed] = useState(false);
  const [paymentTimedOut, setPaymentTimedOut] = useState(false);

  // Ref để cleanup interval và timeout sau khi unmount hoặc enrollment confirmed
  const pollIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const pollTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const stopPolling = () => {
    if (pollIntervalRef.current) { clearInterval(pollIntervalRef.current); pollIntervalRef.current = null; }
    if (pollTimeoutRef.current) { clearTimeout(pollTimeoutRef.current); pollTimeoutRef.current = null; }
  };

  // Bắt đầu polling khi paymentInfo được set
  useEffect(() => {
    if (!paymentInfo) return;
    if (enrollmentConfirmed) return;

    let pollingActive = true;
    const checkEnrollment = async () => {
      const progressRes = await getCourseProgressAction(courseId);
      if (pollingActive && progressRes.success && progressRes.code === 200 && progressRes.data) {
        stopPolling();
        setEnrollmentConfirmed(true);
      }
    };

    // Poll ngay lần đầu sau 5s, sau đó mỗi 5s
    pollIntervalRef.current = setInterval(() => { void checkEnrollment(); }, PAYMENT_POLL_INTERVAL_MS);

    // Timeout 2 phút — dừng polling, không chuyển trang
    pollTimeoutRef.current = setTimeout(() => {
      pollingActive = false;
      stopPolling();
      setPaymentTimedOut(true);
    }, PAYMENT_POLL_TIMEOUT_MS);

    return () => {
      pollingActive = false;
      stopPolling();
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paymentInfo, courseId]);

  const handleClick = async () => {
    if (isEnrolled || enrollmentConfirmed) {
      router.push(`/learn/${courseId}`);
      return;
    }

    if (!isAuthenticated) {
      router.push(withReturnIntent('/login', `/learn/${courseId}`));
      return;
    }

    setIsLoading(true);
    setErrorStr('');

    if (isFree) {
      // Khoa hoc free: goi thang learning-service enroll.
      const result = await enrollCourseAction(courseId);
      setIsLoading(false);

      if (result.success) {
        router.push(`/learn/${courseId}`);
      } else if (result.code === 401) {
        setErrorStr('Vui lòng đăng nhập để ghi danh!');
        setTimeout(() => router.push(withReturnIntent('/login', `/learn/${courseId}`)), 1500);
      } else {
        setErrorStr(result.message || 'Có lỗi xảy ra');
      }
      return;
    }

    // Khoa hoc tra phi: tao order -> hien QR SePay. Client return khong the
    // xac nhan thanh cong; webhook moi phat enrollment.
    const orderRes = await createOrderAction(courseId);
    setIsLoading(false);

    if (!orderRes.success || !orderRes.data?.paymentInfo) {
      if (orderRes.code === 401) {
        setErrorStr('Vui lòng đăng nhập để mua khóa học');
        setTimeout(() => router.push(withReturnIntent('/login', `/learn/${courseId}`)), 1500);
      } else if (orderRes.code === 409) {
        setErrorStr('Bạn đã mua khóa học này trước đó. Đang chuyển hướng...');
        setTimeout(() => router.push(`/learn/${courseId}`), 1500);
      } else {
        setErrorStr(orderRes.message || 'Không thể tạo đơn hàng');
      }
      return;
    }

    setPaymentTimedOut(false);
    setPaymentInfo(orderRes.data.paymentInfo);
  };

  if (isEnrolled) {
    return (
      <Button onClick={() => router.push(`/learn/${courseId}`)}>Vào học ngay</Button>
    );
  }

  if (enrollmentConfirmed) {
    return (
      <div className="flex flex-col items-end gap-2">
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-bold text-emerald-700">
          <CheckCircle2 className="size-4" /> Đã ghi danh — quyền học đã được kích hoạt
        </div>
        <Button onClick={() => router.push(`/learn/${courseId}`)}>Bắt đầu học ngay</Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-end gap-2">
      <Button onClick={handleClick} disabled={isLoading} className="font-bold px-8 shadow-md">
        {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
        {!isLoading && !isFree && <ShoppingCart className="mr-2 h-4 w-4" />}
        {isFree
          ? 'Đăng ký miễn phí'
          : `Mua khóa học — ${Number(price).toLocaleString('vi-VN')}đ`}
      </Button>
      {paymentInfo && (
        <div className="w-full max-w-xs rounded-xl border border-slate-200 bg-white p-3 text-left text-xs shadow-sm">
          <p className="mb-2 font-semibold">Quét QR để chuyển khoản SePay</p>
          <img src={paymentInfo.qrCodeUrl} alt="SePay payment QR" className="mx-auto h-44 w-44" />
          <p className="mt-2">{paymentInfo.bankName} · {paymentInfo.accountNumber}</p>
          <p>{paymentInfo.accountName}</p>
          <p>Số tiền: {paymentInfo.amount.toLocaleString('vi-VN')}đ</p>
          <p>Nội dung: <span className="font-mono font-semibold">{paymentInfo.paymentCode}</span></p>
          <p className="mt-1 text-slate-500">Trang sẽ tự động cập nhật sau khi thanh toán xác nhận.</p>
          {paymentTimedOut ? (
            <p className="mt-2 text-amber-700">Chưa nhận được xác nhận sau 2 phút. Nếu bạn đã chuyển khoản, hãy kiểm tra lại sau ít phút hoặc liên hệ hỗ trợ.</p>
          ) : (
            <div className="mt-2 flex items-center gap-1.5 text-slate-500">
              <Loader2 className="size-3 animate-spin" /> Đang chờ xác nhận thanh toán...
            </div>
          )}
        </div>
      )}
      {errorStr && <p className="text-xs text-red-500 font-semibold">{errorStr}</p>}
    </div>
  );
}

interface CourseReviewPanelProps {
  courseId: string;
  isEnrolled: boolean;
  isCourseCompleted: boolean;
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
      setErrorStr('Bạn đã gửi đánh giá cho khóa học này');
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
        setErrorStr('Bạn đã gửi đánh giá cho khóa học này');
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
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortByType)}
            className="bg-transparent text-sm font-semibold outline-none"
          >
            {SORT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <select
            value={ratingFilter}
            onChange={(e) => setRatingFilter(Number(e.target.value))}
            className="bg-transparent text-sm font-semibold outline-none"
          >
            <option value={0}>Tất cả sao</option>
            <option value={5}>5 sao</option>
            <option value={4}>4 sao</option>
            <option value={3}>3 sao</option>
            <option value={2}>2 sao</option>
            <option value={1}>1 sao</option>
          </select>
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
              Đăng ký khóa học để mở tính năng đánh giá.
            </div>
          )}

          {isEnrolled && !isCourseCompleted && (
            <div className="rounded-2xl border border-white/70 bg-white/75 p-4 text-sm text-muted-foreground">
              Hoàn thành 100% bài học để gửi đánh giá cho khóa học này.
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
                  Luu đánh giá
                </Button>
              </div>
              {errorStr && <p className="text-xs text-red-500 font-semibold">{errorStr}</p>}
              {successStr && <p className="text-xs text-emerald-600 font-semibold">{successStr}</p>}
            </div>
          )}

          <div className="space-y-3">
            {loading ? (
              <div className="rounded-2xl border border-white/70 bg-white/75 p-5 text-sm text-muted-foreground">
                Dang tai danh gia...
              </div>
            ) : reviews.length === 0 ? (
              <div className="rounded-2xl border border-white/70 bg-white/75 p-5 text-sm text-muted-foreground">
                Chưa có đánh giá nào cho khóa học này.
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

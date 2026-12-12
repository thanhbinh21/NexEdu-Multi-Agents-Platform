'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Loader2, ShoppingCart } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { enrollCourseAction } from '@/app/actions/student';
import { getEnrollmentStatusAction } from '@/app/actions/learning';
import type { OrderDto } from '@/app/actions/payment';
import { useAppSelector } from '@/lib/redux/hooks';
import { safeCreatorActionError } from '@/lib/creator/safe-action-error';
import { normalizeReturnIntent, withNestedReturnIntent, withReturnIntent } from '@/lib/return-intent';
import { CourseCheckoutModal, type ActiveCourseOrder } from '@/components/payment/CourseCheckoutModal';

interface EnrollButtonProps {
  courseId: string;
  courseSlug: string;
  courseTitle: string;
  creatorName?: string;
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

export function EnrollButton({
  courseId,
  courseSlug,
  courseTitle,
  creatorName,
  isEnrolled,
  isAccessRevoked = false,
  pendingOrder = null,
  isOrderHistoryAvailable = true,
  isAccessStatusAvailable = true,
  isFree = true,
  price = 0,
  resourceLabel = 'khóa học',
  returnToAfterLogin,
  resourceVersionReviewRequired = false,
  resourceVersionUnverified = false,
  currentResourceVersionId,
  enrolledResourceVersionId,
  currentVersionNumber,
  primaryLessonId,
}: EnrollButtonProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { isAuthenticated } = useAppSelector((state) => state.auth);
  const [isLoading, setIsLoading] = useState(false);
  const [errorStr, setErrorStr] = useState<string>('');
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [activeOrder, setActiveOrder] = useState<ActiveCourseOrder | null>(() =>
    pendingOrder
      ? {
          orderId: pendingOrder.id,
          status: pendingOrder.status,
          amount: pendingOrder.amount,
          currency: pendingOrder.currency,
          expiresAt: pendingOrder.expiresAt,
          checkoutEnabled: pendingOrder.checkoutEnabled,
          paymentInfo: null,
        }
      : null,
  );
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

    if (!isFree) {
      setErrorStr('');
      setCheckoutOpen(true);
      return;
    }

    setIsLoading(true);
    setErrorStr('');

    const learningTab = resourceLabel === 'Content' ? window.open('about:blank', '_blank') : null;
    if (resourceLabel === 'Content' && !learningTab) {
      setIsLoading(false);
      setErrorStr('Không mở được trang học. Hãy cho phép mở tab mới rồi thử lại.');
      return;
    }
    if (learningTab) learningTab.opener = null;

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
  };

  if (isEnrolled) {
    return resourceLabel === 'Content'
      ? <Button asChild id={`creator-content-learn-${courseId}`} className="w-full"><a href={learnHref} target="_blank" rel="noreferrer">Vào học ngay</a></Button>
      : <Button className="w-full" onClick={() => openLearningContent()}>Vào học ngay</Button>;
  }

  if (isAccessRevoked) {
    return (
      <div className="space-y-2 text-left">
        <p role="status" className="text-sm font-semibold text-rose-700">Quyền học đã bị thu hồi. Ghi danh hoặc thanh toán lại không tự khôi phục quyền truy cập.</p>
        <Button asChild variant="outline" className="w-full"><Link href={withNestedReturnIntent('/support', loginReturnTo)}>Liên hệ hỗ trợ</Link></Button>
      </div>
    );
  }

  if (!isEnrolled && resourceVersionUnverified) {
    return (
      <div className="space-y-2 text-left">
        <p role="status" className="text-sm font-semibold text-amber-800">Chưa xác minh được phiên bản đang công bố. Tải lại thông tin {resourceLabel === 'Content' ? 'Content' : 'khóa học'} trước khi ghi danh.</p>
        <Button type="button" variant="outline" className="w-full" onClick={() => router.refresh()}>Tải lại khóa học</Button>
      </div>
    );
  }

  if (!isEnrolled && resourceVersionReviewRequired && reviewedResourceVersionId !== currentResourceVersionId) {
    return (
      <div className="space-y-2 text-left">
        <p role="status" className="text-sm font-semibold text-amber-800">Gợi ý nối tới phiên bản nội dung khác. Xem lại phiên bản và giá hiện đang công bố trước khi ghi danh.</p>
        <Button type="button" variant="outline" className="w-full" onClick={() => setReviewedResourceVersionId(currentResourceVersionId ?? null)}>
          Tiếp tục với {resourceLabel === 'Content' ? 'Content' : 'Course'}Version {currentVersionNumber ? `v${currentVersionNumber}` : 'hiện hành'}
        </Button>
      </div>
    );
  }

  if (!isAccessStatusAvailable) {
    return (
      <div className="space-y-2 text-left">
        <p role="status" className="text-sm font-semibold text-amber-800">Chưa xác minh được quyền học hiện có. Tải lại trạng thái trước khi ghi danh hoặc thanh toán.</p>
        <Button type="button" variant="outline" className="w-full" onClick={() => router.refresh()}>Kiểm tra lại</Button>
      </div>
    );
  }

  if (isAuthenticated && !isFree && !isOrderHistoryAvailable && !activeOrder) {
    return (
      <div className="space-y-2 text-left">
        <p role="status" className="text-sm font-semibold text-amber-800">Chưa kiểm tra được đơn hàng và quyền học hiện có. Tải lại trạng thái trước khi tạo đơn mới.</p>
        <Button type="button" variant="outline" className="w-full" onClick={() => router.refresh()}>Kiểm tra lại</Button>
      </div>
    );
  }

  const waitingForAccess = activeOrder?.status === 'COMPLETED';
  const paidButtonLabel = activeOrder?.status === 'COMPLETED'
    ? 'Kiểm tra quyền học'
    : activeOrder?.status === 'PENDING'
      ? `Tiếp tục thanh toán — ${Number(activeOrder.amount || price).toLocaleString('vi-VN')}đ`
      : `Mua khóa học — ${Number(price).toLocaleString('vi-VN')}đ`;

  return (
    <div className="flex w-full flex-col items-stretch gap-2">
      <Button onClick={handleClick} disabled={isLoading || waitingForAccess} aria-busy={isLoading || waitingForAccess} className="w-full whitespace-normal px-3 text-center font-bold shadow-md">
        {(isLoading || waitingForAccess) && <Loader2 className="mr-2 size-4 animate-spin" aria-hidden="true" />}
        {!isLoading && !waitingForAccess && !isFree && <ShoppingCart className="mr-2 size-4" aria-hidden="true" />}
        {waitingForAccess ? 'Đã thanh toán. Đang mở quyền học…' : isFree ? `Đăng ký ${resourceLabel} miễn phí` : paidButtonLabel}
      </Button>
      {errorStr && <p className="text-xs font-semibold text-red-500">{errorStr}</p>}

      {!isFree ? (
        <CourseCheckoutModal
          open={checkoutOpen}
          onOpenChange={setCheckoutOpen}
          courseId={courseId}
          courseTitle={courseTitle}
          creatorName={creatorName}
          price={price}
          learnHref={learnHref}
          loginReturnTo={loginReturnTo}
          activeOrder={activeOrder}
          onOrderUpdated={setActiveOrder}
        />
      ) : null}
    </div>
  );
}

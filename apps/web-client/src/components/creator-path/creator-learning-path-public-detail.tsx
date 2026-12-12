'use client';
import { safeCreatorActionError } from '@/lib/creator/safe-action-error';

import Link from 'next/link';
import Image from 'next/image';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, useTransition } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, BookOpen, Clock3, ExternalLink, List, Loader2, LockKeyhole, Network, RefreshCw, Route } from 'lucide-react';
import type { CreatorLearningPathPublicDto, CreatorLearningPathPublicEntryView } from '@lms/types';
import {
  createCreatorPathOrderAction,
  getCreatorPathQuoteAction,
  getOrderAction,
  type CreateOrderResult,
  type OrderStatus,
} from '@/app/actions/payment';
import { getEnrollmentStatusAction, getLearnerCreatorPathManifestAction, registerFreeCreatorPathAction, registerCreatorPathTrialAction } from '@/app/actions/learning';
import { InstructorAvatar } from '@/components/creator-directory/instructor-avatar';
import { Button } from '@/components/ui/button';
import { toast } from '@/components/ui/toast';
import { ConfirmDialog, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { PublicPageHeader, PublicPageShell } from '@/components/shared/public-page';
import type { CreatorPathPurchaseQuoteDto } from '@lms/types';
import { getCreatorPathContentLessonHref, withCreatorPathReturnContext } from '@/lib/creator/creator-path-reader-navigation';
import { getCreatorPathListedPrice } from '@/lib/creator/creator-path-pricing';
import { resolveCreatorPathAssetUrl } from '@/lib/creator/creator-path-asset-url';
import { withNestedReturnIntent, withReturnIntent } from '@/lib/return-intent';
import { cn } from '@/lib/utils';
import { extractCreatorPathDescriptionPoints } from '@/lib/creator/creator-path-description';

const subscribeToHydration = () => () => {};
const clientHydrationSnapshot = () => true;
const serverHydrationSnapshot = () => false;
const DEFAULT_PATH_COVER = '/illustrations/creator-workflow.png';
import { useAppSelector } from '@/lib/redux/hooks';

export function scheduleTransferExpiry(expiresAt: string, onExpire: () => void): () => void {
  const deadline = Date.parse(expiresAt);
  if (!Number.isFinite(deadline)) return () => {};
  const timer = setTimeout(onExpire, Math.max(0, deadline - Date.now()));
  return () => clearTimeout(timer);
}

export function shouldCloseCreatorPathCheckout(status: OrderStatus): boolean {
  return status === 'EXPIRED' || status === 'COMPLETED';
}

export function shouldIgnoreCreatorPathOrderPoll(status: OrderStatus, locallyExpired: boolean): boolean {
  return locallyExpired && status !== 'COMPLETED' && status !== 'EXPIRED';
}

function TransferCountdown({ expiresAt, orderId, onExpire }: {
  expiresAt: string;
  orderId: string;
  onExpire: (orderId: string) => void;
}) {
  const deadline = Date.parse(expiresAt);
  const [now, setNow] = useState(() => Date.now());
  const seconds = Math.max(0, Math.ceil((deadline - now) / 1_000));
  const expired = seconds === 0;

  useEffect(() => scheduleTransferExpiry(expiresAt, () => onExpire(orderId)), [expiresAt, orderId, onExpire]);

  useEffect(() => {
    if (!Number.isFinite(deadline) || expired) return;
    const interval = window.setInterval(() => setNow(Date.now()), 1_000);
    return () => window.clearInterval(interval);
  }, [deadline, expired]);

  if (!Number.isFinite(deadline)) return null;
  const time = `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
  return (
    <p role="timer" className="flex flex-wrap items-center gap-2 rounded-lg border bg-muted/30 px-3 py-2 text-sm">
      <Clock3 className="size-4" aria-hidden="true" />
      {expired ? 'Đã hết thời gian chuyển khoản.' : <>Thời gian chuyển khoản còn lại <strong className="tabular-nums">{time}</strong></>}
    </p>
  );
}

function formatPrice(price: number | null, access: string): string {
  if (access === 'FREE') return 'Học thử miễn phí';
  if (access === 'PAID') return 'Trong lộ trình';
  if (access === 'EXTERNAL') return 'Tài liệu ngoài miễn phí';
  return 'Quyền truy cập được kiểm tra tại Course';
}

function readManifestContentVersions(value: unknown): Record<string, string | null> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return {};
  const record = value as Record<string, unknown>;
  const manifest = typeof record.manifest === 'object' && record.manifest !== null && !Array.isArray(record.manifest)
    ? record.manifest as Record<string, unknown>
    : record;
  if (!Array.isArray(manifest.entries)) return {};
  const entitled = Array.isArray(record.entitledContentIds) ? new Set(record.entitledContentIds) : null;
  return Object.fromEntries(manifest.entries.flatMap((entry) => {
    if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) return [];
    const item = entry as Record<string, unknown>;
    if (typeof item.contentId !== 'string' || !item.contentId) return [];
    if (entitled && !entitled.has(item.contentId)) return [];
    const versionId = typeof item.learnedCourseVersionId === 'string'
      ? item.learnedCourseVersionId
      : typeof item.requestedCourseVersionId === 'string' ? item.requestedCourseVersionId : null;
    return [[item.contentId, versionId]];
  }));
}

type LearnerPathProgress = {
  pathRevision: number;
  learningMode: 'FREE' | 'SEQUENTIAL';
  contentOrder: string[];
  completedContentIds: string[];
  unlockedContentIds: string[];
};

function readLearnerPathProgress(value: unknown): LearnerPathProgress | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  if (!Number.isSafeInteger(record.pathRevision)
    || (record.learningMode !== 'FREE' && record.learningMode !== 'SEQUENTIAL')
    || !Array.isArray(record.contentOrder)
    || !record.contentOrder.every((id) => typeof id === 'string')
    || !Array.isArray(record.completedContentIds)
    || !record.completedContentIds.every((id) => typeof id === 'string')
    || !Array.isArray(record.unlockedContentIds)
    || !record.unlockedContentIds.every((id) => typeof id === 'string')) return null;
  return {
    pathRevision: record.pathRevision as number,
    learningMode: record.learningMode,
    contentOrder: record.contentOrder,
    completedContentIds: record.completedContentIds,
    unlockedContentIds: record.unlockedContentIds,
  };
}

export type PathAccessSnapshot = {
  learnerId: string | null;
  status: 'ready' | 'waiting' | 'failed';
  manifest: unknown;
};

export function CreatorLearningPathPublicDetail({ slug, path, pathError, initialAccess }: {
  slug: string;
  path: CreatorLearningPathPublicDto | null;
  pathError: string | null;
  initialAccess: PathAccessSnapshot;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const returnPath = `${pathname}${searchParams.toString() ? `?${searchParams.toString()}` : ''}`;
  const loginHref = withReturnIntent('/login', returnPath);
  const clientLearnerId = useAppSelector((state) => state.auth.user?.id);
  const authLoading = useAppSelector((state) => state.auth.isLoading);
  const hydrated = useSyncExternalStore(subscribeToHydration, clientHydrationSnapshot, serverHydrationSnapshot);
  const restoringSession = hydrated ? authLoading : initialAccess.status === 'waiting';
  const learnerId = hydrated ? clientLearnerId ?? (restoringSession ? initialAccess.learnerId : null) : initialAccess.learnerId;
  const coverSource = resolveCreatorPathAssetUrl(path?.thumbnailUrl) || DEFAULT_PATH_COVER;
  const [failedCoverSource, setFailedCoverSource] = useState<string | null>(null);
  const coverImage = failedCoverSource === coverSource ? DEFAULT_PATH_COVER : coverSource;
  const [sectionsView, setSectionsView] = useState(false);
  const [refreshing, startRefresh] = useTransition();
  const [quote, setQuote] = useState<CreatorPathPurchaseQuoteDto | null>(null);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const checkoutPending = useRef(false);
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [checkoutRequiresLogin, setCheckoutRequiresLogin] = useState(false);
  const [registered, setRegistered] = useState(false);
  const [activeOrder, setActiveOrder] = useState<CreateOrderResult | null>(null);
  const activeOrderIdRef = useRef<string | null>(null);
  const locallyExpiredOrderIdRef = useRef<string | null>(null);
  const completedOrderIdRef = useRef<string | null>(null);
  const completingOrderIdRef = useRef<string | null>(null);
  const paidOrderIdRef = useRef<string | null>(null);
  const checkoutScopeRef = useRef(0);
  useEffect(() => {
    checkoutScopeRef.current += 1;
    return () => { checkoutScopeRef.current += 1; };
  }, [learnerId, path?.id]);
  const [orderStatus, setOrderStatus] = useState<OrderStatus | null>(null);
  const [orderStatusUnavailable, setOrderStatusUnavailable] = useState(false);
  const [checkoutAccessReady, setCheckoutAccessReady] = useState(false);
  const [accessUpdate, setAccessUpdate] = useState<PathAccessSnapshot | null>(null);
  const [openingContentId, setOpeningContentId] = useState<string | null>(null);
  const [freeContentError, setFreeContentError] = useState<string | null>(null);
  const [freeContentEnrollmentTarget, setFreeContentEnrollmentTarget] = useState<CreatorLearningPathPublicEntryView | null>(null);
  const [freePathEnrollmentConfirmationOpen, setFreePathEnrollmentConfirmationOpen] = useState(false);
  const access = accessUpdate && accessUpdate.learnerId === learnerId
    ? accessUpdate
    : initialAccess.learnerId === learnerId ? initialAccess : null;
  const paidAccessPending = orderStatus === 'COMPLETED' && !checkoutAccessReady;
  const accessChecking = restoringSession || paidAccessPending || refreshing || ((access?.status === 'waiting' || !access) && Boolean(learnerId || restoringSession));
  const accessUnavailable = !accessChecking && access?.status === 'failed';
  const canPurchase = !accessChecking && !accessUnavailable;
  const enrolledContentVersions = readManifestContentVersions(access?.manifest);
  const enrollmentProgress = readLearnerPathProgress(access?.manifest);
  const enrolledContentIds = Object.keys(enrolledContentVersions);
  const listedPrice = path ? getCreatorPathListedPrice(path) : null;
  const learningOutcomes = path?.learningOutcomes?.filter((outcome) => outcome.trim().length > 0) ?? [];
  const isPaidPath = listedPrice !== null && listedPrice > 0;
  const descriptionPoints = path ? extractCreatorPathDescriptionPoints(path.description) : [];
  const hasLearningDetails = Boolean(learningOutcomes.length || path?.goal.trim());
  const freeContent = path?.schemaVersion === 2
    ? path.stages.flatMap((stage) => stage.entries)
      .find((entry) => entry.kind === 'CONTENT' && entry.availability === 'AVAILABLE' && entry.contentId === path.trialContentId && entry.href)
    : undefined;
  const pathContentIds = path?.schemaVersion === 2
    ? path.stages.flatMap((stage) => stage.entries)
      .flatMap((entry) => entry.kind === 'CONTENT' && entry.contentId ? [entry.contentId] : [])
    : [];
  const registeredPathContentIds = enrollmentProgress?.contentOrder ?? pathContentIds;
  const hasFullPathAccess = Boolean(access?.manifest) && registeredPathContentIds.length > 0
    && registeredPathContentIds.every((contentId) => enrolledContentIds.includes(contentId));
  const completedContentIds = new Set(enrollmentProgress?.completedContentIds ?? []);
  const pathContentEntries = path?.schemaVersion === 2 ? path.stages.flatMap((stage) => stage.entries) : [];
  const firstEnrolledContent = path?.schemaVersion === 2
    ? pathContentEntries.find((entry) => entry.kind === 'CONTENT'
        && entry.contentId
        && enrolledContentIds.includes(entry.contentId)
        && !completedContentIds.has(entry.contentId)
        && entry.availability === 'AVAILABLE'
        && entry.courseVersionId)
      ?? (hasFullPathAccess ? pathContentEntries.find((entry) => entry.kind === 'CONTENT'
        && entry.contentId
        && enrolledContentIds.includes(entry.contentId)
        && entry.availability === 'AVAILABLE'
        && entry.courseVersionId) : undefined)
    : undefined;
  const firstEnrolledContentHref = firstEnrolledContent
    ? getCreatorPathContentLessonHref(
        firstEnrolledContent,
        firstEnrolledContent.contentId ? enrolledContentVersions[firstEnrolledContent.contentId] : null,
      )
    : null;
  const learningHref = path && firstEnrolledContent && firstEnrolledContentHref
    ? withCreatorPathReturnContext(firstEnrolledContentHref, {
        slug: path.slug,
        view: sectionsView ? 'sections' : 'graph',
        entryId: firstEnrolledContent.id,
        ...(enrollmentProgress ? { pathId: path.id, pathRevision: enrollmentProgress.pathRevision } : {}),
      })
    : null;
  const contextForEntry = (entryId: string, view: 'graph' | 'sections') => ({
    slug: path?.slug ?? slug,
    view,
    entryId,
    ...(path && enrollmentProgress ? { pathId: path.id, pathRevision: enrollmentProgress.pathRevision } : {}),
  });
  const hrefForEntry = (entry: CreatorLearningPathPublicDto['stages'][number]['entries'][number], view: 'graph' | 'sections') => {
    const learnedVersionId = entry.kind === 'CONTENT' && entry.contentId
      ? enrolledContentVersions[entry.contentId]
      : null;
    const readerHref = learnedVersionId ? getCreatorPathContentLessonHref(entry, learnedVersionId) : null;
    const destination = readerHref ?? entry.href;
    if (!destination) return '#';
    const context = contextForEntry(entry.id, view);
    return withCreatorPathReturnContext(destination, {
      ...context,
      ...(entry.kind !== 'CONTENT' ? { pathId: undefined, pathRevision: undefined } : {}),
    });
  };
  const isSequentiallyLocked = (entry: { kind: string; contentId?: string }) => Boolean(
    enrollmentProgress?.learningMode === 'SEQUENTIAL'
    && entry.kind === 'CONTENT'
    && entry.contentId
    && (!enrollmentProgress.contentOrder.includes(entry.contentId)
      || !enrollmentProgress.unlockedContentIds.includes(entry.contentId)),
  );
  const purchaseLabel = learningHref
    ? 'Vào học'
    : listedPrice === 0
    ? 'Ghi danh miễn phí'
    : listedPrice === null
      ? 'Kiểm tra giá lộ trình'
      : 'Mua lộ trình';
  const publicContentCount = path
    ? path.schemaVersion === 2
      ? new Set(path.stages.flatMap((stage) => stage.entries.flatMap((entry) => (
        entry.kind === 'CONTENT' && entry.contentId ? [entry.contentId] : []
      )))).size
      : path.stages.reduce((total, stage) => total + stage.entries.length, 0)
    : 0;

  useEffect(() => {
    const syncViewFromUrl = () => setSectionsView(new URLSearchParams(window.location.search).get('view') === 'sections');
    syncViewFromUrl();
    window.addEventListener('popstate', syncViewFromUrl);
    return () => window.removeEventListener('popstate', syncViewFromUrl);
  }, []);

  function updateView(view: 'graph' | 'sections') {
    const url = new URL(window.location.href);
    if (view === 'graph') url.searchParams.delete('view');
    else url.searchParams.set('view', view);
    window.history.pushState(null, '', `${url.pathname}${url.search}${url.hash}`);
    setSectionsView(view === 'sections');
  }

  function refreshPage() {
    setAccessUpdate(null);
    startRefresh(() => router.refresh());
  }

  async function prepareCheckout() {
    if (!path || path.schemaVersion !== 2 || !canPurchase) return;
    setCheckoutOpen(true);
    if (checkoutPending.current) return;
    if (activeOrder && (orderStatus === 'PENDING' || orderStatus === 'COMPLETED')) return;
    checkoutPending.current = true;
    setCheckoutLoading(true);
    setCheckoutError(null);
    setCheckoutRequiresLogin(false);
    setQuote(null);
    setRegistered(false);
    activeOrderIdRef.current = null;
    setActiveOrder(null);
    setOrderStatus(null);
    setCheckoutAccessReady(false);
    try {
      if (listedPrice === 0) {
        const registration = await registerFreeCreatorPathAction(path.id, globalThis.crypto.randomUUID());
        if (!registration.success || !registration.data) {
          const requiresLogin = registration.code === 401;
          setCheckoutRequiresLogin(requiresLogin);
          setCheckoutError(requiresLogin ? null : safeCreatorActionError(registration.code, 'Không thể ghi danh lộ trình miễn phí.'));
          return;
        }
        setAccessUpdate({ learnerId, status: 'ready', manifest: registration.data });
        setRegistered(true);
        setCheckoutAccessReady(true);
        return;
      }
      const result = await getCreatorPathQuoteAction(path.id);
      if (!result.success || !result.data) {
        const requiresLogin = result.code === 401;
        setCheckoutRequiresLogin(requiresLogin);
        setCheckoutError(requiresLogin ? null : safeCreatorActionError(result.code, 'Không thể kiểm tra giá lộ trình.'));
        return;
      }
      if (result.data.requiresRegistration) {
        const registration = await registerFreeCreatorPathAction(path.id, globalThis.crypto.randomUUID());
        if (!registration.success) {
          const requiresLogin = registration.code === 401;
          setCheckoutRequiresLogin(requiresLogin);
          setCheckoutError(requiresLogin ? null : safeCreatorActionError(registration.code, 'Không thể ghi danh lộ trình miễn phí.'));
          return;
        }
        setAccessUpdate({ learnerId, status: 'ready', manifest: registration.data });
        setRegistered(true);
        setCheckoutAccessReady(true);
        return;
      }
      setQuote(result.data);
      await createOrder(result.data);
    } catch {
      setCheckoutError('Không thể kết nối để kiểm tra giá lộ trình.');
    } finally {
      checkoutPending.current = false;
      setCheckoutLoading(false);
    }
  }

  function requestPathCheckout() {
    if (listedPrice === 0 && !hasFullPathAccess) {
      setFreePathEnrollmentConfirmationOpen(true);
      return;
    }
    void prepareCheckout();
  }

  function confirmFreePathEnrollment() {
    if (!freePathEnrollmentConfirmationOpen) return false;
    void prepareCheckout();
  }

  async function openFreeContentInReader(entry: CreatorLearningPathPublicEntryView) {
    if (!path || !canPurchase || entry.kind !== 'CONTENT' || entry.access !== 'FREE' || !entry.contentId || !entry.courseVersionId) return;

    const readerTab = window.open('about:blank', '_blank');
    if (!readerTab) {
      setFreeContentError('Không mở được trang học. Hãy cho phép mở tab mới rồi thử lại.');
      return;
    }
    readerTab.opener = null;
    setOpeningContentId(entry.id);
    setFreeContentError(null);

    const closeWithError = (message: string) => {
      readerTab.close();
      setFreeContentError(message);
    };

    try {
      if (!learnerId) {
        readerTab.location.replace(loginHref);
        return;
      }

      let courseVersionId = enrolledContentVersions[entry.contentId] ?? null;
      let registeredPathId: string | undefined;
      let registeredPathRevision: number | undefined;

      if (!courseVersionId) {
        const currentManifest = await getLearnerCreatorPathManifestAction(path.id, undefined, learnerId);
        if (currentManifest.success && currentManifest.data) {
          const versions = readManifestContentVersions(currentManifest.data);
          courseVersionId = versions[entry.contentId] ?? null;
          if (courseVersionId) {
            setAccessUpdate({ learnerId, status: 'ready', manifest: currentManifest.data });
            registeredPathId = path.id;
            registeredPathRevision = currentManifest.data.pathRevision;
          }
        }
      } else if (enrollmentProgress) {
        registeredPathId = path.id;
        registeredPathRevision = enrollmentProgress.pathRevision;
      }

      if (!courseVersionId && isPaidPath) {
        const enrollment = await registerCreatorPathTrialAction(path.id, globalThis.crypto.randomUUID());
        if (!enrollment.success) {
          if (enrollment.code === 401) {
            readerTab.location.replace(loginHref);
            return;
          }
          closeWithError(safeCreatorActionError(enrollment.code, 'Không thể mở bài học miễn phí. Hãy thử lại từ lộ trình.'));
          return;
        }
        const status = await getEnrollmentStatusAction(entry.contentId);
        if (!status.success || !status.data?.enrolled || !status.data.courseVersionId) {
          closeWithError('Chưa thể xác nhận quyền học bài miễn phí. Hãy thử lại từ lộ trình.');
          return;
        }
        courseVersionId = status.data.courseVersionId;
      }

      if (!courseVersionId) {
        const registration = await registerFreeCreatorPathAction(path.id, globalThis.crypto.randomUUID());
        if (registration.success && registration.data) {
          const versions = readManifestContentVersions(registration.data);
          const progress = readLearnerPathProgress(registration.data);
          courseVersionId = versions[entry.contentId] ?? null;
          if (!courseVersionId || !progress) {
            closeWithError('Không tìm thấy phiên bản Content trong lộ trình đã ghi danh. Hãy tải lại lộ trình rồi thử lại.');
            return;
          }
          setAccessUpdate({ learnerId, status: 'ready', manifest: registration.data });
          registeredPathId = path.id;
          registeredPathRevision = progress.pathRevision;
        } else if (registration.code === 402) {
          closeWithError('Lộ trình có nội dung trả phí chưa được mở khóa. Hãy hoàn tất thanh toán lộ trình để tiếp tục học.');
          return;
        } else {
          if (registration.code === 401) {
            readerTab.location.replace(loginHref);
            return;
          }
          closeWithError(safeCreatorActionError(registration.code, 'Không thể mở Content miễn phí. Hãy thử lại từ lộ trình.'));
          return;
        }
      }

      const readerHref = getCreatorPathContentLessonHref(entry, courseVersionId);
      if (!readerHref) {
        closeWithError('Chưa thể mở bài học này. Hãy tải lại lộ trình rồi thử lại.');
        return;
      }

      const readerUrl = new URL(readerHref, window.location.origin);
      const isPathRegistration = Boolean(registeredPathId && registeredPathRevision !== undefined);
      if (!isPathRegistration) readerUrl.searchParams.set('creatorPathPreview', '1');
      const destination = withCreatorPathReturnContext(`${readerUrl.pathname}${readerUrl.search}`, {
        ...contextForEntry(entry.id, sectionsView ? 'sections' : 'graph'),
        pathId: registeredPathId,
        pathRevision: registeredPathRevision,
      });
      readerTab.location.replace(destination);
    } catch {
      closeWithError('Không thể mở Content lúc này. Hãy thử lại từ lộ trình.');
    } finally {
      setOpeningContentId(null);
    }
  }

  function requestFreeContentInReader(entry: CreatorLearningPathPublicEntryView) {
    if (!isPaidPath && entry.contentId && !enrolledContentVersions[entry.contentId]) {
      setFreeContentEnrollmentTarget(entry);
      return;
    }
    void openFreeContentInReader(entry);
  }

  async function confirmFreeContentEnrollment() {
    if (!freeContentEnrollmentTarget) return false;
    await openFreeContentInReader(freeContentEnrollmentTarget);
  }

  async function createOrder(currentQuote = quote) {
    if (!path || !currentQuote?.quoteId) return;
    setCheckoutLoading(true);
    setCheckoutError(null);
    setCheckoutRequiresLogin(false);
    try {
      const result = await createCreatorPathOrderAction(path.id, currentQuote.quoteId);
      if (!result.success || !result.data) {
        const maybeQuote = (result.data as unknown as { quote?: CreatorPathPurchaseQuoteDto } | null)?.quote;
        if (maybeQuote) setQuote(maybeQuote);
        const requiresLogin = result.code === 401;
        setCheckoutRequiresLogin(requiresLogin);
        setCheckoutError(requiresLogin ? null : safeCreatorActionError(result.code, 'Không thể tạo đơn lộ trình. Hãy lấy báo giá mới.'));
        return;
      }
      activeOrderIdRef.current = result.data.orderId;
      locallyExpiredOrderIdRef.current = null;
      completedOrderIdRef.current = null;
      completingOrderIdRef.current = null;
      paidOrderIdRef.current = null;
      setActiveOrder(result.data);
      setOrderStatus('PENDING');
      setOrderStatusUnavailable(false);
    } catch {
      setCheckoutError('Không thể tạo đơn lộ trình.');
    } finally {
      setCheckoutLoading(false);
    }
  }

  const completePaidOrder = useCallback(async (orderId: string) => {
    if (!path || !learnerId || completedOrderIdRef.current === orderId || completingOrderIdRef.current === orderId) return;
    const scope = checkoutScopeRef.current;
    completingOrderIdRef.current = orderId;
    try {
      const manifest = await getLearnerCreatorPathManifestAction(path.id, undefined, learnerId);
      if (scope !== checkoutScopeRef.current || activeOrderIdRef.current !== orderId || !manifest.success || manifest.data?.sourceOrderId !== orderId) return;
      completedOrderIdRef.current = orderId;
      setAccessUpdate({ learnerId, status: 'ready', manifest: manifest.data });
      if (activeOrderIdRef.current === orderId) {
        activeOrderIdRef.current = null;
        setCheckoutAccessReady(true);
        setActiveOrder(null);
        setQuote(null);
      }
      setCheckoutOpen(false);
      toast('success', 'Thanh toán thành công');
    } finally {
      if (completingOrderIdRef.current === orderId) completingOrderIdRef.current = null;
    }
  }, [learnerId, path]);

  const handleTransferExpiry = useCallback((orderId: string) => {
    if (activeOrderIdRef.current !== orderId || paidOrderIdRef.current === orderId || locallyExpiredOrderIdRef.current === orderId) return;
    locallyExpiredOrderIdRef.current = orderId;
    setOrderStatus('EXPIRED');
    setCheckoutOpen(false);
    const scope = checkoutScopeRef.current;
    void (async () => {
      try {
        const result = await getOrderAction(orderId);
        if (scope === checkoutScopeRef.current && activeOrderIdRef.current === orderId && result.success && result.data?.status === 'COMPLETED') {
          paidOrderIdRef.current = orderId;
          locallyExpiredOrderIdRef.current = null;
          setOrderStatus('COMPLETED');
          await completePaidOrder(orderId);
        }
      } catch {
        // The checkout closes at its deadline even if the final status read is unavailable.
      }
    })();
  }, [completePaidOrder, setCheckoutOpen]);

  useEffect(() => {
    if (!activeOrder?.orderId || !path || checkoutAccessReady) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    const refresh = async () => {
      if (!active || locallyExpiredOrderIdRef.current === activeOrder.orderId) return;
      try {
        const order = await getOrderAction(activeOrder.orderId);
        if (!active) return;
        if (!order.success || !order.data) {
          setOrderStatusUnavailable(true);
          return;
        }
        if (shouldCloseCreatorPathCheckout(order.data.status)) setCheckoutOpen(false);
        if (order.data.status === 'EXPIRED') {
          locallyExpiredOrderIdRef.current = activeOrder.orderId;
          setOrderStatus(order.data.status);
          setCheckoutOpen(false);
          return;
        }
        if (shouldIgnoreCreatorPathOrderPoll(order.data.status, locallyExpiredOrderIdRef.current === activeOrder.orderId)) return;
        setOrderStatusUnavailable(false);
        setOrderStatus(order.data.status);
        if (order.data.status === 'COMPLETED' && learnerId) {
          paidOrderIdRef.current = activeOrder.orderId;
          locallyExpiredOrderIdRef.current = null;
          await completePaidOrder(activeOrder.orderId);
        }
      } catch {
        if (active) setOrderStatusUnavailable(true);
      } finally {
        if (active && locallyExpiredOrderIdRef.current !== activeOrder.orderId) timer = setTimeout(() => { void refresh(); }, 4_000);
      }
    };
    void refresh();
    return () => { active = false; clearTimeout(timer); };
  }, [activeOrder?.orderId, path, learnerId, checkoutAccessReady, completePaidOrder, orderStatus]);

  useEffect(() => {
    if (!path || path.schemaVersion !== 2 || !clientLearnerId
      || (initialAccess.status !== 'waiting' && initialAccess.learnerId === clientLearnerId)) return;
    let active = true;
    void getLearnerCreatorPathManifestAction(path.id, undefined, clientLearnerId).then((result) => {
      if (active) setAccessUpdate({
        learnerId: clientLearnerId,
        status: result.success || result.code === 404 ? 'ready' : 'failed',
        manifest: result.success ? result.data : null,
      });
    }).catch(() => {
      if (active) setAccessUpdate({ learnerId: clientLearnerId, status: 'failed', manifest: null });
    });
    return () => { active = false; };
  }, [path, clientLearnerId, initialAccess.learnerId, initialAccess.status]);

  useEffect(() => {
    const entryId = searchParams.get('entry');
    if (!path || !entryId || !/^[A-Za-z0-9._~-]{1,160}$/.test(entryId)) return;
    const frame = window.requestAnimationFrame(() => {
      document.getElementById(`creator-path-entry-${entryId}`)?.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [path, searchParams]);

  return (
    <PublicPageShell publicPresentation="discovery" className={path?.schemaVersion === 2 ? '[&_footer]:pb-28 md:[&_footer]:pb-12' : undefined} mainClassName={cn('py-6 md:py-8', path?.schemaVersion === 2 && 'z-20 pb-28 md:pb-8')}>
      <div className="space-y-6">
        {!path ? (
          <div role="alert" className="space-y-3 rounded-xl border border-destructive/30 bg-white/65 p-6"><Button asChild variant="ghost" size="sm"><Link href="/creator-paths"><ArrowLeft className="mr-2 size-4" aria-hidden="true" />Lộ trình Creator</Link></Button><h1 className="text-xl font-semibold">Chưa tải được lộ trình</h1><p className="text-sm text-muted-foreground">{pathError || 'Lộ trình này không còn công khai.'}</p><div className="flex flex-wrap gap-2"><Button variant="outline" disabled={refreshing} onClick={refreshPage}><RefreshCw className="mr-2 size-4" aria-hidden="true" />{refreshing ? 'Đang tải lại…' : 'Thử lại'}</Button><Button asChild variant="ghost"><Link href="/creator-paths">Quay lại Lộ trình Creator</Link></Button></div></div>
        ) : <>
          <section aria-label="Giới thiệu và đăng ký lộ trình" className="overflow-hidden rounded-2xl border border-primary/10 bg-white/90 shadow-sm">
            <div className="relative isolate min-h-72 overflow-hidden p-5 sm:p-8">
              <div className="pointer-events-none absolute inset-y-0 right-0 -z-10 w-full sm:w-1/2" aria-hidden="true">
                <Image
                  src={coverImage}
                  alt=""
                  fill
                  unoptimized
                  sizes="(min-width: 640px) 50vw, 100vw"
                  fetchPriority="high"
                  loading="eager"
                  onError={() => setFailedCoverSource(coverSource)}
                  className={cn("opacity-15 sm:opacity-80", coverImage === DEFAULT_PATH_COVER ? "object-contain object-right" : "object-cover object-center")}
                />
                <div className="absolute inset-0 bg-gradient-to-r from-white via-white/80 to-white/20 sm:via-white/30 sm:to-white/10" />
              </div>
              <Button asChild variant="ghost" size="sm" className="-ml-3"><Link href="/creator-paths"><ArrowLeft className="mr-2 size-4" aria-hidden="true" />Lộ trình Creator</Link></Button>
              <div className="min-w-0 sm:max-w-[70%] lg:max-w-[64%]">
                <PublicPageHeader
                  eyebrow={path.schemaVersion === 2 ? undefined : 'Lộ trình Creator lịch sử'}
                  title={<span className="break-words">{path.title}</span>}
                  className="pb-4 pt-5 [overflow-wrap:anywhere] [&_h1]:text-3xl [&_h1]:font-semibold sm:[&_h1]:text-4xl [&_p]:font-normal"
                />
                {path.description.trim() && <div aria-labelledby="path-overview-heading" className="pb-3">
                  <h2 id="path-overview-heading" className="mb-3 text-base font-semibold">Tổng quan lộ trình</h2>
                  <ul className="list-disc space-y-2 pl-5 text-sm leading-7 text-muted-foreground">
                    {descriptionPoints.map((point, index) => <li key={index} className="break-words">{point}</li>)}
                  </ul>
                  {descriptionPoints.join(' ').trim() !== path.description.trim() && <div className="mt-5 border-t border-border/60 pt-4">
                    <h3 className="text-sm font-medium">Mô tả đầy đủ</h3>
                    <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-7 text-muted-foreground">{path.description}</p>
                  </div>}
                </div>}
              </div>
            </div>
          {path.schemaVersion === 2 && <div aria-labelledby="path-purchase-title" className="relative border-t border-border/70 bg-white/90 p-5 sm:px-8 sm:py-6">
              {accessChecking ? (
                <h2 id="path-purchase-title" role="status" className="flex items-center gap-2 font-medium text-muted-foreground"><Loader2 className="size-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />{paidAccessPending ? 'Đã thanh toán. Đang mở quyền học…' : 'Đang kiểm tra quyền học…'}</h2>
              ) : accessUnavailable ? (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 id="path-purchase-title" className="text-lg font-semibold">Chưa kiểm tra được quyền học</h2>
                    <p className="text-sm text-muted-foreground">Hãy thử lại để xác nhận quyền học lộ trình.</p>
                  </div>
                  <Button variant="outline" onClick={refreshPage}>Thử lại</Button>
                </div>
              ) : <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_auto_auto] lg:items-center">
                <div className="min-w-0">
                  <h2 id="path-purchase-title" className="text-lg font-semibold">{hasFullPathAccess ? 'Bạn đã có quyền học lộ trình' : learningHref ? 'Bạn đã có Content được mở khóa' : 'Cam kết khi tham gia lộ trình'}</h2>
                  <ul aria-label="Cam kết học tập" className="mt-3 max-w-2xl list-disc space-y-2 pl-5 text-sm leading-6 text-muted-foreground">
                    <li>Truy cập đầy đủ các nội dung trong lộ trình đã đăng ký.</li>
                    <li>Lưu tiến độ để tiếp tục học khi quay lại.</li>
                    <li>Nhận các cập nhật nội dung được Creator xuất bản cho lộ trình.</li>
                  </ul>
                </div>
                <div className="shrink-0 sm:text-right">
                  <p className="text-xs font-medium text-muted-foreground">{hasFullPathAccess ? 'Trạng thái' : 'Giá trọn lộ trình'}</p>
                  <p className="text-3xl font-semibold tabular-nums">{hasFullPathAccess ? 'Đã mở khóa' : listedPrice === null ? 'Đang cập nhật' : listedPrice === 0 ? 'Miễn phí' : `${listedPrice.toLocaleString('vi-VN')}đ`}</p>
                  {listedPrice === null && <p className="mt-1 text-xs text-muted-foreground">Giá thanh toán sẽ được máy chủ kiểm tra trước khi tạo đơn.</p>}
                </div>
                <div className="flex w-full shrink-0 flex-col gap-2 sm:w-auto">
                  {learningHref && <Button asChild className="min-h-11 w-full sm:w-auto"><Link href={learningHref} target="_blank" rel="noreferrer"><BookOpen className="mr-2 size-4" aria-hidden="true" />{completedContentIds.size > 0 ? 'Tiếp tục học' : 'Vào học'}</Link></Button>}
                  {!hasFullPathAccess && <Button loading={checkoutLoading} disabled={!hydrated || !canPurchase} aria-busy={checkoutLoading} variant={learningHref ? 'outline' : 'default'} className="min-h-11 w-full sm:w-auto" onClick={requestPathCheckout}>{learningHref ? 'Ghi danh trọn lộ trình' : purchaseLabel}</Button>}
          {canPurchase && !registered && !access?.manifest && !hasFullPathAccess && freeContent?.href && !enrolledContentIds.includes(freeContent.contentId ?? '') && <Button
                type="button"
                variant="outline"
                disabled={!hydrated || openingContentId === freeContent.id}
                className="min-h-11 w-full sm:w-auto"
                onClick={() => { requestFreeContentInReader(freeContent); }}
              >
                {openingContentId === freeContent.id ? 'Đang mở bài học…' : 'Học thử miễn phí'} <ExternalLink className="size-4" aria-hidden="true" />
              </Button>}

                </div>
              </div>}
            </div>}
            {freeContentError && <p role="alert" className="border-t border-destructive/20 bg-destructive/5 px-5 py-3 text-sm text-destructive sm:px-8">{freeContentError}</p>}
          </section>
          <section aria-labelledby="path-details-title" className="rounded-2xl border border-primary/10 bg-white/85 p-5 shadow-sm sm:p-8">
            <h2 id="path-details-title" className="text-xl font-semibold">Thông tin lộ trình</h2>
            <div className={cn("mt-6 grid gap-6 lg:gap-8", hasLearningDetails && "lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]")}>
              {hasLearningDetails && <div className="min-w-0 space-y-6">
                {learningOutcomes.length > 0 && <div aria-labelledby="path-learning-outcomes">
                  <h3 id="path-learning-outcomes" className="font-semibold">Bạn sẽ nhận được gì từ lộ trình này?</h3>
                  <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-7 text-muted-foreground">
                    {learningOutcomes.map((outcome, index) => <li key={`${index}-${outcome}`} className="break-words">{outcome.trim()}</li>)}
                  </ul>
                </div>}
                {path.goal.trim() && <div>
                  <h3 className="font-semibold">Mục tiêu</h3>
                  <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-7 text-muted-foreground">{path.goal}</p>
                </div>}
              </div>}
              <div className={cn("min-w-0", hasLearningDetails && "border-t border-border/60 pt-6 lg:border-l lg:border-t-0 lg:pl-8 lg:pt-0")}>
              <div className="flex min-w-0 items-center gap-3">
                <span className="grid size-10 shrink-0 place-items-center overflow-hidden rounded-full border border-white bg-white shadow-sm" aria-hidden="true">
                  <InstructorAvatar src={resolveCreatorPathAssetUrl(path.creatorAvatar)} alt="" fallback={path.creatorName?.trim().charAt(0).toLocaleUpperCase() || 'C'} />
                </span>
                <p className="min-w-0 text-sm leading-6 text-muted-foreground">
                  {path.creatorProfileSlug ? (
                    <>Tác giả: <Link className="rounded-sm font-semibold text-primary underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring" href={withNestedReturnIntent(`/creators/${encodeURIComponent(path.creatorProfileSlug)}`, `/creator-paths/${encodeURIComponent(path.slug)}`)}>{path.creatorName || 'Xem hồ sơ Creator'}</Link></>
                  ) : path.creatorName ? `Tác giả: ${path.creatorName}` : 'Tác giả Creator'}
                </p>
              </div>
                {path.targetAudience.trim() && <div className="mt-5">
                  <h3 className="text-sm font-semibold">Đối tượng phù hợp</h3>
                  <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-7 text-muted-foreground">{path.targetAudience}</p>
                </div>}
              <ul aria-label="Thông tin lộ trình" className="mt-6 grid grid-cols-2 gap-x-6 gap-y-4 border-t border-border/60 pt-5 text-sm">
                <li className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Route className="size-4 shrink-0" aria-hidden="true" />{path.stages.length} chặng
                </li>
                <li className="flex items-center gap-2 text-sm text-muted-foreground">
                  <BookOpen className="size-4 shrink-0" aria-hidden="true" />{publicContentCount} {path.schemaVersion === 2 ? 'Content' : 'nội dung'}
                </li>
                {typeof path.estimatedHours === 'number' && Number.isFinite(path.estimatedHours) ? (
                  <li className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Clock3 className="size-4 shrink-0" aria-hidden="true" />Ước lượng {path.estimatedHours.toLocaleString('vi-VN')} giờ
                  </li>
                ) : null}
                <li className="flex items-center gap-2 text-sm text-muted-foreground">
                  {path.learningMode === 'SEQUENTIAL' ? <List className="size-4 shrink-0" aria-hidden="true" /> : <Network className="size-4 shrink-0" aria-hidden="true" />}
                  {path.learningMode === 'SEQUENTIAL' ? 'Học theo thứ tự' : 'Tự chọn bài'}
                </li>
              </ul>
              </div>
            </div>
          </section>
          <section aria-labelledby="path-stages" className="space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 id="path-stages" className="text-2xl font-bold">Các chặng gợi ý</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  {enrollmentProgress
                    ? enrollmentProgress.learningMode === 'SEQUENTIAL'
                      ? 'Lộ trình này học tuần tự. Hoàn thành bài đang mở để tiếp tục theo thứ tự đã ghi danh.'
                      : 'Lộ trình này cho phép học Content theo thứ tự tùy chọn.'
                    : path.learningMode === 'SEQUENTIAL'
                      ? 'Lộ trình học tuần tự sau khi ghi danh; thứ tự được ghim theo phiên bản đăng ký.'
                      : 'Bạn có thể chọn Content bất kỳ; thứ tự gợi ý không khóa bài phía sau.'}
                </p>
              </div>
              {path.schemaVersion === 2 && <div className="flex flex-wrap gap-2" role="group" aria-label="Cách xem lộ trình">
                <Button type="button" variant={sectionsView ? 'outline' : 'default'} aria-pressed={!sectionsView} onClick={() => updateView('graph')}><Network className="mr-2 size-4" aria-hidden="true" />Sơ đồ lộ trình</Button>
                <Button type="button" variant={sectionsView ? 'default' : 'outline'} aria-pressed={sectionsView} onClick={() => updateView('sections')}><List className="mr-2 size-4" aria-hidden="true" />Danh sách theo phần</Button>
              </div>}
            </div>
            {path.schemaVersion === 2 && !sectionsView ? (
              <ol
                aria-label="Sơ đồ các chặng và Content"
                className="relative space-y-5 before:absolute before:bottom-10 before:left-[1.2rem] before:top-6 before:w-0.5 before:bg-gradient-to-b before:from-primary/70 before:via-primary/35 before:to-primary/10 sm:space-y-8 sm:before:left-1/2"
              >
                {path.stages.map((stage, index) => {
                  const onLeft = index % 2 === 0;
                  return (
                    <li key={stage.id} className="relative grid grid-cols-[2.5rem_minmax(0,1fr)] items-stretch gap-x-3 sm:grid-cols-[minmax(0,1fr)_4.5rem_minmax(0,1fr)] sm:gap-x-0">
                      <div className="relative z-10 col-start-1 row-start-1 flex justify-center pt-5 sm:col-start-2 sm:items-center sm:pt-0">
                        <span className="grid size-10 place-items-center rounded-full border-4 border-background bg-primary text-xs font-bold text-primary-foreground shadow-md ring-1 ring-primary/20" aria-label={`Chặng ${index + 1}`}>
                          {String(index + 1).padStart(2, '0')}
                        </span>
                      </div>
                      <section
                        aria-labelledby={`stage-${stage.id}`}
                        className={cn(
                          'relative col-start-2 row-start-1 rounded-2xl border border-primary/15 bg-gradient-to-br from-white/95 via-white/85 to-primary/5 p-4 shadow-sm shadow-primary/5 backdrop-blur-sm transition-all duration-200 hover:border-primary/25 hover:shadow-md sm:p-5',
                          onLeft
                            ? 'sm:col-start-1 sm:mr-5'
                            : 'sm:col-start-3 sm:ml-5',
                        )}
                      >
                        <div className="min-w-0">
                          <p className="text-[11px] font-bold uppercase tracking-wider text-primary">Chặng {String(index + 1).padStart(2, '0')}</p>
                          <h3 id={`stage-${stage.id}`} className="mt-0.5 text-lg font-semibold tracking-tight">{stage.title}</h3>
                          {stage.description && <p className="mt-1 text-sm text-muted-foreground">{stage.description}</p>}
                        </div>
                        <ol className="mt-4 space-y-3">
                          {stage.entries.map((entry, entryIndex) => <li key={entry.id} className="flex min-w-0 flex-col gap-3 rounded-2xl border border-primary/15 border-l-[3px] border-l-primary/50 bg-white/90 p-3.5 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-md lg:flex-row lg:items-center lg:justify-between">
                            <div className="flex min-w-0 flex-1 items-start gap-3">
                              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary ring-1 ring-inset ring-primary/10" aria-hidden="true"><BookOpen className="size-[18px]" /></span>
                              <div className="min-w-0 flex-1">
                                <div className="mb-1.5 flex flex-wrap items-center gap-2">
                                  <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-primary">Content {String(entryIndex + 1).padStart(2, '0')}</span>
                                  <span className={cn('inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold', entry.access === 'FREE' ? 'bg-emerald-50 text-emerald-700' : 'bg-primary/8 text-primary')}>
                                    {entry.contentId && enrolledContentIds.includes(entry.contentId) ? 'Đã mở khóa' : formatPrice(entry.price, entry.access)}
                                  </span>
                                </div>
                                <p className="text-[15px] font-semibold leading-snug tracking-tight text-foreground">{entry.title}</p>
                                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{entry.context}</p>
                                {entry.reason && <p className="mt-1 text-xs text-amber-800">{entry.reason}</p>}
                              </div>
                            </div>
                            {entry.availability === 'UNAVAILABLE' || !entry.href ? <span className="inline-flex shrink-0 items-center gap-2 text-sm text-muted-foreground"><LockKeyhole className="size-4" aria-hidden="true" />Hiện chưa khả dụng</span> : entry.access === 'EXTERNAL' ? <a className="inline-flex min-h-10 shrink-0 items-center justify-center rounded-xl border border-border bg-background px-4 py-2 text-sm font-semibold transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" href={entry.href} target="_blank" rel="noreferrer">Mở tài liệu <ExternalLink className="ml-2 size-4" aria-hidden="true" /></a> : isSequentiallyLocked(entry) ? <span className="inline-flex shrink-0 items-center gap-2 text-sm text-muted-foreground" aria-label="Content đang khóa theo tiến độ lộ trình"><LockKeyhole className="size-4" aria-hidden="true" />Hoàn thành bài trước để mở</span> : entry.kind === 'CONTENT' && entry.access === 'FREE' && !enrolledContentVersions[entry.contentId ?? ''] ? <Button id={`creator-path-entry-${entry.id}`} type="button" size="sm" disabled={!canPurchase || openingContentId === entry.id} className="min-h-10 shrink-0 rounded-xl px-4 shadow-sm" onClick={() => { requestFreeContentInReader(entry); }}>{openingContentId === entry.id ? 'Đang mở…' : 'Học miễn phí'} <ExternalLink className="ml-2 size-4" aria-hidden="true" /></Button> : entry.kind === 'CONTENT' && entry.access === 'PAID' && !enrolledContentVersions[entry.contentId ?? ''] ? <Button id={`creator-path-entry-${entry.id}`} type="button" variant="outline" disabled={checkoutLoading || !canPurchase} className="min-h-10 shrink-0 rounded-xl px-4" onClick={() => { void prepareCheckout(); }}>Mở khóa qua lộ trình</Button> : <Button asChild size="sm" className="min-h-10 shrink-0 rounded-xl px-4 shadow-sm"><Link id={`creator-path-entry-${entry.id}`} href={hrefForEntry(entry, 'graph')} target={entry.kind === 'CONTENT' ? '_blank' : undefined} rel={entry.kind === 'CONTENT' ? 'noreferrer' : undefined}>{entry.kind === 'CONTENT' ? 'Học' : 'Mở nội dung'} <ExternalLink className="ml-2 size-4" aria-hidden="true" /></Link></Button>}
                          </li>)}
                        </ol>
                      </section>
                    </li>
                  );
                })}
              </ol>
            ) : path.stages.map((stage, index) => <section key={stage.id} aria-labelledby={`stage-${stage.id}`} className="rounded-2xl border border-white/70 bg-white/55 p-4 shadow-sm sm:p-6"><div className="flex items-start gap-3"><span className="grid size-9 shrink-0 place-items-center rounded-full bg-primary/10 font-bold text-primary" aria-hidden="true">{index + 1}</span><div><h3 id={`stage-${stage.id}`} className="text-lg font-semibold">{stage.title}</h3>{stage.description && <p className="mt-1 text-sm text-muted-foreground">{stage.description}</p>}</div></div>
              <ul className="mt-4 space-y-3">{stage.entries.map((entry, entryIndex) => <li key={entry.id} className={path.schemaVersion === 2 ? `relative flex items-start gap-3 ${sectionsView ? 'rounded-xl border border-border/70 bg-white/70 p-3' : ''}` : 'flex flex-col gap-3 rounded-lg border bg-white/75 p-4 sm:flex-row sm:items-center sm:justify-between'}>
                  {path.schemaVersion === 2 && <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-muted text-xs font-bold text-muted-foreground" aria-label={`Content ${entryIndex + 1}`}>{entryIndex + 1}</span>}
                  <div className={path.schemaVersion === 2 ? `flex min-w-0 flex-1 flex-col gap-3 rounded-xl border border-white/80 bg-white/85 p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between ${sectionsView ? 'border-transparent bg-transparent p-0 shadow-none' : ''}` : 'contents'}><div className="min-w-0"><p className="font-semibold">{entry.title}</p><p className="mt-1 text-sm text-muted-foreground">{entry.context}</p><p className="mt-2 text-xs text-muted-foreground">{entry.contentId && enrolledContentIds.includes(entry.contentId) ? 'Đã mở khóa' : formatPrice(entry.price, entry.access)}</p>{entry.reason && <p className="mt-1 text-xs text-amber-800">{entry.reason}</p>}</div>
                    {entry.availability === 'UNAVAILABLE' || !entry.href ? <span className="inline-flex shrink-0 items-center gap-2 text-sm text-muted-foreground"><LockKeyhole className="size-4" aria-hidden="true" />Hiện chưa khả dụng</span> : entry.access === 'EXTERNAL' ? <a className="inline-flex shrink-0 items-center justify-center rounded-md border bg-background px-3 py-2 text-sm font-medium hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" href={entry.href} target="_blank" rel="noreferrer">Mở tài liệu <ExternalLink className="ml-2 size-4" aria-hidden="true" /></a> : isSequentiallyLocked(entry) ? <span className="inline-flex shrink-0 items-center gap-2 text-sm text-muted-foreground" aria-label="Content đang khóa theo tiến độ lộ trình"><LockKeyhole className="size-4" aria-hidden="true" />Hoàn thành bài trước để mở</span> : path.schemaVersion === 2 && entry.kind === 'CONTENT' && entry.access === 'FREE' && !enrolledContentVersions[entry.contentId ?? ''] ? <Button id={`creator-path-entry-${entry.id}`} type="button" variant="outline" disabled={!canPurchase || openingContentId === entry.id} className="shrink-0" onClick={() => { requestFreeContentInReader(entry); }}>{openingContentId === entry.id ? 'Đang mở…' : 'Học miễn phí'} <ExternalLink className="ml-2 size-4" aria-hidden="true" /></Button> : path.schemaVersion === 2 && entry.kind === 'CONTENT' && entry.access === 'PAID' && !enrolledContentVersions[entry.contentId ?? ''] ? <Button id={`creator-path-entry-${entry.id}`} type="button" variant="outline" disabled={checkoutLoading || !canPurchase} className="shrink-0" onClick={() => { void prepareCheckout(); }}>Mở khóa qua lộ trình</Button> : <Button asChild variant="outline" className="shrink-0"><Link id={`creator-path-entry-${entry.id}`} href={path.schemaVersion === 2 ? hrefForEntry(entry, sectionsView ? 'sections' : 'graph') : entry.href} target={entry.kind === 'CONTENT' ? '_blank' : undefined} rel={entry.kind === 'CONTENT' ? 'noreferrer' : undefined}>{entry.kind === 'CONTENT' ? 'Học' : 'Mở nội dung'} <ExternalLink className="ml-2 size-4" aria-hidden="true" /></Link></Button>}
                  </div>
                </li>)}</ul>
            </section>)}
          </section>
          {path.schemaVersion !== 2 && <p className="text-xs text-muted-foreground">Lộ trình lịch sử tiếp tục mở nội dung theo quyền truy cập đã lưu trước đây.</p>}
        </>}
      </div>
      {path?.schemaVersion === 2 && canPurchase && !learningHref && !registered && !hasFullPathAccess && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background/95 px-4 py-3 shadow-lg backdrop-blur md:hidden">
          <div className="mx-auto flex max-w-5xl items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground">Trọn lộ trình</p>
              <p className="truncate font-bold tabular-nums">
                {listedPrice === null ? 'Kiểm tra giá' : listedPrice === 0 ? 'Miễn phí' : listedPrice.toLocaleString('vi-VN') + 'đ'}
              </p>
            </div>
            <Button loading={checkoutLoading} disabled={!hydrated || !canPurchase} aria-busy={checkoutLoading} className="shrink-0" onClick={requestPathCheckout}>{purchaseLabel}</Button>
          </div>
        </div>
      )}
      <ConfirmDialog
        isOpen={Boolean(freeContentEnrollmentTarget)}
        onClose={() => setFreeContentEnrollmentTarget(null)}
        onConfirm={confirmFreeContentEnrollment}
        title="Xác nhận ghi danh miễn phí"
        message="Bạn có muốn ghi danh miễn phí khóa này không?"
        cancelLabel="Hủy"
        confirmLabel="Ghi danh miễn phí"
        loadingLabel="Đang mở bài học…"
      />
      <ConfirmDialog
        isOpen={freePathEnrollmentConfirmationOpen}
        onClose={() => setFreePathEnrollmentConfirmationOpen(false)}
        onConfirm={confirmFreePathEnrollment}
        title="Xác nhận ghi danh miễn phí"
        message="Bạn có muốn ghi danh miễn phí lộ trình này không?"
        cancelLabel="Hủy"
        confirmLabel="Ghi danh miễn phí"
      />
      <Dialog open={checkoutOpen && !checkoutLoading} onOpenChange={setCheckoutOpen} aria-labelledby="creator-path-checkout-title" aria-describedby="creator-path-checkout-description">
        <DialogContent onClose={() => setCheckoutOpen(false)} className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
          <DialogHeader className="pr-6">
            <DialogTitle id="creator-path-checkout-title">{registered ? 'Đã ghi danh lộ trình' : checkoutAccessReady ? 'Đã mở khóa lộ trình' : 'Thanh toán lộ trình'}</DialogTitle>
            <DialogDescription id="creator-path-checkout-description">{path?.title || 'Creator Path'}</DialogDescription>
          </DialogHeader>
          {checkoutRequiresLogin
            ? <DialogFooter className="border-t-0 pt-4"><Button asChild className="w-full sm:w-auto"><Link href={loginHref}>Đăng nhập để tiếp tục</Link></Button></DialogFooter>
            : checkoutError && <div role="alert" className="space-y-3 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm"><p>{checkoutError}</p><Button variant="outline" size="sm" onClick={() => { void prepareCheckout(); }}>Lấy báo giá mới</Button></div>}
          {registered && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">Lộ trình miễn phí đã được ghi danh. Bạn có thể mở từng Content theo thứ tự gợi ý.</p>}
          {checkoutAccessReady && learningHref && <DialogFooter className="border-t-0 pt-2"><Button asChild className="w-full sm:w-auto"><Link href={learningHref} target="_blank" rel="noreferrer"><BookOpen className="mr-2 size-4" aria-hidden="true" />Vào học</Link></Button></DialogFooter>}
          {quote && !activeOrder && !checkoutLoading && <div className="space-y-4">
            <div className="flex items-end justify-between border-b pb-3"><div><p className="text-sm text-muted-foreground">Cần thanh toán</p><p className="text-3xl font-bold">{quote.amount.toLocaleString('vi-VN')}đ</p></div><p className="text-xs text-muted-foreground">Báo giá có hiệu lực đến {quote.expiresAt ? new Date(quote.expiresAt).toLocaleTimeString('vi-VN') : '—'}</p></div>
            <ul className="max-h-64 space-y-2 overflow-y-auto">{quote.contents.map((content) => <li key={content.contentId} className="flex items-center justify-between gap-3 rounded-lg border bg-white p-3 text-sm"><span className="min-w-0"><span className="block truncate font-medium">{content.title}</span><span className="text-xs text-muted-foreground">{content.accessAtQuote === 'ALREADY_OWNED' ? 'Đã sở hữu' : 'Content trong lộ trình'}</span></span><span className="shrink-0 text-xs text-muted-foreground">Trong gói lộ trình</span></li>)}</ul>
            <p className="text-xs text-muted-foreground">Nội dung và giá được lưu tại thời điểm tạo đơn. Nếu giá hoặc quyền sở hữu thay đổi, máy chủ sẽ yêu cầu xác nhận báo giá mới.</p>
            <Button className="w-full" disabled={checkoutLoading || Boolean(checkoutError) || !quote.quoteId} onClick={() => { void createOrder(); }}>Tạo đơn và thanh toán một lần</Button>
          </div>}
          {activeOrder && <div className="space-y-4">
            {activeOrder.paymentInfo?.qrCodeUrl ? (
              <div className="grid gap-4 rounded-xl border bg-background/80 p-4 text-sm sm:grid-cols-[minmax(0,176px)_minmax(0,1fr)] sm:items-center">
                <img src={activeOrder.paymentInfo.qrCodeUrl} alt="Mã QR thanh toán lộ trình" className="mx-auto w-44 max-w-full rounded-lg border bg-white p-2" />
                <dl className="min-w-0 space-y-3">
                  {activeOrder.paymentInfo.accountNumber && (
                    <div>
                      <dt className="text-muted-foreground">Tài khoản ngân hàng</dt>
                      <dd className="font-medium">{activeOrder.paymentInfo.bankName} · <span className="select-all">{activeOrder.paymentInfo.accountNumber}</span></dd>
                      {activeOrder.paymentInfo.accountName && <dd>{activeOrder.paymentInfo.accountName}</dd>}
                    </div>
                  )}
                  <div>
                    <dt className="text-muted-foreground">Số tiền chuyển khoản</dt>
                    <dd className="font-semibold">{activeOrder.amount.toLocaleString('vi-VN')}đ</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Nội dung chuyển khoản</dt>
                    <dd className="select-all break-all font-mono font-medium">{activeOrder.paymentInfo.paymentCode}</dd>
                  </div>
                </dl>
              </div>
            ) : activeOrder.paymentInfo?.environment === 'test' ? (
              <div className="space-y-3 rounded-xl border border-sky-200 bg-sky-50 p-4 text-sm text-slate-700">
                <div>
                  <p className="font-semibold text-sky-900">Thanh toán kiểm thử · Không chuyển tiền thật</p>
                  <p className="mt-1">Dùng SePay Test Mode để mô phỏng giao dịch cho đơn này.</p>
                </div>
                <p>Số tiền: <strong>{activeOrder.amount.toLocaleString('vi-VN')}đ</strong></p>
                <div className="rounded-lg border border-sky-200 bg-white p-3">
                  <p className="font-semibold text-sky-900">Mã chuyển khoản SePay Test Mode</p>
                  <p className="mt-1 select-all break-all font-mono font-semibold">{activeOrder.paymentInfo.paymentCode}</p>
                </div>
                <ol className="list-inside list-decimal space-y-1">
                  <li>Mở mục mô phỏng giao dịch trong SePay Test Mode.</li>
                  <li>Chọn tài khoản Test Mode, loại giao dịch tiền vào.</li>
                  <li>Nhập đúng số tiền, dán mã trên vào ô Nội dung chuyển khoản rồi gửi giao dịch thử.</li>
                </ol>
                <p className="text-xs">Khi SePay xác nhận giao dịch thử, quyền học sẽ tự cập nhật.</p>
                <p className="text-xs text-muted-foreground">Đơn hết hạn lúc {new Date(activeOrder.paymentInfo.expiresAt).toLocaleTimeString('vi-VN')}.</p>
              </div>
            ) : activeOrder.paymentInfo ? (
              <div className="grid gap-4 sm:grid-cols-[180px_1fr]">
                <div className="space-y-2 text-sm">
                  <p>Chuyển khoản đúng số tiền <strong>{activeOrder.amount.toLocaleString('vi-VN')}đ</strong> với nội dung <strong className="font-mono">{activeOrder.paymentInfo.paymentCode}</strong>.</p>
                  {activeOrder.paymentInfo.bankName && activeOrder.paymentInfo.accountNumber && activeOrder.paymentInfo.accountName
                    ? <p>{activeOrder.paymentInfo.bankName} · {activeOrder.paymentInfo.accountNumber} · {activeOrder.paymentInfo.accountName}</p>
                    : null}
                  <p className="text-xs text-muted-foreground">Đơn hết hạn lúc {new Date(activeOrder.paymentInfo.expiresAt).toLocaleTimeString('vi-VN')}.</p>
                </div>
              </div>
            ) : null}
            {orderStatus === 'PENDING' && activeOrder.paymentInfo?.expiresAt && (
              <TransferCountdown
                key={activeOrder.orderId}
                expiresAt={activeOrder.paymentInfo.expiresAt}
                orderId={activeOrder.orderId}
                onExpire={handleTransferExpiry}
              />
            )}
            <p role="status" aria-live="polite" className="rounded-lg border bg-muted/30 p-3 text-sm">
              {orderStatus === 'COMPLETED' ? 'Thanh toán thành công' : orderStatus === 'EXPIRED'
                ? 'Đơn đã hết hạn. Hãy đóng cửa sổ và lấy báo giá mới.' : orderStatusUnavailable
                  ? 'Chưa kiểm tra được trạng thái đơn hàng. Hệ thống sẽ tự thử lại.' : 'Đang chờ xác nhận thanh toán.'}
            </p>
          </div>}
          <DialogFooter className="mt-4">
            <Button type="button" variant="outline" onClick={() => setCheckoutOpen(false)}>Thoát</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PublicPageShell>
  );
}

'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { scheduleTask } from '@/lib/schedule-task';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
  Bell,
  Award,
  BookOpen,
  BellRing,
  CheckCheck,
  Clock3,
  CircleDot,
  GitBranch,
  Info,
  Loader2,
  MessageCircle,
  Sparkles,
  Wallet,
} from 'lucide-react';
import {
  getMyNotificationsAction,
  markAllNotificationsReadAction,
  markNotificationReadAction,
  type NotificationDto,
  type NotificationType,
} from '@/app/actions/notification';
import { useAppSelector } from '@/lib/redux/hooks';
import { resolveNotificationTarget } from '@/lib/notifications/notification-target';
import {
  acquireNotificationMutation,
  isCurrentNotificationRequest,
  isNotificationLoadErrorCurrent,
  reconcileNotificationSnapshot,
  releaseNotificationMutation,
  type NotificationMutationOwner,
} from '@/lib/notifications/notification-request';

const TYPE_META: Record<
  NotificationType,
  { label: string; icon: typeof Bell; color: string; bg: string }
> = {
  PAYMENT_SUCCESS: {
    label: 'Thanh toán',
    icon: Wallet,
    color: 'text-emerald-600',
    bg: 'bg-emerald-500/10',
  },
  EARNING_AVAILABLE: {
    label: 'Doanh thu khả dụng',
    icon: Wallet,
    color: 'text-emerald-600',
    bg: 'bg-emerald-500/10',
  },
  EARNING_HELD: {
    label: 'Doanh thu đang giữ',
    icon: Clock3,
    color: 'text-amber-600',
    bg: 'bg-amber-500/10',
  },
  PAYOUT_UPDATED: {
    label: 'Rút tiền',
    icon: Wallet,
    color: 'text-blue-600',
    bg: 'bg-blue-500/10',
  },
  ENROLLMENT_CREATED: {
    label: 'Ghi danh',
    icon: BookOpen,
    color: 'text-primary',
    bg: 'bg-primary/10',
  },
  COURSE_COMPLETED: {
    label: 'Hoàn thành',
    icon: Sparkles,
    color: 'text-amber-600',
    bg: 'bg-amber-500/10',
  },
  CERTIFICATE_ISSUED: {
    label: 'Chứng chỉ',
    icon: Award,
    color: 'text-violet-600',
    bg: 'bg-violet-500/10',
  },
  QA_QUESTION_CREATED: {
    label: 'Hỏi đáp',
    icon: MessageCircle,
    color: 'text-sky-600',
    bg: 'bg-sky-500/10',
  },
  QA_ANSWER_CREATED: {
    label: 'Hỏi đáp',
    icon: MessageCircle,
    color: 'text-sky-600',
    bg: 'bg-sky-500/10',
  },
  LESSON_COMPLETED: {
    label: 'Bài học',
    icon: CircleDot,
    color: 'text-blue-600',
    bg: 'bg-blue-500/10',
  },
  CREATOR_PATH_SUBMITTED: {
    label: 'Duyệt lộ trình',
    icon: GitBranch,
    color: 'text-indigo-600',
    bg: 'bg-indigo-500/10',
  },
  ADMIN_BROADCAST: {
    label: 'Thông báo chung',
    icon: BellRing,
    color: 'text-primary',
    bg: 'bg-primary/10',
  },
  SYSTEM: {
    label: 'Hệ thống',
    icon: Info,
    color: 'text-slate-600',
    bg: 'bg-slate-500/10',
  },
};

function relativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const min = Math.floor(diff / 60_000);
  if (min < 1) return 'vừa xong';
  if (min < 60) return `${min} phút trước`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr} giờ trước`;
  const d = Math.floor(hr / 24);
  if (d < 7) return `${d} ngày trước`;
  return new Date(iso).toLocaleDateString('vi-VN');
}

export function NotificationsPanel() {
  const ownerId = useAppSelector((state) => state.auth.user?.id);
  const role = useAppSelector((state) => state.auth.user?.role);
  const [items, setItems] = useState<NotificationDto[] | null>(null);
  const [unreadCount, setUnreadCount] = useState(0);
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loadErrorScope, setLoadErrorScope] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [loadedScope, setLoadedScope] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [markingAll, setMarkingAll] = useState(false);
  const [markingIds, setMarkingIds] = useState<string[]>([]);
  const scope = JSON.stringify([ownerId ?? null, filter]);
  const currentScope = useRef(scope);
  const requestGeneration = useRef(0);
  const mutationOwner = useRef<NotificationMutationOwner | null>(null);

  useLayoutEffect(() => {
    currentScope.current = scope;
  }, [scope]);

  const load = useCallback(async (requestOwnerId = ownerId, requestFilter = filter) => {
    const request = { scope: JSON.stringify([requestOwnerId ?? null, requestFilter]), generation: ++requestGeneration.current };
    const isCurrent = () => isCurrentNotificationRequest(request, {
      scope: currentScope.current,
      generation: requestGeneration.current,
    });
    setLoading(true);
    setLoadError(null);
    setLoadErrorScope(null);
    setActionError(null);
    setLoadedScope(null);
    setMarkingIds([]);
    setMarkingAll(false);
    if (!requestOwnerId) {
      setItems(null);
      setUnreadCount(0);
      setLoadError('Tài khoản hiện tại chưa được xác nhận. Hãy đăng nhập lại.');
      setLoadErrorScope(request.scope);
      setLoading(false);
      return;
    }
    try {
      const res = await getMyNotificationsAction({ unreadOnly: requestFilter === 'unread', limit: 50 }, requestOwnerId);
      if (!isCurrent()) return;
      if (res.success && res.data) {
        setItems(res.data.items);
        setUnreadCount(res.data.unreadCount);
        setLoadedScope(request.scope);
      } else {
        setItems(null);
        setLoadError(res.message || 'Không thể tải thông báo lúc này. Hãy kiểm tra kết nối và thử tải lại.');
        setLoadErrorScope(request.scope);
      }
    } catch {
      if (isCurrent()) {
        setItems(null);
        setLoadError('Chưa thể kết nối để tải thông báo. Hãy kiểm tra kết nối rồi thử tải lại.');
        setLoadErrorScope(request.scope);
      }
    } finally {
      if (isCurrent()) setLoading(false);
    }
  }, [filter, ownerId]);

  useEffect(() => {
    const cancel = scheduleTask(() => void load(ownerId, filter));
    return () => {
      requestGeneration.current += 1;
      cancel();
    };
  }, [filter, load, ownerId]);

  const visibleItems = loadedScope === scope ? items : null;
  const visibleUnreadCount = loadedScope === scope ? unreadCount : 0;
  const currentLoadError = isNotificationLoadErrorCurrent(loadErrorScope, scope) ? loadError : null;

  const refreshOwnerSnapshot = async (
    request: { scope: string; generation: number },
    requestOwnerId: string,
    requestFilter: 'all' | 'unread',
    isCurrent: () => boolean,
  ) => {
    const unverifiedMessage = 'Lệnh đã được gửi, nhưng chưa thể tải lại danh sách để xác nhận trạng thái hiện tại. Danh sách đang hiển thị được giữ nguyên.';
    try {
      const readback = await getMyNotificationsAction({ unreadOnly: requestFilter === 'unread', limit: 50 }, requestOwnerId);
      if (!isCurrent()) return;
      const reconciled = reconcileNotificationSnapshot({ items: items ?? [], unreadCount }, readback);
      if (!reconciled.confirmed) {
        setActionError(unverifiedMessage);
        return;
      }
      setItems(reconciled.snapshot.items);
      setUnreadCount(reconciled.snapshot.unreadCount);
      setLoadedScope(request.scope);
    } catch {
      if (isCurrent()) setActionError(unverifiedMessage);
    }
  };

  const handleMarkOne = async (id: string) => {
    if (!ownerId || loadedScope !== scope) return;
    const request = { scope, generation: requestGeneration.current };
    const mutation = acquireNotificationMutation(mutationOwner, request, `one:${id}`);
    if (!mutation) return;
    const isCurrent = () => isCurrentNotificationRequest(request, { scope: currentScope.current, generation: requestGeneration.current });
    setActionError(null);
    setMarkingIds((current) => [...current, id]);
    try {
      const result = await markNotificationReadAction(id, ownerId);
      if (!isCurrent()) return;
      if (result.success) {
        await refreshOwnerSnapshot(request, ownerId, filter, isCurrent);
      } else {
        setActionError(result.message || 'Không thể đánh dấu thông báo đã đọc. Trạng thái chưa thay đổi.');
      }
    } catch {
      if (isCurrent()) setActionError('Chưa xác minh được trạng thái đã đọc. Thông báo được giữ nguyên để đối chiếu.');
    } finally {
      releaseNotificationMutation(mutationOwner, mutation);
      if (isCurrent()) setMarkingIds((current) => current.filter((item) => item !== id));
    }
  };

  const handleMarkAll = async () => {
    if (!ownerId || loadedScope !== scope || visibleUnreadCount === 0) return;
    const request = { scope, generation: requestGeneration.current };
    const mutation = acquireNotificationMutation(mutationOwner, request, 'all');
    if (!mutation) return;
    const isCurrent = () => isCurrentNotificationRequest(request, { scope: currentScope.current, generation: requestGeneration.current });
    setMarkingAll(true);
    setActionError(null);
    try {
      const res = await markAllNotificationsReadAction(ownerId);
      if (!isCurrent()) return;
      if (res.success) {
        await refreshOwnerSnapshot(request, ownerId, filter, isCurrent);
      } else {
        setActionError(res.message || 'Không thể đánh dấu tất cả đã đọc. Trạng thái chưa thay đổi.');
      }
    } catch {
      if (isCurrent()) setActionError('Chưa xác minh được trạng thái đã đọc. Danh sách được giữ nguyên để đối chiếu.');
    } finally {
      releaseNotificationMutation(mutationOwner, mutation);
      if (isCurrent()) setMarkingAll(false);
    }
  };

  return (
    <Card className="glass-panel rounded-[2rem] border-white/60 shadow-xl">
      <CardHeader className="p-8 pb-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="size-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
              <Bell className="size-5" />
            </div>
            <div>
              <CardTitle className="text-2xl font-bold">Thông báo</CardTitle>
              <CardDescription className="text-sm font-medium">
                Cập nhật về thanh toán, ghi danh và hoạt động tài khoản.
                {visibleUnreadCount > 0 && (
                  <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-xs font-bold text-primary">
                    {visibleUnreadCount} chưa đọc
                  </span>
                )}
              </CardDescription>
            </div>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void handleMarkAll()}
            disabled={markingAll || markingIds.length > 0 || visibleUnreadCount === 0 || loadedScope !== scope}
            className="gap-2 rounded-xl font-bold"
          >
            {markingAll ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <CheckCheck className="size-4" />
            )}
            Đánh dấu tất cả đã đọc
          </Button>
        </div>

        <div className="flex gap-2 pt-4">
          {(['all', 'unread'] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              aria-pressed={filter === f}
              className={`rounded-full px-4 py-1.5 text-xs font-bold transition-all ${
                filter === f
                  ? 'bg-primary text-white shadow-md'
                  : 'bg-white/60 text-muted-foreground hover:bg-white/90'
              }`}
            >
              {f === 'all' ? 'Tất cả' : 'Chưa đọc'}
            </button>
          ))}
        </div>
      </CardHeader>

      <CardContent className="p-8 pt-2">
        {actionError && <p role="alert" className="mb-4 rounded-xl border border-rose-200 bg-rose-50/60 p-4 text-sm text-rose-700">{actionError}</p>}
        {currentLoadError ? (
          <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50/60 p-4 text-sm text-rose-700">
            <p>{currentLoadError}</p>
            <Button variant="outline" size="sm" className="mt-3" onClick={() => void load(ownerId, filter)}>Thử tải lại</Button>
          </div>
        ) : loading || loadedScope !== scope ? (
          <div className="flex flex-col items-center justify-center py-12 opacity-60">
            <Loader2 className="size-8 animate-spin text-primary mb-3" />
            <p className="text-sm font-medium text-muted-foreground">Đang tải thông báo...</p>
          </div>
        ) : visibleItems?.length === 0 ? (
          <div className="py-12 text-center">
            <Bell className="mx-auto size-12 text-muted-foreground/30 mb-3" />
            <p className="text-sm font-medium text-muted-foreground">
              {filter === 'unread' ? 'Không có thông báo chưa đọc.' : 'Chưa có thông báo nào.'}
            </p>
          </div>
        ) : (
          <ul className="space-y-2">
            {visibleItems?.map((n) => {
              const meta = TYPE_META[n.type] || TYPE_META.SYSTEM;
              const Icon = meta.icon;
              const unread = !n.readAt;
              return (
                <li key={n.id}>
                  <div className={`rounded-xl border p-4 ${unread ? 'border-primary/30 bg-primary/5' : 'border-white/60 bg-white/40'}`}>
                    <Link
                      href={resolveNotificationTarget(n, role)}
                      aria-label={`Mở thông báo: ${n.title}`}
                      className="block rounded-lg text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
                    >
                    <div className="flex items-start gap-3">
                      <div
                        className={`size-10 shrink-0 rounded-xl ${meta.bg} ${meta.color} flex items-center justify-center shadow-inner`}
                      >
                        <Icon className="size-5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <p className="font-bold leading-tight">
                            {n.title}
                            {unread && (
                              <span className="ml-2 inline-block size-2 rounded-full bg-primary align-middle" />
                            )}
                          </p>
                          <span className="text-xs font-semibold text-muted-foreground whitespace-nowrap">
                            {relativeTime(n.createdAt)}
                          </span>
                        </div>
                        <p className="mt-1 text-sm text-muted-foreground leading-relaxed">
                          {n.body}
                        </p>
                        <div className="mt-2 flex items-center gap-2">
                          <span
                            className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${meta.bg} ${meta.color}`}
                          >
                            {meta.label}
                          </span>
                          {n.channel && (
                            <span className="text-[10px] font-semibold text-muted-foreground uppercase">
                              {n.channel === 'EMAIL' ? 'Email' : 'Trong ứng dụng'}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                    </Link>
                    <div className="mt-3 flex justify-end">
                      {unread ? (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => void handleMarkOne(n.id)}
                          disabled={markingAll || markingIds.length > 0}
                          aria-label={`Đánh dấu thông báo đã đọc: ${n.title}`}
                          className="min-h-10 text-xs font-semibold"
                        >
                          Đánh dấu đã đọc
                        </Button>
                      ) : (
                        <span className="text-xs font-medium text-muted-foreground">Đã đọc</span>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

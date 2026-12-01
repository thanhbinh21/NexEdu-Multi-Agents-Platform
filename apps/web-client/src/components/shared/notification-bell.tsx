'use client';

import { useState, useEffect, useId, useLayoutEffect, useCallback, useRef } from 'react';
import { scheduleTask } from '@/lib/schedule-task';
import { Bell, Check } from 'lucide-react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import {
  getMyNotificationsAction,
  markNotificationReadAction,
  markAllNotificationsReadAction,
  type NotificationDto,
} from '@/app/actions/notification';
import { formatDistanceToNow } from 'date-fns';
import { vi } from 'date-fns/locale';
import { useRouter } from 'next/navigation';
import { useAppSelector } from '@/lib/redux/hooks';
import { toast } from '@/components/ui/toast';
import { resolveNotificationTarget } from '@/lib/notifications/notification-target';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';

export function NotificationBell() {
  const { user } = useAppSelector((state) => state.auth);
  return <NotificationBellForOwner key={user?.id || 'anonymous'} ownerId={user?.id} role={user?.role} />;
}

function NotificationBellForOwner({ ownerId, role }: { ownerId?: string; role?: string }) {
  const titleId = useId();
  const [notifications, setNotifications] = useState<NotificationDto[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [busyOwnerId, setBusyOwnerId] = useState<string | null>(null);
  const [initialLoading, setInitialLoading] = useState(true);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(false);
  const [selectedBroadcast, setSelectedBroadcast] = useState<NotificationDto | null>(null);
  const currentOwnerId = useRef(ownerId);
  const requestSequence = useRef(0);
  const mutationSequence = useRef(0);
  const activeMutation = useRef<number | null>(null);
  useLayoutEffect(() => {
    currentOwnerId.current = ownerId;
    requestSequence.current += 1;
    activeMutation.current = null;
  }, [ownerId]);
  const busy = Boolean(ownerId && busyOwnerId === ownerId);
  const [notificationsOwnerId, setNotificationsOwnerId] = useState<string | null>(null);
  const router = useRouter();

  const ownerNotifications = notificationsOwnerId === ownerId && ownerId ? notifications : [];
  const ownerUnreadCount = notificationsOwnerId === ownerId && ownerId ? unreadCount : 0;
  const hasStaleNotifications = Boolean(error && ownerNotifications.length > 0);

  const fetchNotifications = useCallback(async (requestOwnerId: string) => {
    const sequence = ++requestSequence.current;
    const isCurrent = () => currentOwnerId.current === requestOwnerId && requestSequence.current === sequence;
    try {
      const res = await getMyNotificationsAction({ limit: 10 }, requestOwnerId);
      if (!isCurrent()) return;
      if (res.success && res.data) {
        setNotifications(res.data.items || []);
        setUnreadCount(res.data.unreadCount || 0);
        setNotificationsOwnerId(requestOwnerId);
        setError('');
        return;
      }

      setError(res.message || 'Không tải được thông báo.');
    } catch {
      if (!isCurrent()) return;
      setError('Chưa thể tải thông báo. Hãy kiểm tra kết nối rồi thử lại.');
    } finally {
      if (isCurrent()) setInitialLoading(false);
    }
  }, []);

  useEffect(() => {
    const cancelInitial = scheduleTask(() => {
      setNotifications([]);
      setUnreadCount(0);
      setNotificationsOwnerId(null);
      setError('');
      setInitialLoading(Boolean(ownerId));
      if (ownerId) void fetchNotifications(ownerId);
    });
    const interval = ownerId
      ? setInterval(() => {
          if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
          void fetchNotifications(ownerId);
        }, 60000)
      : undefined;
    return () => {
      cancelInitial();
      clearInterval(interval);
    };
  }, [fetchNotifications, ownerId]);

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (nextOpen && ownerId) {
      if (notificationsOwnerId !== ownerId || notifications.length === 0) setInitialLoading(true);
      void fetchNotifications(ownerId);
    }
  };

  const markAsRead = async (id: string) => {
    const requestOwnerId = ownerId;
    if (!requestOwnerId || activeMutation.current !== null) return;
    const mutationId = ++mutationSequence.current;
    activeMutation.current = mutationId;
    try {
      setBusyOwnerId(requestOwnerId);
      const result = await markNotificationReadAction(id, requestOwnerId);
      if (currentOwnerId.current !== requestOwnerId) return;
      if (result.success) {
        toast('success', 'Đã đánh dấu đã đọc');
        await fetchNotifications(requestOwnerId);
      } else {
        toast('error', 'Đánh dấu thất bại', result.message || 'Vui lòng thử lại.');
        if (result.code >= 500 || result.code === 409) await fetchNotifications(requestOwnerId);
      }
    } catch {
      if (currentOwnerId.current !== requestOwnerId) return;
      toast('error', 'Đánh dấu thất bại', 'Không xác minh được trạng thái. Đang tải lại thông báo.');
      await fetchNotifications(requestOwnerId);
    } finally {
      if (currentOwnerId.current === requestOwnerId && activeMutation.current === mutationId) {
        activeMutation.current = null;
        setBusyOwnerId(null);
      }
    }
  };

  const markAllAsRead = async () => {
    const requestOwnerId = ownerId;
    if (!requestOwnerId || activeMutation.current !== null) return;
    const mutationId = ++mutationSequence.current;
    activeMutation.current = mutationId;
    try {
      setBusyOwnerId(requestOwnerId);
      const result = await markAllNotificationsReadAction(requestOwnerId);
      if (currentOwnerId.current !== requestOwnerId) return;
      if (result.success) {
        toast('success', 'Đã đánh dấu tất cả là đã đọc');
        await fetchNotifications(requestOwnerId);
      } else {
        toast('error', 'Không thể đánh dấu tất cả', result.message || 'Vui lòng thử lại.');
        if (result.code >= 500 || result.code === 409) await fetchNotifications(requestOwnerId);
      }
    } catch {
      if (currentOwnerId.current !== requestOwnerId) return;
      toast('error', 'Không thể đánh dấu tất cả', 'Không xác minh được trạng thái. Đang tải lại thông báo.');
      await fetchNotifications(requestOwnerId);
    } finally {
      if (currentOwnerId.current === requestOwnerId && activeMutation.current === mutationId) {
        activeMutation.current = null;
        setBusyOwnerId(null);
      }
    }
  };

  const handleNotificationClick = async (notification: NotificationDto) => {
    const requestOwnerId = ownerId;
    if (!requestOwnerId || notification.userId !== requestOwnerId || activeMutation.current !== null) return;
    const needsRead = !notification.readAt;
    const mutationId = needsRead ? ++mutationSequence.current : null;
    if (mutationId !== null) activeMutation.current = mutationId;
    try {
      if (needsRead) {
        setBusyOwnerId(requestOwnerId);
        const result = await markNotificationReadAction(notification.id, requestOwnerId);
        if (currentOwnerId.current !== requestOwnerId) return;
        if (result.code === 401 || result.code === 403 || result.code === 409) {
          toast('error', 'Không thể mở thông báo', result.message || 'Phiên đăng nhập hoặc trạng thái thông báo đã thay đổi. Hãy tải lại.');
          return;
        }
        if (result.success) await fetchNotifications(requestOwnerId);
        else toast('error', 'Không thể cập nhật thông báo', result.message || 'Thông báo vẫn chưa được xác nhận là đã đọc.');
      }

      if (currentOwnerId.current !== requestOwnerId) return;
      setOpen(false);
      if (notification.type === 'ADMIN_BROADCAST') setSelectedBroadcast(notification);
      else router.push(resolveNotificationTarget(notification, role));
    } catch {
      if (currentOwnerId.current !== requestOwnerId) return;
      toast('error', 'Không thể cập nhật thông báo', 'Không xác minh được trạng thái đã đọc.');
      setOpen(false);
      if (notification.type === 'ADMIN_BROADCAST') setSelectedBroadcast(notification);
      else router.push(resolveNotificationTarget(notification, role));
    } finally {
      if (mutationId !== null && currentOwnerId.current === requestOwnerId && activeMutation.current === mutationId) {
        activeMutation.current = null;
        setBusyOwnerId(null);
      }
    }
  };

  return (
    <>
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label={ownerUnreadCount > 0 ? `Thông báo, ${ownerUnreadCount} chưa đọc` : 'Thông báo'}
          className="relative text-slate-500 transition-colors hover:bg-slate-100 hover:text-primary"
        >
          <Bell className="size-5" />
          {ownerUnreadCount > 0 && (
            <span className="absolute right-1.5 top-1.5 flex size-4 items-center justify-center rounded-full bg-destructive text-[10px] font-bold text-destructive-foreground">
              {ownerUnreadCount > 99 ? '99+' : ownerUnreadCount}
            </span>
          )}
        </Button>
      </PopoverTrigger>

      <PopoverContent role="dialog" aria-labelledby={titleId} className="w-[min(92vw,24rem)] rounded-2xl border-slate-200 p-0 shadow-xl" align="end" sideOffset={8}>
        <div className="flex items-center justify-between rounded-t-2xl border-b border-slate-100 bg-slate-50/50 px-4 py-3">
          <h4 id={titleId} className="text-sm font-bold text-slate-800">Thông báo</h4>
          {ownerUnreadCount > 0 && (
            <Button
              variant="ghost"
              size="sm"
              className="h-auto px-2 py-1 text-xs font-semibold text-slate-500 hover:text-primary"
              onClick={markAllAsRead}
              disabled={busy}
            >
              Đã đọc tất cả
            </Button>
          )}
        </div>

        <div className="max-h-80 w-full overflow-y-auto sm:max-h-96">
          {hasStaleNotifications ? (
            <div role="status" className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs font-medium text-amber-800">
              {error} Đang hiển thị thông báo đã tải trước đó.
              <Button size="sm" variant="ghost" className="ml-1 h-auto p-1 text-xs" onClick={() => ownerId && void fetchNotifications(ownerId)}>
                Thử lại
              </Button>
            </div>
          ) : null}
          {initialLoading ? (
            <div role="status" className="flex flex-col gap-2 p-4">
              <span className="sr-only">Đang tải thông báo</span>
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="flex flex-col gap-2 rounded-md border p-4">
                  <div className="flex items-center justify-between">
                    <div className="h-4 w-32 motion-safe:animate-pulse rounded bg-muted"></div>
                    <div className="h-4 w-4 motion-safe:animate-pulse rounded-full bg-muted"></div>
                  </div>
                  <div className="h-3 w-full motion-safe:animate-pulse rounded bg-muted/60"></div>
                  <div className="h-3 w-4/5 motion-safe:animate-pulse rounded bg-muted/60"></div>
                </div>
              ))}
            </div>
          ) : error && !hasStaleNotifications ? (
            <div className="p-4">
              <div className="workspace-state min-h-28 flex-col gap-3">
                <p role="alert">{error}</p>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setInitialLoading(true);
                    if (ownerId) void fetchNotifications(ownerId);
                  }}
                >
                  Thử lại
                </Button>
              </div>
            </div>
          ) : ownerNotifications.length === 0 ? (
            <div role="status" className="flex h-32 items-center justify-center text-sm text-muted-foreground">
              Không có thông báo nào.
            </div>
          ) : (
            <div className="flex flex-col py-1">
              {ownerNotifications.map((notification) => (
                <div key={notification.id} className={`group flex items-stretch gap-2 px-2 py-1 transition-colors hover:bg-slate-50 ${!notification.readAt ? 'bg-primary/5' : ''}`}>
                  <Button
                    type="button"
                    variant="ghost"
                    className="h-auto min-w-0 flex-1 justify-start rounded-lg px-2 py-2.5 text-left font-normal hover:bg-transparent focus-visible:z-10 focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1"
                    onClick={() => void handleNotificationClick(notification)}
                    disabled={busy}
                  >
                    <span aria-hidden="true" className={`mt-1.5 size-2 shrink-0 rounded-full ${notification.readAt ? 'bg-slate-300' : 'bg-primary'}`} />
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5 whitespace-normal">
                      <span className={`text-sm leading-tight ${!notification.readAt ? 'font-bold text-slate-800' : 'font-semibold text-slate-600'}`}>
                        <span className="sr-only">{notification.readAt ? 'Đã đọc. ' : 'Chưa đọc. '}</span>
                        {notification.title}
                      </span>
                      <span className="line-clamp-2 text-xs leading-relaxed text-slate-500">{notification.body}</span>
                      <span className="mt-1 text-[10px] font-medium text-slate-500">
                        {formatDistanceToNow(new Date(notification.createdAt), { addSuffix: true, locale: vi })}
                      </span>
                    </span>
                  </Button>
                  {!notification.readAt && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-11 shrink-0 self-center text-slate-600 opacity-100 hover:text-primary focus-visible:z-10 focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100"
                      onClick={() => void markAsRead(notification.id)}
                      aria-label={`Đánh dấu đã đọc: ${notification.title}`}
                      title="Đánh dấu đã đọc"
                      disabled={busy}
                    >
                      <Check className="size-4" />
                    </Button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 rounded-b-2xl border-t border-slate-100 bg-slate-50 p-2">
          <Link
            href="/profile?tab=notifications"
            onClick={() => setOpen(false)}
            className="inline-flex min-h-9 items-center rounded-lg px-3 text-xs font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          >
            Xem tất cả thông báo
          </Link>
          <Button type="button" variant="ghost" size="sm" className="text-xs font-semibold text-slate-600" onClick={() => setOpen(false)}>
            Đóng
          </Button>
        </div>
      </PopoverContent>
    </Popover>
    <Dialog
      open={Boolean(selectedBroadcast)}
      onOpenChange={(nextOpen) => { if (!nextOpen) setSelectedBroadcast(null); }}
      aria-labelledby="admin-broadcast-notification-title"
      aria-describedby="admin-broadcast-notification-description"
    >
      {selectedBroadcast && (
        <DialogContent onClose={() => setSelectedBroadcast(null)} className="max-w-xl">
          <DialogHeader>
            <DialogTitle id="admin-broadcast-notification-title">{selectedBroadcast.title}</DialogTitle>
            <DialogDescription id="admin-broadcast-notification-description">
              Thông báo từ NexEdu · {new Date(selectedBroadcast.createdAt).toLocaleString('vi-VN')}
            </DialogDescription>
          </DialogHeader>
          <div className="max-h-[60vh] overflow-y-auto py-5">
            <p className="whitespace-pre-wrap break-words text-sm leading-7 text-foreground">{selectedBroadcast.body}</p>
          </div>
          <DialogFooter>
            <Button onClick={() => setSelectedBroadcast(null)}>Đóng</Button>
          </DialogFooter>
        </DialogContent>
      )}
    </Dialog>
    </>
  );
}

'use client';

import { useState, useEffect, useLayoutEffect, useCallback, useRef } from 'react';
import { scheduleTask } from '@/lib/schedule-task';
import { Bell, Check } from 'lucide-react';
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
import { resolveNotificationTarget } from '@/lib/notification-target';

export function NotificationBell() {
  const [notifications, setNotifications] = useState<NotificationDto[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [busy, setBusy] = useState(false);
  const [initialLoading, setInitialLoading] = useState(true);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(false);
  const { user } = useAppSelector((state) => state.auth);
  const ownerId = user?.id;
  const currentOwnerId = useRef(ownerId);
  const requestSequence = useRef(0);
  useLayoutEffect(() => { currentOwnerId.current = ownerId; requestSequence.current += 1; }, [ownerId]);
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
      setError('Không kết nối được notification-service. Vui lòng thử lại.');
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
    const interval = ownerId ? setInterval(() => void fetchNotifications(ownerId), 60000) : undefined;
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

  const markAsRead = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const requestOwnerId = ownerId;
    if (!requestOwnerId) return;
    try {
      setBusy(true);
      const result = await markNotificationReadAction(id, requestOwnerId);
      if (currentOwnerId.current !== requestOwnerId) return;
      if (result.success) {
        toast('success', 'Đã đánh dấu đã đọc');
      } else {
        toast('error', 'Đánh dấu thất bại', result.message || 'Vui lòng thử lại.');
      }
      await fetchNotifications(requestOwnerId);
    } finally {
      setBusy(false);
    }
  };

  const markAllAsRead = async () => {
    const requestOwnerId = ownerId;
    if (!requestOwnerId) return;
    try {
      setBusy(true);
      const result = await markAllNotificationsReadAction(requestOwnerId);
      if (currentOwnerId.current !== requestOwnerId) return;
      if (result.success) {
        toast('success', 'Đã đánh dấu tất cả là đã đọc');
      } else {
        toast('error', 'Không thể đánh dấu tất cả', result.message || 'Vui lòng thử lại.');
      }
      await fetchNotifications(requestOwnerId);
    } finally {
      setBusy(false);
    }
  };

  const handleNotificationClick = async (notification: NotificationDto) => {
    const requestOwnerId = ownerId;
    if (!requestOwnerId || notification.userId !== requestOwnerId) return;
    if (!notification.readAt) {
      const result = await markNotificationReadAction(notification.id, requestOwnerId);
      if (currentOwnerId.current !== requestOwnerId || result.code === 401 || result.code === 403 || result.code === 409) return;
      if (result.success) {
        await fetchNotifications(requestOwnerId);
      }
    }

    if (currentOwnerId.current !== requestOwnerId) return;
    setOpen(false);
    router.push(resolveNotificationTarget(notification, user?.role));
  };

  return (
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

      <PopoverContent className="w-[min(92vw,24rem)] rounded-2xl border-slate-200 p-0 shadow-xl" align="end" sideOffset={8}>
        <div className="flex items-center justify-between rounded-t-2xl border-b border-slate-100 bg-slate-50/50 px-4 py-3">
          <h4 className="text-sm font-bold text-slate-800">Thông báo</h4>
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
            <div className="flex flex-col gap-2 p-4">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="flex flex-col gap-2 rounded-md border p-4">
                  <div className="flex items-center justify-between">
                    <div className="h-4 w-32 animate-pulse rounded bg-muted"></div>
                    <div className="h-4 w-4 animate-pulse rounded-full bg-muted"></div>
                  </div>
                  <div className="h-3 w-full animate-pulse rounded bg-muted/60"></div>
                  <div className="h-3 w-4/5 animate-pulse rounded bg-muted/60"></div>
                </div>
              ))}
            </div>
          ) : error && !hasStaleNotifications ? (
            <div className="p-4">
              <div className="workspace-state min-h-28 flex-col gap-3">
                <p>{error}</p>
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
            <div className="flex h-32 items-center justify-center text-sm text-muted-foreground">
              Không có thông báo nào.
            </div>
          ) : (
            <div className="flex flex-col py-1">
              {ownerNotifications.map((notification) => (
                <div
                  key={notification.id}
                  className={`group flex cursor-pointer gap-3 px-4 py-3 transition-colors hover:bg-slate-50 ${!notification.readAt ? 'bg-primary/5' : ''}`}
                  onClick={() => void handleNotificationClick(notification)}
                >
                  <div className="mt-1 flex-shrink-0">
                    {!notification.readAt ? (
                      <div className="size-2 rounded-full bg-primary" />
                    ) : (
                      <div className="size-2 rounded-full bg-slate-200" />
                    )}
                  </div>

                  <div className="flex flex-1 flex-col gap-0.5">
                    <div className="flex items-start justify-between gap-2">
                      <p className={`text-sm leading-tight ${!notification.readAt ? 'font-bold text-slate-800' : 'font-semibold text-slate-600'}`}>
                        {notification.title}
                      </p>
                    </div>

                    <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-slate-500">
                      {notification.body}
                    </p>

                    <p className="mt-1.5 text-[10px] font-medium text-slate-400">
                      {formatDistanceToNow(new Date(notification.createdAt), { addSuffix: true, locale: vi })}
                    </p>
                  </div>

                  {!notification.readAt && (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-6 shrink-0 text-slate-400 opacity-0 transition-opacity group-hover:opacity-100 hover:text-primary"
                      onClick={(e) => void markAsRead(notification.id, e)}
                      title="Đánh dấu đã đọc"
                      disabled={busy}
                    >
                      <Check className="size-3.5" />
                    </Button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-b-2xl border-t border-slate-100 bg-slate-50 p-2">
          <Button variant="ghost" size="sm" className="w-full text-xs font-semibold text-slate-500" onClick={() => setOpen(false)}>
            Đóng
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}

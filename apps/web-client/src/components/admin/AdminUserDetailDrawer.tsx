'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import {
  ArrowUpRight,
  KeyRound,
  Lock,
  Mail,
  ShieldCheck,
  Trash2,
  Unlock,
} from 'lucide-react';
import {
  createAdminGrantAction,
  getAdminUser,
  listAdminGrantsAction,
  listAdminUserSessionsAction,
  revokeAdminGrantAction,
  revokeAdminUserSessionAction,
  updateAdminUserCreatorCredential,
  updateAdminUserPassword,
  updateAdminUserStatus,
  type AdminCapabilityGrantDto,
  type AdminUserSessionDto,
} from '@/app/actions/admin/users';
import { getAdminAuditLogsAction } from '@/app/actions/admin/audit';
import { sendDirectAdminNotificationAction } from '@/app/actions/admin/ops';
import type { AdminAuditLogDto, AdminUserDto } from '@/app/actions/admin/types';
import { AdminDataState, AdminDrawer } from '@/components/admin/admin-primitives';
import { AdminReauthDialog } from '@/components/admin/AdminReauthDialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { StatusBadge } from '@/components/ui/status-badge';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/components/ui/toast';
import { cn } from '@/lib/utils';
import { newPasswordSchema, PASSWORD_POLICY_HELP_TEXT } from '@/lib/schemas/auth.schema';

type DrawerTab = 'profile' | 'grants' | 'sessions' | 'notify';

const COMMON_CAPABILITIES = [
  'people.read',
  'people.manage',
  'people.export_pii',
  'people.credential.reset',
  'creator.review',
  'catalog.edit',
  'catalog.review',
  'catalog.publish',
  'catalog.moderate',
  'learning.read',
  'learning.evidence',
  'finance.read',
  'finance.reconcile',
  'finance.refund',
  'finance.payout.review',
  'finance.payout.settle',
  'finance.payout.reveal_bank',
  'config.edit',
  'config.approve',
  'ai.read',
  'ai.config',
  'ai.recovery',
  'support.read',
  'support.manage',
  'notify.send',
  'ops.read',
  'ops.recovery',
  'audit.read',
];

export interface AdminUserDetailDrawerProps {
  userId: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  myCapabilities: string[];
  onUpdated?: () => void;
}

function maskEmail(email: string): string {
  const parts = email.split('@');
  if (parts.length !== 2) return email;
  const [local, domain] = parts;
  if (local.length <= 2) return `${local[0] ?? '*'}***@${domain}`;
  return `${local.slice(0, 2)}***@${domain}`;
}

export function AdminUserDetailDrawer({
  userId,
  open,
  onOpenChange,
  myCapabilities,
  onUpdated,
}: AdminUserDetailDrawerProps) {
  const [tab, setTab] = useState<DrawerTab>('profile');
  const [user, setUser] = useState<AdminUserDto | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwError, setPwError] = useState<string | null>(null);
  const [reauthPwOpen, setReauthPwOpen] = useState(false);

  const [grants, setGrants] = useState<AdminCapabilityGrantDto[]>([]);
  const [grantCap, setGrantCap] = useState('people.read');
  const [grantApprovalRef, setGrantApprovalRef] = useState('');
  const [grantReason, setGrantReason] = useState('');

  const [sessions, setSessions] = useState<AdminUserSessionDto[]>([]);
  const [auditLogs, setAuditLogs] = useState<AdminAuditLogDto[]>([]);

  const [notifyTitle, setNotifyTitle] = useState('');
  const [notifyBody, setNotifyBody] = useState('');
  const [notifyChannel, setNotifyChannel] = useState<'IN_APP' | 'EMAIL' | 'BOTH'>('BOTH');

  const canManagePeople = myCapabilities.includes('people.manage');
  const canGrant = myCapabilities.includes('config.edit');

  const loadAll = useCallback(async (id: string) => {
    setLoading(true);
    setError(null);
    const [uRes, gRes, sRes, aRes] = await Promise.all([
      getAdminUser(id),
      listAdminGrantsAction(id),
      listAdminUserSessionsAction(id),
      getAdminAuditLogsAction({ limit: 20, actorId: id, resourceId: id }),
    ]);

    if (!uRes.success || !uRes.data) {
      setError(uRes.message || 'Không thể tải thông tin tài khoản.');
      setUser(null);
    } else {
      setUser(uRes.data);
    }
    setGrants(Array.isArray(gRes.success && gRes.data ? gRes.data.items : null) ? gRes.data!.items : []);
    setSessions(Array.isArray(sRes.success && sRes.data ? sRes.data.items : null) ? sRes.data!.items : []);
    const logItems = Array.isArray(aRes.success && aRes.data ? aRes.data.items : null) ? aRes.data!.items : [];
    setAuditLogs(logItems.slice(0, 15));
    setLoading(false);
  }, []);

  useEffect(() => {
    if (open && userId) {
      setTab('profile');
      setNewPassword('');
      setConfirmPassword('');
      setPwError(null);
      setReauthPwOpen(false);
      setGrantApprovalRef('');
      setGrantReason('');
      setNotifyTitle('');
      setNotifyBody('');
      void loadAll(userId);
    }
  }, [open, userId, loadAll]);

  async function handleToggleStatus() {
    if (!user) return;
    setBusy(true);
    const nextStatus = user.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE';
    const res = await updateAdminUserStatus(user.id, nextStatus);
    setBusy(false);
    if (!res.success || !res.data) {
      toast('error', 'Không thể cập nhật trạng thái', res.message);
      return;
    }
    setUser(res.data);
    toast('success', nextStatus === 'ACTIVE' ? 'Đã mở khóa tài khoản.' : 'Đã khóa tạm thời tài khoản.');
    onUpdated?.();
  }

  async function handleCreatorCredential(status: 'ACTIVE' | 'REVOKED') {
    if (!user) return;
    setBusy(true);
    const res = await updateAdminUserCreatorCredential(user.id, status, `Điều chỉnh quyền Creator (${status}) bởi Admin`);
    setBusy(false);
    if (!res.success) {
      toast('error', 'Không thể cập nhật quyền Creator', res.message);
      return;
    }
    toast('success', status === 'ACTIVE' ? 'Đã cấp quyền Creator.' : 'Đã thu hồi quyền Creator.');
    await loadAll(user.id);
    onUpdated?.();
  }

  function startPasswordReset() {
    const parsed = newPasswordSchema.safeParse(newPassword);
    if (!parsed.success) {
      setPwError(parsed.error.issues[0]?.message || PASSWORD_POLICY_HELP_TEXT);
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwError('Mật khẩu xác nhận không khớp.');
      return;
    }
    setPwError(null);
    setReauthPwOpen(true);
  }

  async function handleGrantCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user) return;
    const cleanRef = grantApprovalRef.trim();
    const cleanReason = grantReason.trim();
    if (cleanRef.length < 3) {
      toast('error', 'Thiếu mã tham chiếu duyệt BO', 'Vui lòng nhập mã tham chiếu duyệt hợp lệ (tối thiểu 3 ký tự).');
      return;
    }
    if (cleanReason.length < 5) {
      toast('error', 'Thiếu lý do cấp quyền', 'Nhập lý do tối thiểu 5 ký tự.');
      return;
    }
    setBusy(true);
    const res = await createAdminGrantAction({
      granteeId: user.id,
      capability: grantCap,
      scope: 'GLOBAL',
      approvalRef: cleanRef,
      reason: cleanReason,
    });
    setBusy(false);
    if (!res.success) {
      toast('error', 'Không thể cấp quyền', res.message);
      return;
    }
    setGrantReason('');
    setGrantApprovalRef('');
    toast('success', `Đã cấp quyền ${grantCap}.`);
    await loadAll(user.id);
  }

  async function handleGrantRevoke(grantId: string) {
    if (!user) return;
    setBusy(true);
    const res = await revokeAdminGrantAction(grantId, 'Thu hồi từ hồ sơ quyền Admin');
    setBusy(false);
    if (!res.success) {
      toast('error', 'Không thể thu hồi quyền', res.message);
      return;
    }
    toast('success', 'Đã thu hồi quyền.');
    await loadAll(user.id);
  }

  async function handleRevokeSession(sessionId: string) {
    if (!user) return;
    setBusy(true);
    const res = await revokeAdminUserSessionAction(user.id, sessionId, 'Thu hồi phiên đăng nhập bởi Admin');
    setBusy(false);
    if (!res.success) {
      toast('error', 'Không thể thu hồi phiên', res.message);
      return;
    }
    toast('success', 'Đã thu hồi phiên đăng nhập.');
    await loadAll(user.id);
  }

  async function handleSendDirectNotify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user) return;
    if (notifyTitle.trim().length < 2 || notifyBody.trim().length < 4) {
      toast('error', 'Thiếu nội dung thông báo', 'Nhập tiêu đề và nội dung hợp lệ.');
      return;
    }
    setBusy(true);
    const res = await sendDirectAdminNotificationAction({
      recipientUserId: user.id,
      title: notifyTitle.trim(),
      body: notifyBody.trim(),
      channel: notifyChannel,
    });
    setBusy(false);
    if (!res.success) {
      toast('error', 'Không thể gửi thông báo', res.message || 'Vui lòng thử lại.');
      return;
    }
    setNotifyTitle('');
    setNotifyBody('');
    const outcome = res.data?.emailOutcome;
    if (outcome === 'DELIVERY_FAILED') {
      toast('error', 'Email chưa gửi được', 'Thông báo trong ứng dụng đã được gửi nhưng gửi email thất bại.');
    } else if (outcome === 'DISABLED_BY_CONFIG') {
      toast('success', 'Đã gửi thông báo trong ứng dụng', 'Kênh email hiện đang tắt theo cấu hình hệ thống.');
    } else if (outcome === 'SENT') {
      toast('success', 'Đã gửi thông báo qua ứng dụng & email.');
    } else {
      toast('success', 'Đã gửi thông báo trực tiếp tới người dùng.');
    }
  }

  const displayName = user?.name || user?.fullName || user?.username || (user ? maskEmail(user.email) : 'Tài khoản');

  return (
    <>
      <AdminDrawer
        open={open}
        onOpenChange={onOpenChange}
        title={displayName}
        subtitle={user ? maskEmail(user.email) : undefined}
        entityId={user?.id}
        headerActions={
          user && (
            <Link href={`/admin/users/${encodeURIComponent(user.id)}`}>
              <Button size="sm" variant="outline" className="gap-1 text-xs">
                Trang đầy đủ
                <ArrowUpRight className="size-3.5" aria-hidden="true" />
              </Button>
            </Link>
          )
        }
      >
        <AdminDataState loading={loading} error={error}>
          {user && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge status={user.role} size="sm" />
                <StatusBadge status={user.status} size="sm" />
                <span className="text-xs text-muted-foreground">
                  Tạo ngày {new Date(user.createdAt).toLocaleDateString('vi-VN')}
                </span>
              </div>

              <div className="flex flex-wrap gap-1.5 border-b border-border/70 pb-2.5">
                {(
                  [
                    { id: 'profile', label: 'Hồ sơ & Bảo mật' },
                    ...(user.role === 'ADMIN'
                      ? [{ id: 'grants' as const, label: `Quyền tác nghiệp (${grants.filter((g) => !g.revokedAt).length})` }]
                      : []),
                    { id: 'sessions', label: `Phiên (${sessions.filter((s) => !s.revokedAt).length})` },
                    { id: 'notify', label: 'Gửi Email / Thông báo' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTab(item.id)}
                    className={cn(
                      'rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors',
                      tab === item.id ? 'bg-primary text-primary-foreground' : 'bg-muted/60 text-muted-foreground hover:text-foreground',
                    )}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              {tab === 'profile' && (
                <div className="space-y-4 text-xs">
                  {user.role === 'ADMIN' ? (
                    <div className="rounded-xl border border-primary/25 bg-primary/5 p-3 text-foreground">
                      Tài khoản Admin được bảo vệ khỏi thao tác khóa/đổi mật khẩu chéo từ giao diện người dùng thông thường.
                    </div>
                  ) : (
                    canManagePeople && (
                      <>
                        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/70 p-3.5">
                          <div>
                            <p className="font-semibold">Trạng thái truy cập</p>
                            <p className="text-muted-foreground">Khóa hoặc khôi phục quyền đăng nhập của tài khoản.</p>
                          </div>
                          <Button
                            type="button"
                            size="sm"
                            variant={user.status === 'ACTIVE' ? 'destructive' : 'default'}
                            disabled={busy}
                            onClick={() => void handleToggleStatus()}
                          >
                            {user.status === 'ACTIVE' ? (
                              <>
                                <Lock className="mr-1.5 size-3.5" aria-hidden="true" />
                                Khóa tài khoản
                              </>
                            ) : (
                              <>
                                <Unlock className="mr-1.5 size-3.5" aria-hidden="true" />
                                Mở khóa
                              </>
                            )}
                          </Button>
                        </div>

                        {user.role === 'CREATOR' && (
                          <div className="space-y-2.5 rounded-xl border border-border/70 p-3.5">
                            <p className="font-semibold">Quyền Creator</p>
                            <p className="text-muted-foreground">
                              Quản lý chứng chỉ xuất bản nội dung của tài khoản Creator này.
                            </p>
                            <div className="flex flex-wrap gap-2">
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={busy}
                                onClick={() => void handleCreatorCredential('ACTIVE')}
                              >
                                Cấp quyền Creator
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={busy}
                                onClick={() => void handleCreatorCredential('REVOKED')}
                              >
                                Thu hồi quyền Creator
                              </Button>
                            </div>
                          </div>
                        )}

                        <div className="space-y-2.5 rounded-xl border border-border/70 p-3.5">
                          <div className="flex items-center gap-1.5 font-semibold">
                            <KeyRound className="size-3.5 text-primary" aria-hidden="true" />
                            Đặt lại mật khẩu an toàn (Re-auth + Audit)
                          </div>
                          <p className="text-muted-foreground">{PASSWORD_POLICY_HELP_TEXT}</p>
                          <div className="grid gap-2 sm:grid-cols-2">
                            <Input
                              type="password"
                              value={newPassword}
                              onChange={(e) => setNewPassword(e.target.value)}
                              placeholder="Mật khẩu mới"
                            />
                            <Input
                              type="password"
                              value={confirmPassword}
                              onChange={(e) => setConfirmPassword(e.target.value)}
                              placeholder="Nhập lại mật khẩu mới"
                            />
                          </div>
                          {pwError && <p className="text-destructive">{pwError}</p>}
                          <Button type="button" size="sm" onClick={startPasswordReset} disabled={busy}>
                            Tiếp tục xác thực & đặt lại
                          </Button>
                        </div>
                      </>
                    )
                  )}
                </div>
              )}

              {tab === 'grants' && user.role === 'ADMIN' && (
                <div className="space-y-4 text-xs">
                  {canGrant && (
                    <form onSubmit={handleGrantCreate} className="space-y-2.5 rounded-xl border border-border/70 p-3.5">
                      <p className="font-semibold flex items-center gap-1.5">
                        <ShieldCheck className="size-3.5 text-primary" aria-hidden="true" />
                        Cấp quyền thao tác (không tự cấp cho chính mình)
                      </p>
                      <div className="grid gap-2 sm:grid-cols-2">
                        <Select value={grantCap} onChange={(e) => setGrantCap(e.target.value)}>
                          {COMMON_CAPABILITIES.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </Select>
                        <Input
                          value={grantApprovalRef}
                          onChange={(e) => setGrantApprovalRef(e.target.value)}
                          placeholder="Mã tham chiếu duyệt BO (bắt buộc)..."
                        />
                        <Input
                          value={grantReason}
                          onChange={(e) => setGrantReason(e.target.value)}
                          placeholder="Lý do cấp quyền..."
                          className="sm:col-span-2"
                        />
                      </div>
                      <Button type="submit" size="sm" disabled={busy}>
                        Cấp quyền
                      </Button>
                    </form>
                  )}

                  {grants.length === 0 ? (
                    <p className="text-muted-foreground">Chưa có capability grant nào được ghi nhận.</p>
                  ) : (
                    <div className="space-y-2">
                      {grants.map((g) => (
                        <div key={g.id} className="flex items-center justify-between gap-2 rounded-xl border border-border/70 p-3">
                          <div>
                            <p className="font-mono font-semibold">{g.capability}</p>
                            <p className="text-muted-foreground">
                              {g.revokedAt ? 'Đã thu hồi' : `Hiệu lực · cấp bởi ${g.grantedBy}`}
                            </p>
                          </div>
                          {!g.revokedAt && canGrant && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={busy}
                              onClick={() => void handleGrantRevoke(g.id)}
                            >
                              <Trash2 className="mr-1 size-3 text-destructive" aria-hidden="true" />
                              Thu hồi
                            </Button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {tab === 'sessions' && (
                <div className="space-y-4 text-xs">
                  <div className="space-y-2">
                    <p className="font-semibold">Phiên đăng nhập ({sessions.length})</p>
                    {sessions.length === 0 ? (
                      <p className="text-muted-foreground">Không có phiên đăng nhập nào.</p>
                    ) : (
                      sessions.map((s) => (
                        <div key={s.id} className="flex items-center justify-between gap-2 rounded-xl border border-border/70 p-2.5">
                          <div>
                            <p className="font-mono">{s.id}</p>
                            <p className="text-muted-foreground">
                              Tạo: {new Date(s.createdAt).toLocaleString('vi-VN')} · Hết hạn: {new Date(s.expiresAt).toLocaleString('vi-VN')}
                            </p>
                          </div>
                          {s.revokedAt ? (
                            <Badge variant="outline">Đã thu hồi</Badge>
                          ) : (
                            canManagePeople && (
                              <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => void handleRevokeSession(s.id)}>
                                Thu hồi phiên
                              </Button>
                            )
                          )}
                        </div>
                      ))
                    )}
                  </div>

                  <div className="space-y-2 border-t border-border/70 pt-3">
                    <p className="font-semibold">Nhật ký thao tác gần đây ({auditLogs.length})</p>
                    {auditLogs.slice(0, 8).map((log) => (
                      <div key={log.id} className="rounded-xl border border-border/60 p-2.5">
                        <p className="font-semibold">{log.action}</p>
                        <p className="text-muted-foreground">{new Date(log.createdAt).toLocaleString('vi-VN')}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {tab === 'notify' && (
                <form onSubmit={handleSendDirectNotify} className="space-y-3 text-xs">
                  <div className="flex items-center gap-1.5 font-semibold text-foreground">
                    <Mail className="size-3.5 text-primary" aria-hidden="true" />
                    Gửi thông báo & email trực tiếp qua Notification Service
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="direct-notify-channel">Kênh gửi</Label>
                    <Select
                      id="direct-notify-channel"
                      value={notifyChannel}
                      onChange={(e) => setNotifyChannel(e.target.value as 'IN_APP' | 'EMAIL' | 'BOTH')}
                    >
                      <option value="BOTH">Cả In-App & Email</option>
                      <option value="EMAIL">Chỉ Email</option>
                      <option value="IN_APP">Chỉ In-App</option>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="direct-notify-title">Tiêu đề</Label>
                    <Input
                      id="direct-notify-title"
                      value={notifyTitle}
                      onChange={(e) => setNotifyTitle(e.target.value)}
                      placeholder="Thông báo từ đội ngũ NexEdu..."
                      required
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="direct-notify-body">Nội dung</Label>
                    <Textarea
                      id="direct-notify-body"
                      value={notifyBody}
                      onChange={(e) => setNotifyBody(e.target.value)}
                      placeholder="Nội dung chi tiết gửi tới tài khoản này..."
                      required
                    />
                  </div>
                  <Button type="submit" size="sm" disabled={busy}>
                    {busy ? 'Đang gửi...' : 'Gửi thông báo trực tiếp'}
                  </Button>
                </form>
              )}
            </div>
          )}
        </AdminDataState>
      </AdminDrawer>

      <AdminReauthDialog
        open={reauthPwOpen}
        onOpenChange={setReauthPwOpen}
        actionTitle="Xác thực đặt lại mật khẩu"
        operation="USER_PASSWORD_RESET"
        targetId={user?.id ?? ''}
        getPayload={({ reason }) => ({ userId: user?.id ?? '', reason })}
        requireReason
        confirmLabel="Xác nhận đặt lại mật khẩu"
        onVerified={async ({ reauthToken, reason }) => {
          if (!user) return false;
          const res = await updateAdminUserPassword(user.id, {
            password: newPassword,
            reason,
            reauthToken,
          });
          if (!res.success) {
            toast('error', 'Không thể đặt lại mật khẩu', res.message);
            return false;
          }
          setNewPassword('');
          setConfirmPassword('');
          toast('success', 'Đã đặt lại mật khẩu và thu hồi toàn bộ phiên đăng nhập cũ.');
          await loadAll(user.id);
          return true;
        }}
      />
    </>
  );
}

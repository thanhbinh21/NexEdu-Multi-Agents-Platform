'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { scheduleTask } from '@/lib/schedule-task';
import { Database, Percent, RotateCcw, Settings2 } from 'lucide-react';
import { PageHeader } from '@/components/ui/page-header';
import { MetricCard } from '@/components/ui/metric-card';
import { LoadingState } from '@/components/ui/empty-state';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { getAdminCommercialPolicyAction, getAdminSystemConfigsAction, type AdminCommercialPolicyDto } from '@/app/actions/admin/ops';
import type { AdminSystemConfigDto } from '@/app/actions/admin';

type StoredSetting = { key: string; label: string };
type StoredGroup = { id: string; title: string; settings: StoredSetting[] };

const STORED_GROUPS: StoredGroup[] = [
  { id: 'payout', title: 'Bản ghi payout trong Auth SystemConfig', settings: [
    { key: 'payout_min_amount_vnd', label: 'Số tiền rút tối thiểu' },
    { key: 'payout_processing_days', label: 'Thời gian xử lý payout' },
    { key: 'payout_auto_approve_enabled', label: 'Tự động duyệt payout' },
  ] },
  { id: 'payment', title: 'Bản ghi thanh toán trong Auth SystemConfig', settings: [
    { key: 'payment_provider', label: 'Cổng thanh toán mặc định' },
    { key: 'sepay_enabled', label: 'Bật SePay' },
    { key: 'order_pending_minutes', label: 'Thời hạn đơn chờ thanh toán' },
  ] },
  { id: 'notification', title: 'Bản ghi thông báo trong Auth SystemConfig', settings: [
    { key: 'email_notifications_enabled', label: 'Gửi email hệ thống' },
    { key: 'admin_alert_email', label: 'Email nhận cảnh báo admin' },
  ] },
  { id: 'security', title: 'Bản ghi bảo mật trong Auth SystemConfig', settings: [
    { key: 'max_login_attempts', label: 'Số lần đăng nhập sai tối đa' },
    { key: 'session_max_age_days', label: 'Thời hạn phiên đăng nhập' },
    { key: 'admin_ip_allowlist', label: 'Danh sách IP admin' },
  ] },
];

function formatStoredValue(value: unknown): string {
  if (value === null || value === undefined) return 'Không có giá trị';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return JSON.stringify(value);
}

export default function AdminSystemConfigPage() {
  const [configs, setConfigs] = useState<AdminSystemConfigDto[]>([]);
  const [commercialPolicy, setCommercialPolicy] = useState<AdminCommercialPolicyDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [configError, setConfigError] = useState('');
  const [policyError, setPolicyError] = useState('');

  const loadConfigs = useCallback(async () => {
    setLoading(true);
    setConfigError('');
    setPolicyError('');
    setConfigs([]);
    setCommercialPolicy(null);
    try {
      const [configResult, policyResult] = await Promise.all([
        getAdminSystemConfigsAction(),
        getAdminCommercialPolicyAction(),
      ]);
      if (configResult.success && configResult.data) setConfigs(configResult.data);
      else setConfigError(configResult.message || 'Không thể tải bản ghi Auth SystemConfig.');
      if (policyResult.success) setCommercialPolicy(policyResult.data ?? null);
      else setPolicyError(policyResult.message || 'Không thể tải chính sách thương mại từ Payment owner.');
    } catch {
      setConfigError('Không thể kết nối để tải trạng thái cấu hình.');
      setPolicyError('Không thể kết nối tới Payment owner.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => scheduleTask(() => void loadConfigs()), [loadConfigs]);

  const configMap = useMemo(() => new Map(configs.map((item) => [item.key, item])), [configs]);
  const knownStoredCount = STORED_GROUPS.flatMap((group) => group.settings).filter((setting) => configMap.has(setting.key)).length;
  const knownSettingCount = STORED_GROUPS.reduce((total, group) => total + group.settings.length, 0);

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Hệ thống"
        title="Trạng thái cấu hình"
        description="Các bản ghi Auth SystemConfig chỉ phản ánh dữ liệu đã lưu. Chính sách thương mại đang hoạt động được đọc riêng từ Payment owner."
        variant="workspace"
        actions={
          <Button variant="outline" className="gap-2 rounded-xl bg-white/70 font-semibold shadow-xs" onClick={() => void loadConfigs()} disabled={loading}>
            <RotateCcw className={`size-4 ${loading ? 'animate-spin' : ''}`} />
            Tải lại
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <MetricCard label="Bản ghi Auth đã lưu" value={loading ? '...' : `${knownStoredCount}/${knownSettingCount}`} hint="Không đồng nghĩa với hiệu lực runtime" icon={<Database className="size-5" />} tone="default" />
        <MetricCard label="Chính sách Payment" value={loading ? '...' : commercialPolicy ? commercialPolicy.version : 'Chưa có'} hint="Nguồn chuẩn do Payment owner quản lý" icon={<Percent className="size-5" />} tone="primary" />
        <MetricCard label="Cấu hình có thể chỉnh tại đây" value="0" hint="Auth SystemConfig chưa có runtime consumer" icon={<Settings2 className="size-5" />} tone="default" />
      </div>

      {loading ? <LoadingState title="Đang tải trạng thái cấu hình..." /> : (
        <>
          <Card className="glass-panel rounded-2xl border-white/70">
            <CardHeader className="border-b border-white/50 pb-4">
              <CardTitle className="text-base font-bold">Chính sách thương mại đang hoạt động</CardTitle>
              <CardDescription className="text-xs">Giá trị đọc trực tiếp từ Payment owner. Auth SystemConfig không thể thay đổi phí hoặc tỷ lệ chia sẻ.</CardDescription>
            </CardHeader>
            <CardContent className="pt-5">
              {policyError ? (
                <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">{policyError}</p>
              ) : commercialPolicy ? (
                <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="rounded-xl border border-white/70 bg-white/60 p-4"><dt className="text-xs text-muted-foreground">Phiên bản</dt><dd className="mt-1 font-bold">{commercialPolicy.version}</dd></div>
                  <div className="rounded-xl border border-white/70 bg-white/60 p-4"><dt className="text-xs text-muted-foreground">Phí nền tảng</dt><dd className="mt-1 font-bold">{(commercialPolicy.platformFeePct * 100).toFixed(2)}%</dd></div>
                  <div className="rounded-xl border border-white/70 bg-white/60 p-4"><dt className="text-xs text-muted-foreground">Creator nhận</dt><dd className="mt-1 font-bold">{(commercialPolicy.revenueSharePct * 100).toFixed(2)}%</dd></div>
                  <div className="rounded-xl border border-white/70 bg-white/60 p-4"><dt className="text-xs text-muted-foreground">Hiệu lực từ</dt><dd className="mt-1 font-bold">{new Date(commercialPolicy.effectiveFrom).toLocaleString('vi-VN')}</dd></div>
                </dl>
              ) : <p className="text-sm text-muted-foreground">Payment owner chưa trả về chính sách đang hoạt động.</p>}
            </CardContent>
          </Card>

          {configError && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">{configError}</p>}
          {STORED_GROUPS.map((group) => (
            <Card key={group.id} className="glass-panel rounded-2xl border-white/70">
              <CardHeader className="border-b border-white/50 pb-4">
                <CardTitle className="text-base font-bold">{group.title}</CardTitle>
                <CardDescription className="text-xs">Đang đọc từ Auth SystemConfig. Source hiện tại không có service runtime áp dụng những key này; giá trị chỉ được giữ để đối chiếu lịch sử.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 pt-5">
                {group.settings.map((setting) => {
                  const stored = configMap.get(setting.key);
                  return (
                    <div key={setting.key} className="grid gap-2 rounded-xl border border-white/70 bg-white/50 p-4 sm:grid-cols-[minmax(0,1fr)_minmax(180px,320px)] sm:items-center">
                      <div>
                        <h3 className="text-sm font-bold">{setting.label}</h3>
                        <p className="mt-1 font-mono text-[11px] text-muted-foreground">{setting.key}</p>
                      </div>
                      <p className="break-words text-sm font-semibold text-muted-foreground">{stored ? formatStoredValue(stored.value) : 'Chưa có bản ghi'}</p>
                    </div>
                  );
                })}
              </CardContent>
            </Card>
          ))}
        </>
      )}
    </div>
  );
}

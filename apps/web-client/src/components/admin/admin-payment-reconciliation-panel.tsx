'use client';

import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, RefreshCw, ShieldCheck, WalletCards } from 'lucide-react';
import {
  documentExpectedReconciliationFindingAction,
  getAdminReconciliationFindingsAction,
  repairAdminReconciliationFindingAction,
  scanAdminReconciliationAction,
  verifyAdminReconciliationFindingAction,
} from '@/app/actions/admin';
import type {
  AdminReconciliationFindingDto,
  AdminReconciliationScanDto,
  ReconciliationFindingStatusFilter,
} from '@/app/actions/admin/reconciliation';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState, LoadingState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { StatusBadge } from '@/components/ui/status-badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { scheduleTask } from '@/lib/schedule-task';

const STATUS_FILTERS: Array<{ value: ReconciliationFindingStatusFilter; label: string }> = [
  { value: 'OPEN', label: 'Đang mở (OPEN)' },
  { value: 'RESOLVED', label: 'Đã xử lý / Ghi nhận' },
  { value: 'VERIFIED', label: 'Đã xác minh (VERIFIED)' },
  { value: 'ALL', label: 'Tất cả' },
];

const REPAIRABLE_CLASSIFICATIONS = new Set([
  'MISSING_CREATOR_EARNING',
  'MISSING_ENROLLMENT',
  'MISSING_ENROLLMENT_SIGNAL',
]);

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function textValue(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function amountValue(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim()) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function formatVnd(value: number | null): string {
  return value === null ? '—' : `${new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 }).format(value)} đ`;
}

function severityVariant(severity: string): 'danger' | 'warning' | 'outline' {
  if (severity === 'CRITICAL' || severity === 'HIGH') return 'danger';
  if (severity === 'MEDIUM') return 'warning';
  return 'outline';
}

function findingLabel(classification: string): string {
  if (classification === 'MISSING_CREATOR_EARNING') return 'Đơn đã thanh toán nhưng thiếu doanh thu Creator';
  if (classification === 'CREATOR_EARNING_MISMATCH') return 'Khoản doanh thu không khớp tỷ lệ/snapshot đơn hàng';
  if (classification === 'ORPHAN_CREATOR_EARNING') return 'Khoản doanh thu mồ côi (không tìm thấy đơn hàng gốc)';
  if (classification === 'REFUNDED_ORDER_ACTIVE_EARNING') return 'Đơn đã hoàn tiền nhưng doanh thu vẫn đang hiệu lực';
  if (classification === 'MISSING_ENROLLMENT') return 'Thiếu quyền học';
  if (classification === 'MISSING_ENROLLMENT_SIGNAL') return 'Thiếu cập nhật ghi danh';
  if (classification === 'MISSING_PATH_MANIFEST' || classification === 'MISSING_PATH_ENTITLEMENT') return 'Thiếu quyền học lộ trình';
  if (classification === 'PATH_MANIFEST_MISMATCH') return 'Quyền học lộ trình không khớp đơn hàng';
  if (classification === 'REFUNDED_PATH_WITH_ACTIVE_ENTITLEMENT') return 'Đơn hoàn tiền vẫn còn quyền học lộ trình';
  if (classification === 'REFUNDED_WITH_ACTIVE_ENTITLEMENT') return 'Đơn hoàn tiền vẫn còn quyền học';
  if (classification === 'ENROLLMENT_PAYMENT_MISMATCH') return 'Quyền học không khớp đơn hàng';
  if (classification === 'ENROLLMENT_SIGNAL_MISMATCH') return 'Dữ liệu ghi danh không khớp';
  if (classification.startsWith('EXPECTED_')) return 'Ngoại lệ đã xác nhận theo chính sách';
  return 'Cần kiểm tra dữ liệu đơn hàng';
}

function guidanceText(classification: string): string {
  if (classification === 'ORPHAN_CREATOR_EARNING') {
    return 'Kiểm tra nguồn tạo khoản doanh thu mồ côi trong Payment DB và xử lý dọn/đối soát trước khi quét lại.';
  }
  if (classification === 'CREATOR_EARNING_MISMATCH') {
    return 'Kiểm tra phép chia gross = platformFee + netAmount và tỷ lệ hoa hồng của đơn gốc; đối soát lại sau khi sửa.';
  }
  if (classification === 'REFUNDED_ORDER_ACTIVE_EARNING') {
    return 'Kiểm tra trạng thái thu hồi doanh thu (REFUNDED) hoặc phân bổ chi trả liên quan tới đơn hoàn tiền này.';
  }
  return 'Kiểm tra dữ liệu tại bộ phận sở hữu rồi quét lại để xác nhận.';
}

export function AdminPaymentReconciliationPanel() {
  const [statusFilter, setStatusFilter] = useState<ReconciliationFindingStatusFilter>('OPEN');
  const [findings, setFindings] = useState<AdminReconciliationFindingDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [scanning, setScanning] = useState(false);
  const [busyFindingId, setBusyFindingId] = useState<string | null>(null);
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [lastScan, setLastScan] = useState<AdminReconciliationScanDto['summary'] | null>(null);

  const loadFindings = useCallback(async (nextStatus = statusFilter) => {
    setLoading(true);
    try {
      const result = await getAdminReconciliationFindingsAction({ status: nextStatus, limit: 100 });
      if (result.success && Array.isArray(result.data)) {
        setFindings(result.data);
        setError('');
      } else {
        setError(result.message || 'Không tải được danh sách đối soát. Hãy thử tải lại.');
      }
    } catch {
      setError('Không tải được danh sách đối soát. Hãy thử tải lại.');
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    return scheduleTask(() => void loadFindings(statusFilter));
  }, [loadFindings, statusFilter]);

  async function runScan() {
    setScanning(true);
    setError('');
    setStatusMessage('');
    try {
      const result = await scanAdminReconciliationAction();
      if (!result.success || !result.data) {
        setError(result.message || 'Chưa quét được dữ liệu đối soát. Hãy thử lại.');
        return;
      }
      setLastScan(result.data.summary);
      setStatusMessage(
        `Lần quét này ghi nhận ${result.data.summary.activeFindings} mục đang mở trong ${result.data.summary.checkedOrders} đơn và ${result.data.summary.checkedCreatorEarnings} khoản doanh thu.`,
      );
      await loadFindings(statusFilter);
    } catch {
      setError('Chưa quét được dữ liệu đối soát. Hãy thử lại.');
    } finally {
      setScanning(false);
    }
  }

  async function repairOwnerFinding(finding: AdminReconciliationFindingDto) {
    const reason = reasons[finding.id]?.trim() ?? '';
    if (reason.length < 5 || busyFindingId) return;
    setBusyFindingId(finding.id);
    setError('');
    setStatusMessage('');
    try {
      const result = await repairAdminReconciliationFindingAction(finding.id, reason);
      if (!result.success || !result.data) {
        setError(result.message || 'Chưa khôi phục được dữ liệu tại owner. Hãy tải lại danh sách để kiểm tra trạng thái.');
        return;
      }
      if (result.data.verification?.verified === true) {
        setStatusMessage('Đã thực thi khôi phục tại owner và xác nhận lại trạng thái đối soát.');
        setReasons((current) => ({ ...current, [finding.id]: '' }));
      } else {
        setStatusMessage('Đã gửi yêu cầu khôi phục. Lần quét này chưa xác nhận được kết quả cho mục đã chọn.');
      }
      await loadFindings(statusFilter);
    } catch {
      setError('Chưa khôi phục được dữ liệu tại owner. Hãy tải lại danh sách để kiểm tra trạng thái.');
    } finally {
      setBusyFindingId(null);
    }
  }

  async function documentExpectedFinding(finding: AdminReconciliationFindingDto) {
    const reason = reasons[finding.id]?.trim() ?? '';
    if (reason.length < 5 || busyFindingId) return;
    setBusyFindingId(finding.id);
    setError('');
    setStatusMessage('');
    try {
      const result = await documentExpectedReconciliationFindingAction(finding.id, reason);
      if (!result.success || !result.data) {
        setError(result.message || 'Chưa ghi nhận được ngoại lệ hợp lệ.');
        return;
      }
      setStatusMessage('Đã ghi nhận ngoại lệ theo chính sách và lưu lịch sử kiểm tra.');
      setReasons((current) => ({ ...current, [finding.id]: '' }));
      await loadFindings(statusFilter);
    } catch {
      setError('Chưa ghi nhận được ngoại lệ hợp lệ.');
    } finally {
      setBusyFindingId(null);
    }
  }

  async function verifyFinding(finding: AdminReconciliationFindingDto) {
    if (busyFindingId) return;
    setBusyFindingId(finding.id);
    setError('');
    setStatusMessage('');
    try {
      const result = await verifyAdminReconciliationFindingAction(finding.id);
      if (!result.success || !result.data) {
        setError(result.message || 'Chưa kiểm tra lại được mục đối soát.');
        return;
      }
      setLastScan(result.data.scan);
      await loadFindings(statusFilter);
      if (result.data.verification?.verified === true && result.data.current?.status === 'VERIFIED') {
        setStatusMessage('Đã xác minh mục đối soát này trong lần quét vừa rồi.');
      } else {
        setError(result.data.verification?.reason === 'OUTSIDE_SCAN'
          ? 'Mục này chưa được xác minh trong phạm vi quét vừa rồi.'
          : 'Chưa xác minh được mục này. Hãy kiểm tra lại dữ liệu và trạng thái mới nhất.');
      }
    } catch {
      setError('Chưa kiểm tra lại được mục đối soát.');
    } finally {
      setBusyFindingId(null);
    }
  }

  return (
    <Card className="glass-panel rounded-2xl border-white/70">
      <CardHeader className="flex flex-col gap-3 border-b border-white/50 pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <CardTitle className="text-base font-bold text-foreground">Đối soát đơn hàng và doanh thu Creator</CardTitle>
          <p className="mt-1 text-xs text-muted-foreground">
            Đối chiếu thanh toán với quyền học, ghi danh và sổ doanh thu. Hỗ trợ lọc trạng thái, khôi phục owner và xác minh lại.
          </p>
        </div>
        <Button variant="outline" size="sm" disabled={scanning || loading} onClick={() => void runScan()}>
          <RefreshCw className={`mr-1 size-3.5 ${scanning ? 'animate-spin' : ''}`} />
          {scanning ? 'Đang quét...' : 'Quét đối soát'}
        </Button>
      </CardHeader>
      <CardContent className="space-y-4 pt-5">
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Lọc trạng thái mục đối soát">
          {STATUS_FILTERS.map((item) => (
            <button
              key={item.value}
              type="button"
              aria-pressed={statusFilter === item.value}
              onClick={() => setStatusFilter(item.value)}
              className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
                statusFilter === item.value
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {lastScan && (
          <p className="text-xs text-muted-foreground" role="status">
            Lần quét gần nhất: {new Date(lastScan.checkedAt).toLocaleString('vi-VN')} · {lastScan.checkedOrders} đơn · {lastScan.checkedCreatorEarnings} khoản doanh thu.
            {lastScan.truncated && <strong> Chỉ quét tối đa {lastScan.effectiveLimit} đơn. Vẫn còn đơn chưa kiểm tra.</strong>}
          </p>
        )}
        {statusMessage && <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800" role="status">{statusMessage}</p>}
        {error && (
          <div className="flex items-center justify-between gap-3 rounded-lg border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm text-destructive" role="alert">
            <span>{error}</span>
            <Button variant="outline" size="sm" onClick={() => void loadFindings(statusFilter)}>Tải lại</Button>
          </div>
        )}

        {loading ? (
          <LoadingState title="Đang tải danh sách đối soát..." />
        ) : findings.length === 0 ? (
          <EmptyState
            icon={WalletCards}
            compact
            title="Không có mục đối soát phù hợp"
            description="Thử chuyển bộ lọc trạng thái hoặc chạy quét đối soát để kiểm tra dữ liệu mới nhất."
          />
        ) : (
          <div className="overflow-x-auto rounded-xl border border-white/70">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Đối tượng & Chứng từ</TableHead>
                  <TableHead>Phân loại & Mức độ</TableHead>
                  <TableHead>Số liệu snapshot</TableHead>
                  <TableHead className="min-w-72">Thao tác</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {findings.map((finding) => {
                  const payment = asRecord(finding.snapshot.payment);
                  const expected = asRecord(finding.snapshot.expected);
                  const earning = asRecord(finding.snapshot.earning);
                  const enrollment = asRecord(finding.snapshot.enrollment);
                  const paymentId = textValue(payment.id) || textValue(earning.orderId);
                  const earningId = textValue(earning.id);
                  const paymentAmount = amountValue(payment.amount);
                  const expectedNet = amountValue(expected.netAmount);
                  const actualGross = amountValue(earning.grossAmount);
                  const actualFee = amountValue(earning.platformFee);
                  const actualNet = amountValue(earning.netAmount);

                  const isOpen = finding.status === 'OPEN';
                  const isRepairable = isOpen && REPAIRABLE_CLASSIFICATIONS.has(finding.classification);
                  const isDocumentable = isOpen && finding.classification.startsWith('EXPECTED_');
                  const isVerifiable = ['RESOLVED', 'CLEARED', 'DOCUMENTED'].includes(finding.status);
                  const reasonValue = reasons[finding.id] ?? '';

                  return (
                    <TableRow key={finding.id}>
                      <TableCell className="align-top text-xs">
                        <div className="space-y-1">
                          <p className="font-mono font-semibold text-foreground" title={paymentId || finding.id}>
                            Đơn: {paymentId ? `${paymentId.slice(0, 12)}…` : 'Không có'}
                          </p>
                          {earningId && (
                            <p className="font-mono text-[11px] text-muted-foreground" title={earningId}>
                              Earning: {earningId.slice(0, 12)}…
                            </p>
                          )}
                          {textValue(enrollment.id) && (
                            <p className="font-mono text-[11px] text-muted-foreground" title={textValue(enrollment.id)}>
                              Enrollment: {textValue(enrollment.id).slice(0, 12)}…
                            </p>
                          )}
                          <p className="font-mono text-[11px] text-muted-foreground" title={finding.evidenceHash}>
                            Hash: {finding.evidenceHash.slice(0, 12)}…
                          </p>
                          <div className="pt-0.5">
                            <StatusBadge status={finding.status} size="sm" />
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="align-top text-xs">
                        <div className="space-y-1.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge variant={severityVariant(finding.severity)}>{finding.severity}</Badge>
                            <Badge variant="outline" className="font-mono text-[11px]">{finding.invariantType}</Badge>
                          </div>
                          <p className="text-sm font-semibold text-foreground">{findingLabel(finding.classification)}</p>
                          <p className="font-mono text-[11px] text-muted-foreground">{finding.classification}</p>
                          {!isRepairable && !isDocumentable && isOpen && (
                            <p className="flex items-start gap-1 text-xs text-amber-800">
                              <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
                              <span>{guidanceText(finding.classification)}</span>
                            </p>
                          )}
                          {finding.resolution && (
                            <p className="text-xs text-muted-foreground">Ghi chú: {finding.resolution}</p>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="align-top text-xs tabular-nums">
                        <div className="space-y-1">
                          {paymentAmount !== null && <p>Đơn: <strong>{formatVnd(paymentAmount)}</strong></p>}
                          {expectedNet !== null && <p>Dự kiến Creator: <strong>{formatVnd(expectedNet)}</strong></p>}
                          {(actualGross !== null || actualFee !== null || actualNet !== null) && (
                            <p className="text-muted-foreground">
                              Đã ghi: gross {formatVnd(actualGross)} · phí {formatVnd(actualFee)} · net {formatVnd(actualNet)}
                            </p>
                          )}
                          {textValue(earning.status) && (
                            <p className="text-muted-foreground">Trạng thái earning: {textValue(earning.status)}</p>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="align-top">
                        {(isRepairable || isDocumentable) ? (
                          <div className="flex min-w-64 flex-col gap-2">
                            <Input
                              aria-label={`Lý do xử lý ${finding.id}`}
                              value={reasonValue}
                              maxLength={500}
                              placeholder="Nhập lý do xử lý (≥5 ký tự)"
                              onChange={(event) => setReasons((current) => ({ ...current, [finding.id]: event.target.value }))}
                            />
                            <div className="flex flex-wrap gap-2">
                              {isRepairable && (
                                <Button
                                  size="sm"
                                  disabled={Boolean(busyFindingId) || reasonValue.trim().length < 5}
                                  loading={busyFindingId === finding.id}
                                  onClick={() => void repairOwnerFinding(finding)}
                                >
                                  Khôi phục tại owner
                                </Button>
                              )}
                              {isDocumentable && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  disabled={Boolean(busyFindingId) || reasonValue.trim().length < 5}
                                  loading={busyFindingId === finding.id}
                                  onClick={() => void documentExpectedFinding(finding)}
                                >
                                  <ShieldCheck className="mr-1 size-3.5" aria-hidden="true" />
                                  Xác nhận ngoại lệ
                                </Button>
                              )}
                            </div>
                          </div>
                        ) : isVerifiable ? (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={Boolean(busyFindingId)}
                            loading={busyFindingId === finding.id}
                            onClick={() => void verifyFinding(finding)}
                          >
                            <CheckCircle2 className="mr-1 size-3.5" aria-hidden="true" />
                            Kiểm tra lại (Verify)
                          </Button>
                        ) : (
                          <span className="text-xs text-muted-foreground">
                            {finding.status === 'VERIFIED'
                              ? 'Đã xác minh ở lần kiểm tra trước.'
                              : 'Sau khi xử lý tại owner, dùng “Quét đối soát” để xác nhận.'}
                          </span>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

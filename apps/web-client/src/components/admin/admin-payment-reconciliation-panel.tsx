'use client';

import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, RefreshCw, WalletCards } from 'lucide-react';
import {
  getAdminReconciliationFindingsAction,
  repairAdminReconciliationFindingAction,
  scanAdminReconciliationAction,
} from '@/app/actions/admin';
import type { AdminReconciliationFindingDto, AdminReconciliationScanDto } from '@/app/actions/admin/reconciliation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState, LoadingState } from '@/components/ui/empty-state';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function textValue(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function amountValue(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  return value;
}

function formatVnd(value: number | null): string {
  return value === null ? '—' : new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 }).format(value) + ' đ';
}

function findingLabel(classification: string): string {
  if (classification === 'MISSING_CREATOR_EARNING') return 'Đơn đã thanh toán nhưng thiếu doanh thu Creator';
  if (classification === 'CREATOR_EARNING_MISMATCH') return 'Khoản doanh thu không khớp snapshot đơn hàng';
  if (classification === 'MISSING_ENROLLMENT') return 'Thiếu quyền học';
  if (classification === 'MISSING_ENROLLMENT_SIGNAL') return 'Thiếu cập nhật ghi danh';
  if (classification === 'MISSING_PATH_MANIFEST' || classification === 'MISSING_PATH_ENTITLEMENT') return 'Thiếu quyền học lộ trình';
  if (classification === 'PATH_MANIFEST_MISMATCH') return 'Quyền học lộ trình không khớp đơn hàng';
  if (classification === 'REFUNDED_PATH_WITH_ACTIVE_ENTITLEMENT') return 'Đơn hoàn tiền vẫn còn quyền học';
  if (classification === 'REFUNDED_WITH_ACTIVE_ENTITLEMENT') return 'Đơn hoàn tiền vẫn còn quyền học';
  if (classification === 'ENROLLMENT_PAYMENT_MISMATCH') return 'Quyền học không khớp đơn hàng';
  if (classification === 'ENROLLMENT_SIGNAL_MISMATCH') return 'Dữ liệu ghi danh không khớp';
  return 'Cần kiểm tra dữ liệu đơn hàng';
}

export function AdminPaymentReconciliationPanel() {
  const [findings, setFindings] = useState<AdminReconciliationFindingDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [scanning, setScanning] = useState(false);
  const [busyFindingId, setBusyFindingId] = useState<string | null>(null);
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [lastScan, setLastScan] = useState<AdminReconciliationScanDto['summary'] | null>(null);

  const loadFindings = useCallback(async () => {
    setLoading(true);
    try {
      const result = await getAdminReconciliationFindingsAction();
      if (result.success && Array.isArray(result.data)) {
        setFindings(result.data);
        setError('');
      } else {
        setError('Không tải được danh sách đối soát. Hãy thử tải lại.');
      }
    } catch {
      setError('Không tải được danh sách đối soát. Hãy thử tải lại.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void loadFindings(); }, [loadFindings]);

  async function runScan() {
    setScanning(true);
    setError('');
    setStatusMessage('');
    try {
      const result = await scanAdminReconciliationAction();
      if (!result.success || !result.data) {
        setError('Chưa quét được dữ liệu đối soát. Hãy thử lại.');
        return;
      }
      setLastScan(result.data.summary);
      setStatusMessage(`Đã kiểm tra ${result.data.summary.checkedOrders} đơn; còn ${result.data.summary.activeFindings} việc cần xử lý.`);
      await loadFindings();
    } catch {
      setError('Chưa quét được dữ liệu đối soát. Hãy thử lại.');
    } finally {
      setScanning(false);
    }
  }

  async function repairMissingEarning(finding: AdminReconciliationFindingDto) {
    const reason = reasons[finding.id]?.trim() ?? '';
    if (reason.length < 5 || busyFindingId) return;
    setBusyFindingId(finding.id);
    setError('');
    setStatusMessage('');
    try {
      const result = await repairAdminReconciliationFindingAction(finding.id, reason);
      if (!result.success || !result.data) {
        setError('Chưa khôi phục được khoản doanh thu. Hãy tải lại danh sách để kiểm tra trạng thái.');
        return;
      }
      if (result.data.verification.verified) {
        setStatusMessage('Đã khôi phục khoản doanh thu và xác nhận lại với dữ liệu Payment.');
        setReasons((current) => ({ ...current, [finding.id]: '' }));
      } else {
        setStatusMessage('Yêu cầu đã chạy nhưng dữ liệu còn chờ xử lý. Hãy quét lại để xác nhận.');
      }
      await loadFindings();
    } catch {
      setError('Chưa khôi phục được khoản doanh thu. Hãy tải lại danh sách để kiểm tra trạng thái.');
    } finally {
      setBusyFindingId(null);
    }
  }

  return (
    <Card className="glass-panel rounded-2xl border-white/70">
      <CardHeader className="flex flex-col gap-3 border-b border-white/50 pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <CardTitle className="text-base font-bold text-foreground">Đối soát đơn hàng và doanh thu Creator</CardTitle>
          <p className="mt-1 text-xs text-muted-foreground">Đối chiếu thanh toán với quyền học, ghi danh và sổ doanh thu.</p>
        </div>
        <Button variant="outline" size="sm" disabled={scanning || loading} onClick={() => void runScan()}>
          <RefreshCw className={`mr-1 size-3.5 ${scanning ? 'animate-spin' : ''}`} />
          {scanning ? 'Đang quét...' : 'Quét đối soát'}
        </Button>
      </CardHeader>
      <CardContent className="space-y-4 pt-5">
        {lastScan && (
          <p className="text-xs text-muted-foreground" role="status">
            Lần quét gần nhất: {new Date(lastScan.checkedAt).toLocaleString('vi-VN')} · {lastScan.checkedCreatorEarnings} khoản doanh thu đã kiểm tra.
          </p>
        )}
        {statusMessage && <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800" role="status">{statusMessage}</p>}
        {error && <div className="flex items-center justify-between gap-3 rounded-lg border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm text-destructive" role="alert">
          <span>{error}</span>
          <Button variant="outline" size="sm" onClick={() => void loadFindings()}>Tải lại</Button>
        </div>}

        {loading ? <LoadingState title="Đang tải danh sách đối soát..." /> : findings.length === 0 ? (
          <EmptyState icon={WalletCards} compact title="Không có sai lệch đang mở" description="Chạy quét đối soát để kiểm tra các đơn và khoản doanh thu mới nhất." />
        ) : (
          <div className="overflow-x-auto rounded-xl border border-white/70">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Đơn hàng</TableHead>
                  <TableHead>Phát hiện</TableHead>
                  <TableHead>Doanh thu dự kiến</TableHead>
                  <TableHead className="min-w-72">Thao tác</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {findings.map((finding) => {
                  const payment = asRecord(finding.snapshot.payment);
                  const expected = asRecord(finding.snapshot.expected);
                  const earning = asRecord(finding.snapshot.earning);
                  const paymentAmount = amountValue(payment.amount);
                  const expectedNet = amountValue(expected.netAmount);
                  const actualNet = amountValue(earning.netAmount);
                  const repairable = finding.classification === 'MISSING_CREATOR_EARNING';
                  return (
                    <TableRow key={finding.id}>
                      <TableCell className="align-top font-mono text-xs">
                        <span title={textValue(payment.id)}>{textValue(payment.id).slice(0, 12) || finding.id.slice(0, 12)}</span>
                        <p className="mt-1 font-sans text-muted-foreground">Đơn {formatVnd(paymentAmount)}</p>
                      </TableCell>
                      <TableCell className="align-top">
                        <p className="text-sm font-semibold">{findingLabel(finding.classification)}</p>
                        {finding.classification === 'CREATOR_EARNING_MISMATCH' && (
                          <p className="mt-1 text-xs text-muted-foreground">Dự kiến {formatVnd(expectedNet)} · Đã ghi {formatVnd(actualNet)}</p>
                        )}
                        {!repairable && <p className="mt-1 flex items-center gap-1 text-xs text-amber-800"><AlertTriangle className="size-3.5" />Kiểm tra dữ liệu tại bộ phận sở hữu rồi quét lại.</p>}
                      </TableCell>
                      <TableCell className="align-top font-semibold">{formatVnd(expectedNet)}</TableCell>
                      <TableCell className="align-top">
                        {repairable ? (
                          <div className="flex min-w-64 flex-col gap-2 sm:flex-row">
                            <Input
                              aria-label={`Lý do khôi phục doanh thu ${finding.id}`}
                              value={reasons[finding.id] ?? ''}
                              maxLength={500}
                              placeholder="Ghi lý do xử lý"
                              onChange={(event) => setReasons((current) => ({ ...current, [finding.id]: event.target.value }))}
                            />
                            <Button size="sm" disabled={Boolean(busyFindingId) || (reasons[finding.id]?.trim().length ?? 0) < 5} loading={busyFindingId === finding.id} onClick={() => void repairMissingEarning(finding)}>
                              Khôi phục doanh thu
                            </Button>
                          </div>
                        ) : <span className="text-xs text-muted-foreground">Sau khi xử lý, dùng “Quét đối soát” để xác nhận.</span>}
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

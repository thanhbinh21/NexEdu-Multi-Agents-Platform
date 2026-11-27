import Link from 'next/link';
import { AlertTriangle, ArrowLeftRight, ShieldCheck } from 'lucide-react';
import { AdminPageHeader } from '@/components/admin/AdminPageHeader';
import { AdminPaymentReconciliationPanel } from '@/components/admin/admin-payment-reconciliation-panel';

export default function AdminReconciliationPage() {
  return (
    <div className="space-y-6 pb-4">
      <AdminPageHeader
        eyebrow="Tài chính · Đối soát"
        title="Đối soát tài chính & Liên service"
        description="Kiểm tra sai lệch giữa đơn thanh toán, doanh thu Creator và quyền học tại Learning owner; chỉ sửa chữa qua lệnh owner có chứng từ và audit."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/admin/transactions"
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-border bg-background px-3 text-xs font-semibold hover:bg-muted"
            >
              <ArrowLeftRight className="size-3.5" aria-hidden="true" />
              Sổ phát sinh
            </Link>
            <Link
              href="/admin/dlq"
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-border bg-background px-3 text-xs font-semibold hover:bg-muted"
            >
              <AlertTriangle className="size-3.5" aria-hidden="true" />
              Mở DLQ
            </Link>
          </div>
        }
      />

      <div
        role="status"
        className="flex items-start gap-3 rounded-2xl border border-primary/20 bg-primary/5 p-4 text-xs text-foreground"
      >
        <ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
        <p className="leading-relaxed text-muted-foreground">
          <strong className="text-foreground">Nguyên tắc đối soát:</strong> Quét phát hiện tách biệt với thao tác sửa chữa. Mỗi quyết định sửa chữa yêu cầu lý do tối thiểu 5 ký tự, đối chiếu snapshot chứng cứ và được kiểm tra lại sau khi thực thi.
        </p>
      </div>

      <AdminPaymentReconciliationPanel />
    </div>
  );
}

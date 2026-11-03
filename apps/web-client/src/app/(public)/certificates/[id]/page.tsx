'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { AlertCircle, AlertTriangle, Award, Loader2, Printer, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { PublicPageHeader, PublicPageShell, PublicState } from '@/components/shared/public-page';
import { getCertificateByIdAction, type CertificateDetail } from '@/app/actions/learning';

type CertificateLookupState =
  | { certificateNumber: string; status: 'loading' }
  | { certificateNumber: string; status: 'not-found' }
  | { certificateNumber: string; status: 'error'; message: string }
  | { certificateNumber: string; status: 'loaded'; certificate: CertificateDetail };

function printCertificate() {
  window.print();
}

function formatDate(value: string | null | undefined) {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString('vi-VN', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

export default function CertificatePreviewPage() {
  const params = useParams<{ id: string }>();
  const certificateNumber = typeof params.id === 'string' ? params.id : '';
  const requestGeneration = useRef(0);
  const [state, setState] = useState<CertificateLookupState | null>(null);

  const load = useCallback(async (requestedNumber: string, generation: number) => {
    const isCurrent = () => requestGeneration.current === generation;
    setState({ certificateNumber: requestedNumber, status: 'loading' });
    try {
      const result = await getCertificateByIdAction(requestedNumber);
      if (!isCurrent()) return;
      if (result.success && result.data) {
        setState({ certificateNumber: requestedNumber, status: 'loaded', certificate: result.data });
      } else if (result.code === 404) {
        setState({ certificateNumber: requestedNumber, status: 'not-found' });
      } else {
        setState({
          certificateNumber: requestedNumber,
          status: 'error',
          message: 'Chưa thể xác minh chứng chỉ lúc này. Vui lòng thử lại sau.',
        });
      }
    } catch {
      if (isCurrent()) {
        setState({ certificateNumber: requestedNumber, status: 'error', message: 'Chưa thể kết nối để xác minh chứng chỉ. Hãy thử lại.' });
      }
    }
  }, []);

  useEffect(() => {
    if (!certificateNumber) return;
    const generation = ++requestGeneration.current;
    void load(certificateNumber, generation);
    return () => {
      requestGeneration.current += 1;
    };
  }, [certificateNumber, load]);

  const retry = () => {
    if (!certificateNumber) return;
    const generation = ++requestGeneration.current;
    void load(certificateNumber, generation);
  };

  const currentState = state?.certificateNumber === certificateNumber ? state : null;
  if (!currentState || currentState.status === 'loading') {
    return (
      <PublicPageShell withFooter={false} mainClassName="flex min-h-[50vh] items-center justify-center">
        <div role="status" className="flex items-center gap-3 text-sm font-semibold text-muted-foreground">
          <Loader2 className="size-6 animate-spin text-primary" aria-hidden="true" />
          Đang xác minh chứng chỉ...
        </div>
      </PublicPageShell>
    );
  }

  if (currentState.status === 'not-found') {
    return (
      <PublicPageShell withFooter={false} mainClassName="py-8 md:py-12">
        <div className="mx-auto max-w-2xl space-y-5">
          <PublicPageHeader title="Không tìm thấy chứng chỉ" description="Mã này không khớp với chứng chỉ nào trong hệ thống. Kiểm tra lại mã hoặc quay về danh sách của bạn." />
          <PublicState
            variant="empty"
            icon={AlertCircle}
            title="Mã chứng chỉ không tồn tại"
            description={certificateNumber}
            action={<Button asChild variant="outline"><Link href="/dashboard/certificates">Về danh sách chứng chỉ</Link></Button>}
          />
        </div>
      </PublicPageShell>
    );
  }

  if (currentState.status === 'error') {
    return (
      <PublicPageShell withFooter={false} mainClassName="py-8 md:py-12">
        <div className="mx-auto max-w-2xl space-y-5">
          <PublicPageHeader title="Chưa thể xác minh chứng chỉ" description="Có thể thử lại khi dịch vụ hoạt động. Lỗi kết nối không cho biết chứng chỉ đã mất hiệu lực." />
          <PublicState
            variant="error"
            icon={AlertTriangle}
            title="Không xác minh được lúc này"
            description={currentState.message}
            action={<Button type="button" onClick={retry}>Thử xác minh lại</Button>}
          />
        </div>
      </PublicPageShell>
    );
  }

  const cert = currentState.certificate;
  const completedResourceLabel = cert.certificateType === 'CREATOR_PATH' ? 'lộ trình Creator' : 'khóa học';
  const isValid = cert.status === 'ISSUED' && cert.valid;
  const status = cert.status === 'REVOKED'
    ? { label: 'Đã thu hồi', description: cert.revokedAt ? `Chứng chỉ này đã bị thu hồi ngày ${formatDate(cert.revokedAt)}.` : 'Chứng chỉ này đã bị thu hồi.', classes: 'border-rose-200 bg-rose-50 text-rose-900', icon: AlertTriangle }
    : cert.status === 'SUPERSEDED'
      ? { label: 'Đã được thay thế', description: 'Chứng chỉ này đã được thay thế và không còn là chứng chỉ hiện hành.', classes: 'border-slate-300 bg-slate-100 text-slate-800', icon: AlertTriangle }
      : isValid
        ? { label: 'Còn hiệu lực', description: 'Mã chứng chỉ đã được hệ thống xác minh.', classes: 'border-emerald-200 bg-emerald-50 text-emerald-900', icon: ShieldCheck }
        : { label: 'Chưa xác minh được hiệu lực', description: 'Trạng thái trả về chưa xác nhận chứng chỉ còn hiệu lực. Hãy thử xác minh lại.', classes: 'border-amber-200 bg-amber-50 text-amber-950', icon: AlertTriangle };
  const StatusIcon = status.icon;

  return (
    <PublicPageShell withFooter={false} mainClassName="py-5 md:py-8">
      <div className="mx-auto w-full max-w-5xl space-y-4 md:space-y-6">
        <PublicPageHeader
          title={cert.courseTitle || 'Chứng chỉ hoàn thành'}
          description={`Chứng chỉ của ${cert.recipientName || 'học viên'} · Mã ${cert.certificateNumber}`}
          actions={
            <>
              <Button asChild variant="outline" className="min-h-11 gap-2 bg-white/70">
                <Link href="/dashboard/certificates">Về chứng chỉ của tôi</Link>
              </Button>
              <Button type="button" onClick={printCertificate} className="min-h-11 gap-2">
                <Printer className="size-4" aria-hidden="true" /> In chứng chỉ
              </Button>
            </>
          }
        />

        <div role="status" className={`flex items-start gap-3 rounded-xl border p-4 ${status.classes}`}>
          <StatusIcon className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-bold">{status.label}</p>
            <p className="mt-1 text-sm leading-6">{status.description}</p>
          </div>
        </div>

        <Card id="certificate-print-area" className="glass-panel overflow-hidden rounded-2xl border-4 border-amber-300 bg-white shadow-md print:rounded-none print:border-0 print:shadow-none">
          <CardContent className="relative flex min-h-[34rem] flex-col items-center justify-center px-4 py-8 text-center sm:min-h-[36rem] sm:px-8 md:min-h-[39rem] md:px-12">
            <div aria-hidden="true" className="pointer-events-none absolute inset-2 rounded-xl border border-amber-200 sm:inset-4" />
            <div className="mb-4 flex size-14 items-center justify-center rounded-full bg-amber-100 text-amber-700 sm:size-16 print:size-20">
              <Award className="size-8 sm:size-9 print:size-12" aria-hidden="true" />
            </div>
            <p className="mb-2 text-xs font-bold uppercase tracking-[0.18em] text-amber-700 sm:tracking-[0.3em] print:text-sm">NEXEDU Learning Platform</p>
            <h1 className="mb-5 text-xl font-bold text-slate-900 sm:text-2xl md:text-3xl print:text-4xl">CHỨNG CHỈ HOÀN THÀNH</h1>
            <p className="mb-3 max-w-xl text-sm leading-relaxed text-slate-600 sm:text-base">Xác nhận học viên</p>
            <p className="mb-4 max-w-full break-words text-2xl font-bold text-slate-900 sm:text-3xl print:text-4xl">{cert.recipientName || 'Học viên'}</p>
            <p className="mb-2 max-w-xl text-sm leading-relaxed text-slate-600 sm:text-base">đã hoàn thành {completedResourceLabel}</p>
            <p className="mb-4 max-w-full break-words text-lg font-bold text-slate-900 sm:text-xl md:text-2xl">{cert.courseTitle || (cert.certificateType === 'CREATOR_PATH' ? 'Lộ trình Creator' : 'Khóa học')}</p>
            <p className={`mb-5 rounded-full px-3 py-1 text-xs font-bold ${isValid ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'}`}>{status.label}</p>

            <dl className="mt-auto grid w-full max-w-2xl gap-3 border-t border-slate-200 pt-4 text-left text-xs sm:grid-cols-2 sm:text-sm">
              <div><dt className="text-slate-500">Ngày hoàn thành</dt><dd className="mt-1 font-semibold text-slate-800">{formatDate(cert.completedAt)}</dd></div>
              <div><dt className="text-slate-500">Ngày cấp</dt><dd className="mt-1 font-semibold text-slate-800">{formatDate(cert.issuedAt)}</dd></div>
              {cert.certificateType === 'CREATOR_PATH' && cert.creatorPathRevision !== null && (
                <div><dt className="text-slate-500">Phiên bản lộ trình</dt><dd className="mt-1 font-semibold text-slate-800">{cert.creatorPathRevision}</dd></div>
              )}
              <div className="sm:col-span-2"><dt className="text-slate-500">Mã chứng chỉ</dt><dd className="mt-1 break-all font-mono font-semibold text-slate-800">{cert.certificateNumber}</dd></div>
            </dl>
          </CardContent>
        </Card>
      </div>

      <style>{`
        @media print {
          body * { visibility: hidden; }
          #certificate-print-area,
          #certificate-print-area * { visibility: visible; }
          #certificate-print-area { position: fixed; top: 0; left: 0; width: 100%; min-height: 0; border: none; border-radius: 0; }
          @page { margin: 0; size: A4 landscape; }
        }
      `}</style>
    </PublicPageShell>
  );
}

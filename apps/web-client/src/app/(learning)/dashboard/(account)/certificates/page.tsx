'use client';

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Award, Clock3, ExternalLink, Trophy } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { PageHeader, SectionHeader } from '@/components/ui/page-header';
import { MetricCard } from '@/components/ui/metric-card';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/empty-state';
import { getMyCertificatesAction, type MyCertificateSummary } from '@/app/actions/learning';
import { useAppSelector } from '@/lib/redux/hooks';

type CertificateListState =
  | { ownerId: string; status: 'loading' }
  | { ownerId: string; status: 'error'; message: string }
  | { ownerId: string; status: 'loaded'; certificates: MyCertificateSummary[] };

const certificateStatus: Record<MyCertificateSummary['status'], { label: string; classes: string }> = {
  ISSUED: { label: 'Còn hiệu lực', classes: 'bg-emerald-100 text-emerald-800' },
  REVOKED: { label: 'Đã thu hồi', classes: 'bg-rose-100 text-rose-800' },
  SUPERSEDED: { label: 'Đã thay thế', classes: 'bg-slate-200 text-slate-700' },
};
const EMPTY_CERTIFICATES: MyCertificateSummary[] = [];

function CertificateCard({ certificate }: { certificate: MyCertificateSummary }) {
  const status = certificateStatus[certificate.status];
  const isCreatorPath = certificate.certificateType === 'CREATOR_PATH';
  const resourceTitle = certificate.course?.title || certificate.courseTitle || (isCreatorPath ? 'Lộ trình Creator' : 'Khóa học');
  const resourceHref = isCreatorPath
    ? certificate.creatorPathSlug
      ? `/creator-paths/${encodeURIComponent(certificate.creatorPathSlug)}`
      : '/dashboard/creator-paths'
    : certificate.course?.slug
      ? `/courses/${certificate.course.slug}`
      : certificate.courseId || certificate.course?.id
        ? `/learn/${certificate.courseId || certificate.course.id}`
        : null;
  const date = new Date(certificate.completedAt);

  return (
    <Card className="glass-panel rounded-2xl border-white/70 shadow-sm">
      <CardContent className="space-y-4 p-5 md:p-6">
        <div className="flex min-w-0 items-start gap-3 sm:gap-4">
          <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-700" aria-hidden="true">
            <Award className="size-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="min-w-0 flex-1 font-bold leading-snug text-foreground">{resourceTitle}</h3>
              <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${status.classes}`}>{status.label}</span>
            </div>
            <p className="mt-2 text-sm text-muted-foreground">
              Cấp cho <span className="font-semibold text-foreground">{certificate.recipientName || 'Học viên'}</span>
            </p>
            <dl className="mt-3 grid gap-x-5 gap-y-1 text-xs text-muted-foreground sm:grid-cols-2">
              <div><dt className="inline">Hoàn thành: </dt><dd className="inline font-medium text-foreground">{Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString('vi-VN')}</dd></div>
              <div><dt className="inline">Mã chứng chỉ: </dt><dd className="inline break-all font-mono font-medium text-foreground">{certificate.certificateNumber}</dd></div>
              {isCreatorPath && certificate.creatorPathRevision !== undefined && certificate.creatorPathRevision !== null && (
                <div><dt className="inline">Phiên bản lộ trình: </dt><dd className="inline font-medium text-foreground">{certificate.creatorPathRevision}</dd></div>
              )}
              {certificate.status === 'REVOKED' && certificate.revokedAt && (
                <div><dt className="inline">Thu hồi: </dt><dd className="inline font-medium text-foreground">{(() => { const d = new Date(certificate.revokedAt); return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString('vi-VN'); })()}</dd></div>
              )}
            </dl>
          </div>
        </div>
        <div className="flex flex-col gap-2 border-t border-white/60 pt-3 sm:flex-row">
          <Button asChild variant="outline" className="min-h-11 flex-1 gap-2 rounded-xl bg-white/70 font-bold">
            <Link href={`/certificates/${encodeURIComponent(certificate.certificateNumber)}`}>
              <Award className="size-4" aria-hidden="true" /> Xem chứng chỉ và trạng thái
            </Link>
          </Button>
          {resourceHref && (
            <Button asChild variant="ghost" className="min-h-11 flex-1 gap-2 rounded-xl font-semibold">
              <Link href={resourceHref}>{isCreatorPath ? 'Xem lộ trình Creator' : 'Xem khóa học'} <ExternalLink className="size-4" aria-hidden="true" /></Link>
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

export default function CertificatesPage() {
  const router = useRouter();
  const { isAuthenticated, isLoading, user } = useAppSelector((state) => state.auth);
  const ownerId = user?.id ?? '';
  const ownerIdRef = useRef(ownerId);
  const requestGeneration = useRef(0);
  useLayoutEffect(() => {
    ownerIdRef.current = ownerId;
  }, [ownerId]);
  const [state, setState] = useState<CertificateListState | null>(null);

  const load = useCallback(async (requestOwnerId: string, generation: number) => {
    const isCurrent = () => requestGeneration.current === generation && ownerIdRef.current === requestOwnerId;
    setState({ ownerId: requestOwnerId, status: 'loading' });
    try {
      const result = await getMyCertificatesAction(requestOwnerId);
      if (!isCurrent()) return;
      if (!result.success || !Array.isArray(result.data)) {
        setState({ ownerId: requestOwnerId, status: 'error', message: 'Không thể tải danh sách chứng chỉ lúc này. Vui lòng thử lại.' });
        return;
      }
      setState({ ownerId: requestOwnerId, status: 'loaded', certificates: result.data });
    } catch {
      if (isCurrent()) setState({ ownerId: requestOwnerId, status: 'error', message: 'Chưa thể kết nối để tải chứng chỉ. Hãy thử lại.' });
    }
  }, []);

  useEffect(() => {
    if (isLoading) return;
    if (!isAuthenticated || !ownerId) {
      router.push('/login');
      return;
    }
    const generation = ++requestGeneration.current;
    void load(ownerId, generation);
    return () => {
      requestGeneration.current += 1;
    };
  }, [isAuthenticated, isLoading, load, ownerId, router]);

  const currentState = state?.ownerId === ownerId ? state : null;
  const certificates = currentState?.status === 'loaded' ? currentState.certificates : EMPTY_CERTIFICATES;
  const issued = useMemo(() => certificates.filter((certificate) => certificate.status === 'ISSUED'), [certificates]);
  const history = useMemo(() => certificates.filter((certificate) => certificate.status !== 'ISSUED'), [certificates]);

  const retry = () => {
    if (!ownerId) return;
    const generation = ++requestGeneration.current;
    void load(ownerId, generation);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Nội dung Creator"
        title="Chứng chỉ của tôi"
        description="Chứng chỉ được cấp khi bạn hoàn tất đủ điều kiện của khóa học hoặc lộ trình Creator đã mở khóa."
        variant="workspace"
        actions={
          <Button asChild variant="outline" className="min-h-11 rounded-xl bg-white/70 font-semibold">
            <Link href="/dashboard/creator-paths">Xem Nội dung Creator của tôi</Link>
          </Button>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2">
        <MetricCard
          label="Còn hiệu lực"
          value={currentState?.status === 'loaded' ? issued.length.toString() : currentState?.status === 'error' ? '—' : '…'}
          hint="Chứng chỉ đang có hiệu lực"
          icon={<Award className="size-5" aria-hidden="true" />}
          tone="success"
        />
        <MetricCard
          label="Lịch sử"
          value={currentState?.status === 'loaded' ? history.length.toString() : currentState?.status === 'error' ? '—' : '…'}
          hint="Đã thu hồi hoặc được thay thế"
          icon={<Clock3 className="size-5" aria-hidden="true" />}
          tone="default"
        />
      </div>

      {!currentState || currentState.status === 'loading' ? (
        <LoadingState title="Đang tải chứng chỉ..." />
      ) : currentState.status === 'error' ? (
        <ErrorState
          title="Không tải được chứng chỉ"
          description={currentState.message}
          onRetry={retry}
          retryLabel="Thử tải lại"
        />
      ) : certificates.length === 0 ? (
        <EmptyState
          icon={Trophy}
          title="Chưa có chứng chỉ"
          description="Chứng chỉ sẽ xuất hiện sau khi bạn hoàn thành khóa học hoặc lộ trình Creator đủ điều kiện."
          actionLabel="Khám phá Nội dung Creator"
          actionHref="/creator-paths"
        />
      ) : (
        <div className="space-y-7">
          {issued.length > 0 && (
            <section className="space-y-3" aria-label="Chứng chỉ còn hiệu lực">
              <SectionHeader title="Chứng chỉ còn hiệu lực" badge={`${issued.length}`} />
              <div className="grid gap-4 lg:grid-cols-2">
                {issued.map((certificate) => <CertificateCard key={certificate.id} certificate={certificate} />)}
              </div>
            </section>
          )}
          {history.length > 0 && (
            <section className="space-y-3" aria-label="Lịch sử chứng chỉ">
              <SectionHeader title="Lịch sử chứng chỉ" description="Giữ nguyên chứng chỉ đã thu hồi hoặc được thay thế để tra cứu trạng thái." badge={`${history.length}`} />
              <div className="grid gap-4 lg:grid-cols-2">
                {history.map((certificate) => <CertificateCard key={certificate.id} certificate={certificate} />)}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}

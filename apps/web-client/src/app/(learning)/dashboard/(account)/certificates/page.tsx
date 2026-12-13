'use client';

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Award, Clock3, Trophy } from 'lucide-react';
import { PageHeader, SectionHeader } from '@/components/ui/page-header';
import { MetricCard } from '@/components/ui/metric-card';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/empty-state';
import { getMyCertificatesAction, type MyCertificateSummary } from '@/app/actions/learning';
import { useAppSelector } from '@/lib/redux/hooks';
import { CourseTabs } from '@/components/learning/dashboard/course-tabs';
import { CertificateCard } from './certificate-card';

type CertificateListState =
  | { ownerId: string; status: 'loading' }
  | { ownerId: string; status: 'error'; message: string }
  | { ownerId: string; status: 'loaded'; certificates: MyCertificateSummary[] };

const EMPTY_CERTIFICATES: MyCertificateSummary[] = [];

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
        title="Chứng chỉ của tôi"
        description="Danh sách chứng chỉ đã cấp và lịch sử hiệu lực của bạn."
        variant="workspace"
      />

      <CourseTabs active="certificates" />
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
          description="Chứng chỉ sẽ xuất hiện sau khi bạn hoàn thành một lộ trình và đáp ứng đầy đủ điều kiện cấp chứng chỉ."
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

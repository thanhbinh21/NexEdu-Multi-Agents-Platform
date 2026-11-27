'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { CheckCircle2, Clock3, FileText, GraduationCap, Mail, Users } from 'lucide-react';
import { getAdminUserStats } from '@/app/actions/admin/users';
import { getInstructorRequestStatsAction } from '@/app/actions/instructor';
import { AdminCreatorAccessRequestsPanel } from '@/components/admin/AdminCreatorAccessRequestsPanel';
import { AdminCreatorsRegistryPanel } from '@/components/admin/AdminCreatorsRegistryPanel';
import { AdminInstructorRequestsPanel } from '@/components/admin/AdminInstructorRequestsPanel';
import { AdminMetricCard } from '@/components/admin/admin-primitives';
import { PageHeader } from '@/components/ui/page-header';
import { parseAdminTimeFilter, resolveAdminTimeRange, serializeAdminTimeFilter, type AdminTimeFilterValue } from '@/lib/admin-time';

function creatorApplicationsUrl(params: URLSearchParams) {
  const query = params.toString();
  return query ? `/admin/creator-applications?${query}` : '/admin/creator-applications';
}

export default function AdminInstructorRequestsPage() {
  const router = useRouter();
  const params = useParams();
  const searchParams = useSearchParams();
  const searchParamsString = searchParams.toString();
  const timeFilter = parseAdminTimeFilter(new URLSearchParams(searchParamsString));
  const requestId = (params.id as string | null) ?? null;

  const viewParam = searchParams.get('view') || '';
  const activeView: 'creators' | 'profiles' | 'whitelist' =
    !requestId && viewParam === 'creators'
      ? 'creators'
      : !requestId && ['whitelist', 'access-requests'].includes(viewParam)
        ? 'whitelist'
        : 'profiles';

  const [creatorCount, setCreatorCount] = useState<number | null>(null);
  const [pendingApps, setPendingApps] = useState<number | null>(null);
  const [processedApps, setProcessedApps] = useState<number | null>(null);

  useEffect(() => {
    if (requestId) return;
    const range = resolveAdminTimeRange(timeFilter);
    void Promise.all([
      getAdminUserStats(),
      getInstructorRequestStatsAction({ from: range.from, to: range.to, interval: range.interval }),
    ]).then(([uStats, rStats]) => {
      if (uStats.success && uStats.data) {
        setCreatorCount(uStats.data.instructorCount);
      }
      if (rStats.success && rStats.stats) {
        const pending = Number(rStats.stats.pending ?? 0);
        const approved = Number(rStats.stats.approved ?? 0);
        const rejected = Number(rStats.stats.rejected ?? 0);
        setPendingApps(pending);
        setProcessedApps(approved + rejected);
      }
    });
  }, [requestId, timeFilter]);

  const updateTimeFilter = (value: AdminTimeFilterValue) => {
    router.replace(creatorApplicationsUrl(serializeAdminTimeFilter(value, searchParamsString)), { scroll: false });
  };

  const resetTimeFilter = () => {
    const next = new URLSearchParams(searchParamsString);
    next.delete('period');
    next.delete('start');
    next.delete('end');
    router.replace(creatorApplicationsUrl(next), { scroll: false });
  };

  const tabHref = (view: 'creators' | 'profiles' | 'whitelist') => {
    const next = new URLSearchParams(searchParamsString);
    if (view === 'profiles') next.delete('view');
    else next.set('view', view);
    return creatorApplicationsUrl(next);
  };

  return (
    <div className="min-w-0 space-y-5 pb-2">
      <PageHeader
        title={requestId ? 'Chi tiết hồ sơ Creator' : 'Quản lý Creator'}
        description="Theo dõi toàn bộ tài khoản Creator, xét duyệt hồ sơ chuyên môn và quản lý whitelist email."
        variant="workspace"
        className="py-1 md:py-2 [&_h1]:text-2xl [&_p]:text-sm"
      />

      {!requestId && (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <AdminMetricCard
              label="Tổng tài khoản Creator"
              value={creatorCount}
              hint="Tài khoản vai trò CREATOR đang có"
              icon={<GraduationCap className="size-4" />}
            />
            <AdminMetricCard
              label="Hồ sơ đang chờ duyệt"
              value={pendingApps}
              hint="Đang chờ Admin rà soát minh chứng"
              icon={<Clock3 className="size-4" />}
            />
            <AdminMetricCard
              label="Hồ sơ đã xử lý"
              value={processedApps}
              hint="Tổng hồ sơ đã duyệt và từ chối"
              icon={<CheckCircle2 className="size-4" />}
            />
          </div>

          <nav aria-label="Quản lý Creator" className="flex w-fit max-w-full gap-1 overflow-x-auto rounded-xl border border-white/80 bg-card/80 p-1 shadow-sm">
            <Link
              aria-current={activeView === 'creators' ? 'page' : undefined}
              href={tabHref('creators')}
              className={`inline-flex min-h-10 shrink-0 items-center gap-2 rounded-lg px-3 text-xs font-semibold transition-colors ${
                activeView === 'creators' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-primary/5 hover:text-primary'
              }`}
            >
              <Users aria-hidden="true" className="size-4" />
              Danh sách Creator
            </Link>
            <Link
              aria-current={activeView === 'profiles' ? 'page' : undefined}
              href={tabHref('profiles')}
              className={`inline-flex min-h-10 shrink-0 items-center gap-2 rounded-lg px-3 text-xs font-semibold transition-colors ${
                activeView === 'profiles' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-primary/5 hover:text-primary'
              }`}
            >
              <FileText aria-hidden="true" className="size-4" />
              Hồ sơ chuyên môn
            </Link>
            <Link
              aria-current={activeView === 'whitelist' ? 'page' : undefined}
              href={tabHref('whitelist')}
              className={`inline-flex min-h-10 shrink-0 items-center gap-2 rounded-lg px-3 text-xs font-semibold transition-colors ${
                activeView === 'whitelist' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-primary/5 hover:text-primary'
              }`}
            >
              <Mail aria-hidden="true" className="size-4" />
              Whitelist email
            </Link>
          </nav>
        </>
      )}

      {activeView === 'creators' ? (
        <AdminCreatorsRegistryPanel onTotalKnown={(n) => setCreatorCount(n)} />
      ) : activeView === 'whitelist' ? (
        <AdminCreatorAccessRequestsPanel
          timeFilter={timeFilter}
          onApplyTimeFilter={updateTimeFilter}
          onResetTimeFilter={resetTimeFilter}
        />
      ) : (
        <AdminInstructorRequestsPanel
          requestId={requestId}
          onOpenDetail={(id) =>
            router.push(`/admin/creator-applications/${encodeURIComponent(id)}${searchParamsString ? `?${searchParamsString}` : ''}`)
          }
          onBackToList={() => router.push(creatorApplicationsUrl(new URLSearchParams(searchParamsString)))}
          timeFilter={timeFilter}
          onApplyTimeFilter={updateTimeFilter}
          onResetTimeFilter={resetTimeFilter}
        />
      )}
    </div>
  );
}

'use client';

import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { AdminInstructorRequestsPanel } from '@/components/admin/AdminInstructorRequestsPanel';
import { parseAdminTimeFilter, serializeAdminTimeFilter, type AdminTimeFilterValue } from '@/lib/admin-time';

function creatorApplicationsUrl(params: URLSearchParams) {
  const query = params.toString();
  return query ? `/admin/creator-applications?${query}` : '/admin/creator-applications';
}

export default function AdminInstructorRequestDetailPage() {
  const router = useRouter();
  const params = useParams();
  const searchParams = useSearchParams();
  const searchParamsString = searchParams.toString();
  const timeFilter = parseAdminTimeFilter(new URLSearchParams(searchParamsString));
  const id = typeof params.id === 'string' ? params.id : null;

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

  return (
    <div className="workspace-page">
      <AdminInstructorRequestsPanel
        requestId={id}
        onOpenDetail={(requestId) => router.push(`/admin/creator-applications/${encodeURIComponent(requestId)}${searchParamsString ? `?${searchParamsString}` : ''}`)}
        onBackToList={() => router.push(creatorApplicationsUrl(new URLSearchParams(searchParamsString)))}
        timeFilter={timeFilter}
        onApplyTimeFilter={updateTimeFilter}
        onResetTimeFilter={resetTimeFilter}
      />
    </div>
  );
}


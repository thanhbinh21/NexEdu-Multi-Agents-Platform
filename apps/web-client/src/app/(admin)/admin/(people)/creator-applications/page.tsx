'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useParams } from 'next/navigation';
import { AdminInstructorRequestsPanel } from '@/components/admin/AdminInstructorRequestsPanel';
import { AdminCreatorAccessRequestsPanel } from '@/components/admin/AdminCreatorAccessRequestsPanel';
import { parseAdminTimeFilter, serializeAdminTimeFilter, type AdminTimeFilterValue } from '@/lib/admin-time';
import Link from 'next/link';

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
  const requestId = params.id as string | null;
  const whitelistEmails = ['whitelist', 'access-requests'].includes(searchParams.get('view') || '') && !requestId;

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

  const tabHref = (view: 'profiles' | 'whitelist') => {
    const next = new URLSearchParams(searchParamsString);
    if (view === 'whitelist') next.set('view', 'whitelist');
    else next.delete('view');
    return creatorApplicationsUrl(next);
  };

  return (
    <div className="workspace-page">
      {!requestId && <div role="tablist" aria-label="Quản lý Creator" className="mb-5 flex w-fit gap-1 rounded-xl border border-white/70 bg-white/70 p-1 shadow-xs">
        <Link role="tab" aria-selected={!whitelistEmails} href={tabHref('profiles')} className={`rounded-lg px-3 py-2 text-sm font-semibold ${!whitelistEmails ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'}`}>Hồ sơ chuyên môn</Link>
        <Link role="tab" aria-selected={whitelistEmails} href={tabHref('whitelist')} className={`rounded-lg px-3 py-2 text-sm font-semibold ${whitelistEmails ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'}`}>Whitelist email</Link>
      </div>}
      {whitelistEmails ? <AdminCreatorAccessRequestsPanel
        timeFilter={timeFilter}
        onApplyTimeFilter={updateTimeFilter}
        onResetTimeFilter={resetTimeFilter}
      /> : <AdminInstructorRequestsPanel
        requestId={requestId}
        onOpenDetail={(id) => router.push(`/admin/creator-applications/${encodeURIComponent(id)}${searchParamsString ? `?${searchParamsString}` : ''}`)}
        onBackToList={() => router.push(creatorApplicationsUrl(new URLSearchParams(searchParamsString)))}
        timeFilter={timeFilter}
        onApplyTimeFilter={updateTimeFilter}
        onResetTimeFilter={resetTimeFilter}
      />}
    </div>
  );
}


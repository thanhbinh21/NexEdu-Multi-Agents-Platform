'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useParams } from 'next/navigation';
import { AdminInstructorRequestsPanel } from '@/components/admin/AdminInstructorRequestsPanel';
import { AdminCreatorAccessRequestsPanel } from '@/components/admin/AdminCreatorAccessRequestsPanel';
import { parseAdminTimeFilter, serializeAdminTimeFilter, type AdminTimeFilterValue } from '@/lib/admin-time';
import Link from 'next/link';
import { FileText, Mail } from 'lucide-react';
import { PageHeader } from '@/components/ui/page-header';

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
    <div className="min-w-0 space-y-5 pb-2 pt-12 md:pt-0">
      <PageHeader title={requestId ? 'Chi tiết hồ sơ Creator' : 'Quản lý Creator'} description="Xét duyệt hồ sơ chuyên môn và theo dõi email được phép đăng ký Creator." variant="workspace" className="py-2 md:py-2 [&_h1]:text-2xl [&_p]:text-sm" />
      {!requestId && <nav aria-label="Quản lý Creator" className="flex w-fit max-w-full gap-1 overflow-x-auto rounded-xl border border-white/80 bg-card/80 p-1 shadow-sm">
        <Link aria-current={!whitelistEmails ? 'page' : undefined} href={tabHref('profiles')} className={`inline-flex min-h-10 shrink-0 items-center gap-2 rounded-lg px-3 text-sm font-semibold transition-colors ${!whitelistEmails ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-primary/5 hover:text-primary'}`}><FileText aria-hidden="true" className="size-4" />Hồ sơ chuyên môn</Link>
        <Link aria-current={whitelistEmails ? 'page' : undefined} href={tabHref('whitelist')} className={`inline-flex min-h-10 shrink-0 items-center gap-2 rounded-lg px-3 text-sm font-semibold transition-colors ${whitelistEmails ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-primary/5 hover:text-primary'}`}><Mail aria-hidden="true" className="size-4" />Whitelist email</Link>
      </nav>}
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


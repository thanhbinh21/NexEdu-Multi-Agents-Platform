'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useParams } from 'next/navigation';
import { AdminInstructorRequestsPanel } from '@/components/admin/AdminInstructorRequestsPanel';
import { AdminCreatorAccessRequestsPanel } from '@/components/admin/AdminCreatorAccessRequestsPanel';
import Link from 'next/link';

export default function AdminInstructorRequestsPage() {
  const router = useRouter();
  const params = useParams();
  const searchParams = useSearchParams();
  const requestId = params.id as string | null;
  const accessRequests = searchParams.get('view') === 'access-requests' && !requestId;

  return (
    <div className="workspace-page">
      {!requestId && <div role="tablist" aria-label="Quản lý Creator" className="mb-5 flex w-fit gap-1 rounded-xl border border-white/70 bg-white/70 p-1 shadow-xs">
        <Link role="tab" aria-selected={!accessRequests} href="/admin/creator-applications" className={`rounded-lg px-3 py-2 text-sm font-semibold ${!accessRequests ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'}`}>Hồ sơ chuyên môn</Link>
        <Link role="tab" aria-selected={accessRequests} href="/admin/creator-applications?view=access-requests" className={`rounded-lg px-3 py-2 text-sm font-semibold ${accessRequests ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'}`}>Yêu cầu đăng ký</Link>
      </div>}
      {accessRequests ? <AdminCreatorAccessRequestsPanel /> : <AdminInstructorRequestsPanel
        requestId={requestId}
        onOpenDetail={(id) => router.push(`/admin/creator-applications/${encodeURIComponent(id)}`)}
        onBackToList={() => router.push('/admin/creator-applications')}
      />}
    </div>
  );
}


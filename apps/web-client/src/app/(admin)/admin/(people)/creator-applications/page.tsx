'use client';

import { useRouter } from 'next/navigation';
import { useParams } from 'next/navigation';
import { AdminInstructorRequestsPanel } from '@/components/admin/AdminInstructorRequestsPanel';

export default function AdminInstructorRequestsPage() {
  const router = useRouter();
  const params = useParams();
  const requestId = params.id as string | null;

  return (
    <div className="workspace-page">
      <AdminInstructorRequestsPanel
        requestId={requestId}
        onOpenDetail={(id) => router.push(`/admin/creator-applications/${encodeURIComponent(id)}`)}
        onBackToList={() => router.push('/admin/creator-applications')}
      />
    </div>
  );
}


'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { PageHeader } from '@/components/ui/page-header';
import { StatusMessage } from '@/components/ui/status-message';
import { CreatorSubmissionReview } from '@/components/admin/creator-submission-review';
import {
  getAdminCourseSubmissionDetailAction,
  type AdminCourseSubmissionDetailResponse,
} from '@/app/actions/creator-course';

export default function AdminCourseSubmissionDetailPage() {
  const params = useParams();
  const id = typeof params?.id === 'string' ? params.id : '';

  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<AdminCourseSubmissionDetailResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  const fetchDetail = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const result = await getAdminCourseSubmissionDetailAction(id);
      if (result.success && result.data) {
        if (!result.data.submission?.courseVersion) { setError('Phản hồi thiếu bản snapshot được gửi duyệt. Thử lại.'); return; }
        setData(result.data);
      } else {
        setError(result.message || 'Không thể tải thông tin bản gửi.');
      }
    } catch {
      setError('Lỗi kết nối khi tải bản gửi.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    const timer = window.setTimeout(() => void fetchDetail(), 0);
    return () => window.clearTimeout(timer);
  }, [fetchDetail]);

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <div className="flex items-center gap-2 text-xs font-semibold text-muted-foreground">
          <Loader2 className="size-4 animate-spin" />
          Đang tải thông tin bản gửi…
        </div>
      </div>
    );
  }

  if (error || !data?.submission) {
    return (
      <div className="space-y-4">
        <PageHeader
          eyebrow="Kiểm duyệt"
          title="Chi tiết bản gửi"
          description="Kiểm tra thông tin và ra quyết định xét duyệt."
        />
        <StatusMessage
          type="error"
          message={error || 'Không tìm thấy bản gửi kiểm duyệt tương ứng.'}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <CreatorSubmissionReview
        submission={data.submission}
        liveVersion={data.liveVersion}
        previousSubmissions={data.previousSubmissions}
        onRefresh={fetchDetail}
      />
    </div>
  );
}

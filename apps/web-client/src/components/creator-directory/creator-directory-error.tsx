'use client';

import { useRouter } from 'next/navigation';
import { ErrorState } from '@/components/ui/empty-state';

export function CreatorDirectoryError() {
  const router = useRouter();

  return (
    <div role="alert">
      <ErrorState
        title="Không thể tải danh sách Creator"
        description="Danh sách Creator chưa tải được. Vui lòng thử lại; nếu sự cố tiếp tục, quay lại sau."
        onRetry={() => router.refresh()}
        retryLabel="Tải lại danh sách"
      />
    </div>
  );
}

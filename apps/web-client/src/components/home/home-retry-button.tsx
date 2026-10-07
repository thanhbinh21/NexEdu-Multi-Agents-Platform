'use client';

import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';

export function HomeRetryButton() {
  const router = useRouter();

  return (
    <div className="flex justify-center">
      <Button type="button" variant="outline" onClick={() => router.refresh()}>
        Thử tải lại
      </Button>
    </div>
  );
}

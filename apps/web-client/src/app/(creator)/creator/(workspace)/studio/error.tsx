'use client';

import { Button } from '@/components/ui/button';

export default function CreatorError({ reset }: { error: Error; reset: () => void }) {

  return (
    <div className="p-8 min-h-[50vh] flex flex-col items-center justify-center gap-3 text-center">
      <h2 className="text-xl font-bold">Không tải được trang Creator</h2>
      <p className="text-sm text-muted-foreground">Bạn có thể thử lại sau vài giây.</p>
      <Button onClick={reset}>Thử lại</Button>
    </div>
  );
}

'use client';

import { useRouter } from 'next/navigation';
import { useTransition } from 'react';
import { Button } from './button';

export function PageRetry() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return <Button variant="outline" loading={pending} onClick={() => startTransition(() => router.refresh())}>Thử tải lại</Button>;
}

'use client';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
export function RoadmapRetry() {
  const router = useRouter();
  return <Button variant="outline" onClick={() => router.refresh()}>Thử tải lại</Button>;
}

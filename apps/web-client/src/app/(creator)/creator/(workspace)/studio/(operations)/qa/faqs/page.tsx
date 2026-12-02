'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import type { CreatorQaInboxDto } from '@lms/types';
import { getCreatorQaInboxAction } from '@/app/actions/qa';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PageHeader } from '@/components/ui/page-header';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/empty-state';
import { scheduleTask } from '@/lib/schedule-task';

export default function CreatorFaqLibrary() {
  const [courses, setCourses] = useState<CreatorQaInboxDto['courses'] | null>(null);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState('');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    const cancel = scheduleTask(() => {
      setFailed(false);
      void getCreatorQaInboxAction().then((result) => { if (!active) return; if (!result.success || !result.data) setFailed(true); else setCourses(result.data.courses); }).catch(() => { if (active) setFailed(true); });
    });
    return () => { active = false; cancel(); };
  }, [attempt]);
  const visible = courses?.filter((course) => course.title.toLocaleLowerCase('vi').includes(query.toLocaleLowerCase('vi')));
  return <div className="flex flex-col gap-5"><PageHeader title="Kho FAQ" description="Chọn khóa học để biên tập bản nháp và quản lý FAQ đã xuất bản." variant="workspace" actions={<Button asChild variant="outline"><Link href="/creator/studio/qa">Về hộp thư hỏi đáp</Link></Button>} /><Input aria-label="Tìm khóa học trong kho FAQ" placeholder="Tìm khóa học..." value={query} onChange={(event) => setQuery(event.target.value)} />{failed ? <ErrorState title="Chưa tải được kho FAQ" onRetry={() => setAttempt((value) => value + 1)} /> : !courses ? <Skeleton className="h-48" /> : visible?.length ? <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-background/80">{visible.map((course) => <Link key={course.id} className="flex items-center justify-between gap-4 p-4 text-sm font-medium hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary" href={`/creator/studio/courses/${encodeURIComponent(course.id)}/faqs`}><span>{course.title}</span><span className="shrink-0 text-primary">Quản lý FAQ →</span></Link>)}</div> : <EmptyState title="Chưa tìm thấy khóa học" description="FAQ được quản lý theo khóa học và phiên bản đã xuất bản." />}</div>;
}

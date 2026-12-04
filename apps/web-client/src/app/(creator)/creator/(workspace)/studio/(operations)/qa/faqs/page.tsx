'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { listCreatorLearningPathsAction } from '@/app/actions/creator-learning-path';
import type { CreatorLearningPathOwnerDto } from '@lms/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PageHeader } from '@/components/ui/page-header';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/empty-state';
import { scheduleTask } from '@/lib/schedule-task';

export default function CreatorFaqLibrary() {
  const [paths, setPaths] = useState<CreatorLearningPathOwnerDto[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState('');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    const cancel = scheduleTask(() => {
      setFailed(false);
      void listCreatorLearningPathsAction().then((result) => { if (!active) return; if (!result.success || !result.data) setFailed(true); else setPaths(result.data); }).catch(() => { if (active) setFailed(true); });
    });
    return () => { active = false; cancel(); };
  }, [attempt]);
  const visible = paths?.filter((path) => path.document.title.toLocaleLowerCase('vi').includes(query.toLocaleLowerCase('vi')));
  return <div className="flex flex-col gap-5"><PageHeader title="Kho FAQ" description="Chọn lộ trình Creator để biên tập và quản lý FAQ." variant="workspace" actions={<Button asChild variant="outline"><Link href="/creator/studio/qa">Về hộp thư hỏi đáp</Link></Button>} /><Input aria-label="Tìm lộ trình trong kho FAQ" placeholder="Tìm lộ trình..." value={query} onChange={(event) => setQuery(event.target.value)} />{failed ? <ErrorState title="Chưa tải được kho FAQ" onRetry={() => setAttempt((value) => value + 1)} /> : !paths ? <Skeleton className="h-48" /> : visible?.length ? <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-background/80">{visible.map((path) => <Link key={path.id} className="flex items-center justify-between gap-4 p-4 text-sm font-medium hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary" href={`/creator/studio/learning-paths/${encodeURIComponent(path.id)}/faqs`}><span>{path.document.title}</span><span className="shrink-0 text-primary">Quản lý FAQ →</span></Link>)}</div> : <EmptyState title="Chưa tìm thấy lộ trình" description="FAQ chỉ được quản lý theo lộ trình Creator." />}</div>;
}

'use client';

import { useState, useTransition } from 'react';
import { BookOpen, RotateCcw } from 'lucide-react';
import type { ApiResponse, KnowledgeLearningPathDto } from '@lms/types';
import { archiveKnowledgeLearningPath } from '@/app/actions/knowledge/knowledge-learning';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { StatusMessage } from '@/components/ui/status-message';

export function KnowledgePathsWorkspace({ initialPaths }: { initialPaths: ApiResponse<KnowledgeLearningPathDto[]> }) {
  const [paths, setPaths] = useState(initialPaths.success ? initialPaths.data ?? [] : []);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(initialPaths.success ? null : { type: 'error', text: initialPaths.message });
  const [pending, startTransition] = useTransition();
  const activePaths = paths.filter(path => path.status === 'ACTIVE');
  const archivedPaths = paths.filter(path => path.status === 'ARCHIVED');

  function archive(path: KnowledgeLearningPathDto) {
    startTransition(async () => {
      const result = await archiveKnowledgeLearningPath(path.id, path.revision);
      if (!result.success || !result.data) { setMessage({ type: 'error', text: result.message }); return; }
      setPaths(current => current.map(item => item.id === path.id ? result.data! : item));
      setMessage({ type: 'success', text: 'Đã lưu trữ lộ trình. Lịch sử học tập vẫn được giữ nguyên.' });
    });
  }

  return <div className="space-y-6">
    <PageHeader title="Lộ trình kiến thức của tôi" description="Các lộ trình đã tạo vẫn có thể tiếp tục học và xem lại lịch sử." />
    {message ? <StatusMessage type={message.type} message={message.text} /> : null}
    <Card><CardHeader><CardTitle>Không thể tạo lộ trình mới tại đây</CardTitle></CardHeader><CardContent className="text-sm text-muted-foreground">Các lộ trình đã tạo vẫn có thể tiếp tục học, xem chi tiết và mở lịch sử.</CardContent></Card>
    <section className="space-y-3"><h2 className="text-lg font-bold">Đang học ({activePaths.length})</h2>{activePaths.length ? activePaths.map(path => <PathRow key={path.id} path={path} onArchive={() => archive(path)} disabled={pending} />) : <div className="rounded-lg border border-dashed p-6 text-sm text-muted-foreground">Chưa có lộ trình đang học.</div>}</section>
    {archivedPaths.length ? <details><summary className="cursor-pointer font-semibold">Lộ trình đã lưu trữ ({archivedPaths.length})</summary><div className="mt-3 space-y-3">{archivedPaths.map(path => <PathRow key={path.id} path={path} />)}</div></details> : null}
  </div>;
}

function PathRow({ path, onArchive, disabled }: { path: KnowledgeLearningPathDto; onArchive?: () => void; disabled?: boolean }) {
  return <Card><CardContent className="flex flex-wrap items-center gap-3 p-4"><BookOpen className="size-5 text-primary" /><div className="min-w-0 flex-1"><h3 className="font-semibold">{path.title}</h3><p className="text-xs text-muted-foreground">{path.items.length} Unit · {path.technology ?? 'không giới hạn track'} · bản {path.revision}</p></div><Button asChild variant="outline"><a href={`/dashboard/knowledge-paths/${encodeURIComponent(path.id)}`}>{path.status === 'ACTIVE' ? 'Tiếp tục' : 'Mở lịch sử'}</a></Button>{onArchive ? <Button type="button" variant="ghost" onClick={onArchive} disabled={disabled}><RotateCcw />Lưu trữ</Button> : null}</CardContent></Card>;
}

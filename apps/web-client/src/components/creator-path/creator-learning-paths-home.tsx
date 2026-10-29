'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Plus, RefreshCw } from 'lucide-react';
import type { CreatorLearningPathDocument, CreatorLearningPathOwnerDto } from '@lms/types';
import { createCreatorLearningPathAction, listCreatorLearningPathsAction } from '@/app/actions/creator-learning-path';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { LoadingState } from '@/components/ui/empty-state';

const EMPTY_DOCUMENT: CreatorLearningPathDocument = {
  schemaVersion: 2,
  title: 'Lộ trình mới', description: '', goal: '', targetAudience: '', prerequisites: [], estimatedHours: null, stages: [],
};

const STATUS_LABELS: Record<string, string> = {
  DRAFT: 'Bản nháp', SUBMITTED: 'Đang chờ duyệt', CHANGES_REQUESTED: 'Cần chỉnh sửa',
  REJECTED: 'Chưa được duyệt', APPROVED: 'Đã duyệt, chờ xuất bản', PUBLISHED: 'Đang công khai', ARCHIVED: 'Đã ẩn',
};

export function CreatorLearningPathsHome() {
  const router = useRouter();
  const [paths, setPaths] = useState<CreatorLearningPathOwnerDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [hasCreateRetry, setHasCreateRetry] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const createRetry = useRef<{ commandId: string; document: CreatorLearningPathDocument } | null>(null);

  useEffect(() => {
    let active = true;
    void listCreatorLearningPathsAction().then((result) => {
      if (!active) return;
      if (!result.success || !result.data) {
        setError(result.message || 'Chưa tải được danh sách lộ trình.');
        setLoading(false);
        return;
      }
      setPaths(result.data);
      setLoading(false);
    }).catch(() => {
      if (active) { setError('Không thể kết nối để tải lộ trình.'); setLoading(false); }
    });
    return () => { active = false; };
  }, [attempt]);

  async function createPath() {
    if (creating) return;
    const command = createRetry.current ?? { commandId: crypto.randomUUID(), document: EMPTY_DOCUMENT };
    createRetry.current = command;
    setHasCreateRetry(true);
    setCreating(true);
    setError(null);
    try {
      const result = await createCreatorLearningPathAction({ commandId: command.commandId, expectedRevision: 0, document: command.document });
      if (result.success && result.data) {
        createRetry.current = null;
        setHasCreateRetry(false);
        router.push(`/creator/studio/learning-paths/${encodeURIComponent(result.data.id)}`);
      } else {
        setError(result.message || 'Chưa tạo được bản nháp. Có thể thử lại mà không tạo lộ trình trùng.');
      }
    } catch {
      setError('Không thể kết nối để tạo bản nháp. Hãy thử lại; yêu cầu sẽ giữ nguyên mã thao tác.');
    } finally {
      setCreating(false);
    }
  }

  return (
    <main className="glass-page min-h-screen px-4 py-8 text-foreground sm:px-6 lg:px-8">
      <div className="mx-auto max-w-5xl space-y-6">
        <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">Creator Studio</p>
            <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Lộ trình của tôi</h1>
            <p className="max-w-2xl text-sm text-muted-foreground">Ghép Content đã xuất bản của bạn thành các chặng gợi ý. Người học có thể mở bài bất kỳ; lộ trình có thể bán gộp phần Content trả phí.</p>
          </div>
          <Button onClick={createPath} disabled={creating} className="shrink-0">
            <Plus className="mr-2 size-4" aria-hidden="true" />{creating ? 'Đang tạo…' : hasCreateRetry ? 'Thử tạo lại' : 'Tạo lộ trình'}
          </Button>
        </header>

        {error && <div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">{error}</div>}

        {loading ? <div role="status" aria-live="polite"><LoadingState title="Đang tải lộ trình…" /></div> : paths.length === 0 ? (
          <Card className="border-white/70 bg-white/55 shadow-sm">
            <CardContent className="flex flex-col items-start gap-3 p-6 sm:p-8">
              <h2 className="text-xl font-semibold">Bắt đầu từ một bản nháp</h2>
              <p className="max-w-2xl text-sm text-muted-foreground">Bản nháp chỉ bạn xem được. Lộ trình chỉ xuất hiện công khai sau khi Admin duyệt và bạn chủ động xuất bản.</p>
            </CardContent>
          </Card>
        ) : (
          <section aria-label="Danh sách lộ trình của tôi" className="grid gap-4 md:grid-cols-2">
            {paths.map((path) => (
              <Card key={path.id} className="border-white/70 bg-white/65 shadow-sm">
                <CardContent className="flex h-full flex-col gap-4 p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h2 className="truncate text-lg font-semibold">{path.document.title}</h2>
                      <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{path.document.description || path.document.goal || 'Chưa có mô tả.'}</p>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      {path.document.schemaVersion !== 2 && <span className="rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-muted-foreground">Lộ trình lịch sử</span>}
                      <span className="rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">{STATUS_LABELS[path.status] ?? path.status}</span>
                    </div>
                  </div>
                  {path.latestSubmission?.reason && <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900">Phản hồi: {path.latestSubmission.reason}</p>}
                  <div className="mt-auto flex items-center justify-between gap-4 text-xs text-muted-foreground">
                    <span>Bản sửa {path.draftRevision} · {path.document.stages.length} chặng</span>
                    <Button asChild size="sm" variant="outline"><Link href={`/creator/studio/learning-paths/${encodeURIComponent(path.id)}`}>Mở <ArrowRight className="ml-2 size-4" aria-hidden="true" /></Link></Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </section>
        )}

        {!loading && error && <Button variant="outline" onClick={() => { setLoading(true); setAttempt((value) => value + 1); }}><RefreshCw className="mr-2 size-4" aria-hidden="true" />Tải lại danh sách</Button>}
      </div>
    </main>
  );
}

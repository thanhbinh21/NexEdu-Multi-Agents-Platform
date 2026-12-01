'use client';
import { safeCreatorActionError } from '@/lib/creator/safe-action-error';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Plus, RefreshCw, Trash2 } from 'lucide-react';
import type { CreatorLearningPathDocument, CreatorLearningPathOwnerDto } from '@lms/types';
import { createCreatorLearningPathAction, deleteCreatorLearningPathAction, listCreatorLearningPathsAction } from '@/app/actions/creator-learning-path';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/dialog';
import { LoadingState } from '@/components/ui/empty-state';

const EMPTY_DOCUMENT: CreatorLearningPathDocument = {
  schemaVersion: 2,
  learningMode: 'FREE',
  title: 'Lộ trình mới', description: '', goal: '', targetAudience: '', prerequisites: [], estimatedHours: null, stages: [],
};

const STATUS_LABELS: Record<string, string> = {
  DRAFT: 'Bản nháp', SUBMITTED: 'Bản nháp', CHANGES_REQUESTED: 'Bản nháp',
  REJECTED: 'Bản nháp', APPROVED: 'Bản nháp', PUBLISHED: 'Đã xuất bản', ARCHIVED: 'Creator đã lưu trữ',
};

export function CreatorLearningPathsHome() {
  const router = useRouter();
  const [paths, setPaths] = useState<CreatorLearningPathOwnerDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [hasCreateRetry, setHasCreateRetry] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CreatorLearningPathOwnerDto | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const createRetry = useRef<{ commandId: string; document: CreatorLearningPathDocument } | null>(null);
  const pendingDelete = useRef<{ pathId: string; revision: number; commandId: string } | null>(null);

  useEffect(() => {
    let active = true;
    void listCreatorLearningPathsAction().then((result) => {
      if (!active) return;
      if (!result.success || !result.data) {
        setError(safeCreatorActionError(result.code, 'Chưa tải được danh sách lộ trình.'));
        setLoading(false);
        return;
      }
      setError(null);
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
        setError(safeCreatorActionError(result.code, 'Chưa tạo được bản nháp. Có thể thử lại mà không tạo lộ trình trùng.'));
      }
    } catch {
      setError('Không thể kết nối để tạo bản nháp. Hãy thử lại; yêu cầu sẽ giữ nguyên mã thao tác.');
    } finally {
      setCreating(false);
    }
  }

  async function deletePath(): Promise<boolean> {
    if (!deleteTarget) return true;
    const pending = pendingDelete.current?.pathId === deleteTarget.id && pendingDelete.current.revision === deleteTarget.draftRevision
      ? pendingDelete.current
      : { pathId: deleteTarget.id, revision: deleteTarget.draftRevision, commandId: crypto.randomUUID() };
    pendingDelete.current = pending;
    setDeleteError(null);
    try {
      const result = await deleteCreatorLearningPathAction(deleteTarget.id, {
        commandId: pending.commandId,
        expectedRevision: pending.revision,
      });
      if (!result.success || !result.data) {
        const message = safeCreatorActionError(result.code, 'Chưa xóa được lộ trình. Hãy kiểm tra trạng thái rồi thử lại.');
        setDeleteError(message);
        if (result.code === 404 || result.code === 409) {
          pendingDelete.current = null;
          setDeleteTarget(null);
          setError(message);
          setLoading(true);
          setAttempt((value) => value + 1);
          return true;
        }
        return false;
      }
      pendingDelete.current = null;
      setPaths((current) => current.filter((path) => path.id !== deleteTarget.id));
      setNotice(`Đã xóa lộ trình “${deleteTarget.document.title}”.`);
      return true;
    } catch {
      setDeleteError('Không thể kết nối để xóa lộ trình. Hãy kiểm tra trạng thái rồi thử lại.');
      return false;
    }
  }

  return (
    <section className="min-w-0 space-y-6 text-foreground">
      <div className="mx-auto w-full min-w-0 max-w-5xl space-y-6">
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

        {notice && <p role="status" aria-live="polite" className="rounded-lg border border-emerald-700/20 bg-emerald-50 p-4 text-sm text-emerald-900">{notice}</p>}

        {error && <div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">{error}</div>}

        {loading ? <div role="status" aria-live="polite"><LoadingState title="Đang tải lộ trình…" /></div> : paths.length === 0 ? (
          <Card className="border-white/70 bg-white/55 shadow-sm">
            <CardContent className="flex flex-col items-start gap-3 p-6 sm:p-8">
              <h2 className="text-xl font-semibold">Bắt đầu từ một bản nháp</h2>
              <p className="max-w-2xl text-sm text-muted-foreground">Bản nháp chỉ bạn xem. Khi đủ điều kiện, bạn có thể chủ động xuất bản lộ trình.</p>
            </CardContent>
          </Card>
        ) : (
          <section aria-label="Danh sách lộ trình của tôi" className="grid min-w-0 grid-cols-1 gap-4 md:grid-cols-2">
            {paths.map((path) => (
              <Card key={path.id} className="min-w-0 border-white/70 bg-white/65 shadow-sm">
                <CardContent className="flex h-full flex-col gap-4 p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h2 className="truncate text-lg font-semibold">{path.document.title}</h2>
                      <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{path.document.description || path.document.goal || 'Chưa có mô tả.'}</p>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      {path.document.schemaVersion !== 2 && <span className="rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-muted-foreground">Lộ trình lịch sử</span>}
                      {path.moderationStatus === 'HIDDEN' && <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-900">Admin đã ẩn</span>}
                      {path.archivedAt && <span className="rounded-full bg-muted px-3 py-1 text-xs font-semibold text-muted-foreground">Creator đã lưu trữ</span>}
                      {path.moderationStatus !== 'HIDDEN' && !path.archivedAt && <span className="rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">{STATUS_LABELS[path.status] ?? 'Bản nháp'}</span>}
                    </div>
                  </div>
                  {path.moderationStatus === 'HIDDEN' && <div role="status" className="space-y-1 rounded-lg border border-amber-700/25 bg-amber-50 p-3 text-sm text-amber-950">
                    <p><span className="font-semibold">Lý do Admin ẩn:</span> {path.moderationReason || 'Admin chưa ghi lý do.'}</p>
                    <p>Chỉ Admin mới có thể mở lại lộ trình.</p>
                  </div>}
                  <div className="mt-auto flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground">
                    {path.canDelete === true && <Button type="button" size="sm" variant="ghost" className="text-destructive hover:text-destructive" aria-label={`Xóa lộ trình ${path.document.title}`} onClick={() => { setDeleteTarget(path); setDeleteError(null); }}><Trash2 aria-hidden="true" />Xóa</Button>}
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
      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => { setDeleteTarget(null); setDeleteError(null); }}
        onConfirm={deletePath}
        title="Xóa lộ trình Creator?"
        message={deleteError || `Xóa “${deleteTarget?.document.title ?? ''}”? Lộ trình đã xuất bản không thể xóa để bảo toàn giao dịch và quyền học; hãy dùng chức năng lưu trữ lộ trình.`}
        confirmLabel="Xóa lộ trình"
        loadingLabel="Đang xóa…"
        variant="danger"
      />
    </section>
  );
}
